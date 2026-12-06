# Cloudflare per-PR previews; move the demo off GitHub Pages

**Status**: deployed & verified live 2026-10-18. Prod runs at `https://use-prms.ryan-0dc.workers.dev` (all routes 200; `/vue.html` → `/vue`); a `/preview` on PR #1 produced a live `https://use-prms-pr-1.ryan-0dc.workers.dev`. Done 2026-10-18: `prms.rbw.sh` is bound to the `use-prms` Worker as a custom domain (its old GH-Pages DNS record deleted first), GH Pages is disabled, and the README links point at `prms.rbw.sh`. Adopts the per-PR preview pattern [`jc-taxes`][jct] set up (`.github/workflows/preview.yml` + `preview-gate.cjs` + `preview-config.mjs`), adapted from a Worker app to use-prms' static Vite demo.

### Fixes found on first live run (the preview/section CI had never run before — those commits were held)

- `pnpm test` (vitest) collected the `node:test` gate file → excluded `.github/**` in `vitest.config.ts`.
- Wrangler 4 requires Node ≥ 22; workflows pinned 20 → bumped `setup-node` to 22.
- Preview URL capture regex missed the dotted subdomain (`use-prms-pr-<n>.<sub>.workers.dev`) → allow dots.
- The `sections` back/forward scroll-restore e2e failed in CI (restore landed at ~86) and was briefly `test.skip`ped on CI, misattributed to a WebGL-less short page. Real cause: Playwright's `click()` auto-scrolled the near-top link into view within the spy's 1s reader-input window, so ~86 was saved as the position. Fixed in the test (`dispatchEvent('click')`) and un-skipped.
- Preview teardown: a `pull_request_target: closed` → `wrangler delete use-prms-pr-<n>` job now runs on PR close (added 2026-10-18). `use-prms-pr-1` from the first smoke test predates it and lingers until manually deleted.
- Doc-only commits (`specs/**`, `**/*.md`) are `paths-ignore`d in `ci.yml` so they don't rerun e2e / redeploy.

## Why

The demo deploys only from `main` (GitHub Pages), so there's nothing to test a branch against — the gap that surfaced wanting to ship `use-prms/core` + `use-prms/vue` for downstream (disky) to try before it lands. A per-PR preview gives every PR a throwaway URL; prod moves to a Cloudflare Worker (static assets) so prod and previews share one hosting story.

## Decisions (2026-10-18)

- **Prod moves to CF.** `prms.rbw.sh` is served by a CF Worker (Static Assets), not GitHub Pages. The GH Pages deploy is retired.
- **wrangler + a secret, no Pulumi.** use-prms has no R2/D1/queues — just a static-assets Worker — so `wrangler.jsonc` committed + `CLOUDFLARE_API_TOKEN` is enough.
- **Mirror jc-taxes' hardened gate.** `pull_request_target` + a `/preview` comment (or `workflow_dispatch`), write-collaborator-only, SHA-pinned; build runs without CF creds, deploy runs from trusted `main`.
- npm release stays tag-gated (`v*`), unaffected.

## Hosting

A static-assets Worker (no `main` script):

```jsonc
// wrangler.jsonc
{
  "name": "use-prms",
  "compatibility_date": "2026-09-01",
  "assets": {
    "directory": "./docs",
    "not_found_handling": "single-page-application"
  },
  "observability": { "enabled": true }
}
```

- `single-page-application` returns `index.html` for unmatched paths — so react-router routes (`/`, `/hash`, `/parity`) work — while real files (`/vue.html`, `/assets/*`) are served directly.
- `account_id` **is** committed (`0dcad…`, the personal account that owns the `rbw.sh` zone — same as jc-taxes; account ids aren't secret). So CI needs only `CLOUDFLARE_API_TOKEN`. Prod binds its custom domain (set once in the CF dashboard, or add a `routes` entry once the zone is on CF).
- The old GH-Pages shims (`CNAME`, `404.html`) are dropped; CF handles the domain + SPA fallback.

## Workflows

- **`ci.yml`** — drop the `deploy` (Pages) job + the Setup-Pages / Upload-Pages-artifact / CNAME / 404.html steps. Add a prod **Worker deploy** job (main only): `pnpm build` (lib) → `pnpm -C site build` (→ `docs/`) → `wrangler deploy`. Keep `build-dist` and `release`.
- **`preview.yml`** (new, ported from jc-taxes):
  - **gate** — checkout trusted `main`, run `.github/scripts/preview-gate.cjs` (repo-agnostic: write-collaborator check, open non-draft PR → `main`, optional SHA pin, `/preview` comment or dispatch). Unit-tested via `node --test`.
  - **build** — checkout the approved SHA, `pnpm build` + `pnpm test` (lib) + `pnpm -C site build`, upload `docs/` as an artifact. **No CF creds in this job.**
  - **deploy** — checkout trusted `main`, download the artifact into `./docs`, generate `preview.json` via `scripts/preview-config.mjs` (`name: use-prms-pr-<n>`, `workers_dev: true`, same `assets`/`compatibility_date`/`observability`, nothing else), `wrangler deploy --config preview.json`, capture the printed `*.workers.dev` URL, and comment it on the PR.

## Manual prerequisites (owner) <a id="manual-prerequisites"></a>

1. Create a Cloudflare API token (Workers Scripts: Edit) on the account that owns `rbw.sh` → add repo secret `CLOUDFLARE_API_TOKEN`. (account_id is already in `wrangler.jsonc`.)
2. **Bind the prod domain to the `use-prms` Worker** (CF dashboard → the Worker → custom domain). Chose `prms.rbw.sh` (the old GH Pages CNAME). The README's `use-prms.runsascoded.com` links were already broken and now point at `prms.rbw.sh`. The GH Pages site is disabled.

Until (1) exists, the CI config is in place but the deploy/preview jobs can't run; everything else (lib, tests, e2e, `build-dist`, release) is unaffected. First `main` push after (1) deploys to the workers.dev URL even before (2); the custom domain just makes it reachable at the friendly name.

## Implementation notes

Landed in CI without Pulumi, as decided:

- `wrangler.jsonc` — assets-only Worker (`./docs`, SPA fallback), `account_id` committed, `observability` on. Validated with `wrangler deploy --dry-run` (reads 11 assets, no bindings).
- `.github/scripts/preview-gate.cjs` + `preview-gate.test.cjs` — ported verbatim from jc-taxes (repo-agnostic via `context.repo`); 4 `node --test` cases green.
- `.github/scripts/preview-config.mjs` — simplified for a static-assets Worker (no R2/D1): emits `use-prms-pr-<n>`, `workers_dev: true`, same `assets`/`compatibility_date`/`account_id`/`observability`, nothing else. Validated end-to-end (`PR_NUMBER=42 node … && wrangler deploy --config preview.json --dry-run`).
- `.github/workflows/ci.yml` — dropped the GH Pages `deploy` job + CNAME/404 steps; added a main-only "Deploy Worker" step (`pnpm run deploy`). `build-dist` + `release` unchanged.
- `.github/workflows/preview.yml` — gate → build (no creds) → deploy (from trusted `main`, wrangler deploy of the generated config, PR comment with the captured `*.workers.dev` URL).
- `package.json` — `wrangler` devDep + `deploy` script.

## Done when

- Pushing `main` deploys the Worker to `prms.rbw.sh`; GH Pages is retired.
- A `/preview` comment on a PR (by a write collaborator) deploys `use-prms-pr-<n>.<subdomain>.workers.dev` and comments the URL; prod is untouched.
- The gate script's `node --test` suite passes in CI.
- `specs/cf-pr-previews.md` updated to final state and moved to `specs/done/`.

[jct]: ../../../../jc-taxes/.github/workflows/preview.yml
