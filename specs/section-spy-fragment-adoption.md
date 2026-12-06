# Section spy: adopt `#fragment`s on every navigation, not just the first

From `epc/www` (`/vision`, param mode `?s=`, with `aliases`).

## Problem

In param mode, `useSectionSpy` adopts a `#id` fragment into `?s=<id>` only on first render (`spy.tsx`, `if (!from && mode.kind === 'param' && …)`). Plain in-page anchors (`<a href="#block-1">`), such as `@rdub/base` `H1`/`H3` heading links, nav-menu `#` links, links in rendered Markdown, or a hand-edited hash, set the hash *after* first render, so the spy never adopts them:

1. Click the "Block 1" heading: the URL becomes `/vision/?s=block-1#block-1`. The spy wrote `?s=` and kept the hash, because `sectionUrl` preserves `url.hash`.
2. Scroll to Field Station: the URL becomes `?s=field-station#block-1`, so the two sources of truth disagree.
3. Reload or share that URL: first-render adoption prefers the hash, so the reader lands on Block 1 rather than Field Station. The stale hash wins.

I worked out (3) from the code and haven't reproduced it in a browser yet; the e2e test below should confirm it first (TFFP).

## Desired behavior (param mode, `adoptFragment` not `false`, not under `use-prms/hash`)

- **Adopt on every location change.** Whenever `location.hash` names a known section id or alias (and isn't param-shaped, i.e. no `=`/`&`), canonicalize it, publish it, and `silentReplaceState` to `adoptedUrl(mode, canonical)`, which sets `?s=<canonical>` and drops the hash. Then treat the navigation as a jump to that section (pursue or scroll as for `?s=` changes), so a click on a plain `#id` anchor behaves the same as `SectionLink` / `jumpToSection`.
  - History: the browser's fragment navigation already pushed an entry, so adoption replaces that entry. Back therefore returns to the pre-click entry, which matches native anchor behavior.
  - Unknown fragments (not a section or alias) stay untouched, as today.
- **Writes never keep a section-id hash.** In `sectionUrl` (and so in `writeSection`, `sectionHref` and the stale-state rewrite), drop `url.hash` when it names a known section or alias. This is a safety net: even if adoption is skipped (e.g. a race before ids register), the next spy write can't leave `?s=X#Y` behind. Non-section hashes are preserved.
- First-render adoption keeps its current semantics. If `?s=` and a section hash are both present on load, the hash still wins, since that's the explicitly linked target. With the two changes above, such URLs should only come from outside links.

## Tests

- e2e: on a spy page, click a plain `<a href="#<id>">` (not `SectionLink`). Expect the URL to be `?s=<id>` with no hash, the page at `<id>`, and Back to return to the previous entry.
- e2e: click a heading anchor, then scroll to another section. The URL's hash is empty and `?s=` tracks the live section. Reloading lands on the live section.
- e2e: an alias fragment clicked in-page canonicalizes (`#long-slug` → `?s=short`).
- e2e: a non-section fragment (`#footnote-1`) is left alone by both adoption and spy writes.
- unit: `sectionUrl` strips a section/alias hash and keeps any other hash.

## Out of scope / related: heading component

Consumers often render headings as `<a href="#id">` (`@rdub/base` `Heading`). The fix above makes those work under the spy with no changes. `SectionLink` already exists here as the spy-aware heading link (it sets `href` to `sectionHref(id)` and handles a plain click with `jumpToSection`), so this spec doesn't move a `Heading` component into use-prms. The decoupled follow-up belongs in `@rdub/base`: let `Heading` / `Headings()` take a `Link` component prop, defaulting to a plain `<a href="#id">`. Spy pages can then use `Headings({ Link: SectionLink })` and get `?s=` hrefs (correct copy-link / middle-click URLs) without `@rdub/base` depending on use-prms.
