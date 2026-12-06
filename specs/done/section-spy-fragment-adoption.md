# Section spy: adopt `#fragment`s on every navigation, not just the first

From `epc/www` (`/vision`, param mode `?s=`, with `aliases`).

**Status:** done 2026-12-05 (see [Implementation](#implementation)). (3) was confirmed first: on the old build, an anchor click left `?s=dates#section-dates`.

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

## Implementation <a id="implementation"></a>

As specified, plus fixes for entry identity that the e2e turned up:

- **Adoption on every location change** (`spy.tsx` layout effect). A fragment naming a known section or alias (`sectionFragment`: not param-shaped, not under `use-prms/hash`) is adopted (`?s=`, hash dropped, published) when it's *fresh*: first render, a `POP` (the browser's fragment navigation), or a hash the router hadn't shown before (tracked in a `prevHash` ref). A fresh one after first render is a section jump, or a restore on a `POP` to an entry with a saved position. A section hash carried over from stale router state (the router never saw the silent adoption, so a `navigate({ search })` can bring it back) is only stripped; nothing scrolls.
- **`sectionUrl` drops a section/alias hash** in param mode and keeps any other, so `writeSection`, `sectionHref` and the stale-state rewrite can't leave `?s=X#Y`. It reads the live spy's ids through a module-level `currentIds`.
- **Entry keys are the spy's own.** Every entry the spy sees gets an `upKey` stamped into `history.state`, and positions and back/forward detection use it instead of the router's key. Without this, react-router gives every browser-created entry (each `#id` click) the key `'default'`, so Back from an anchor looked like a same-entry change and the spy rewrote the URL to the anchor's section.
- **Positions are saved against the live entry and on leaving it.** In Chrome, an anchor click fires `popstate` first (scrollY still the pre-click value), then the native scroll, and its `scroll` event lands *before* the router (a v7 transition) re-renders. A scroll saves under `history.state.upKey`, and skips the save when the entry has none yet. A capture-phase `popstate` listener saves the outgoing entry's position, unless a pursuit or jump owns it, so Back from an anchor returns to where the reader clicked, even if they'd never scrolled there.
- **Non-section anchors keep the browser's scroll.** In param mode, a `POP` into a fresh entry on the same path with a new hash that names no section is the browser's own fragment navigation. Its `act` is `none` (it used to be read as a traversal to the `?s=` it carried over and pursued that section), and any pursuit for the old entry stops. The scroll then names the section in view: `?s=sections#spy-anchors`.

Tests (TFFP; each new test fails on the pre-spec build):

- unit (`spy.test.tsx`): a plain `#sec-b` is adopted into `?s=b` and jumped to; an alias canonicalizes; a non-section fragment is left alone (passes before and after, as a guard); a stale carried hash is stripped without a jump; `sectionHref` drops a section/alias hash and keeps `#note`; a non-section fragment with `?s=a` carried along doesn't pursue `a`; Back from an adopted anchor restores the pre-click position (`popstate`, then the native scroll, then the router).
- e2e (`sections.spec.ts`, "In-page `#id` anchors"): the four from the spec, against plain `<a href>`s added to the demo's spy panel, including a retired id via `aliases: { 'section-date-set': 'section-dates' }`. The non-section test starts from `?s=codes`, which is how it caught the pursuit bug. Also checked by hand in Chrome against the dev server: a real click on each anchor, then Back.
