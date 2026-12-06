# Section spy: name the section after every reader scroll, not just attributed ones

From `epc/www` (home page, param mode `?s=`), reproduced on https://embankment.org/ on 2026-12-05 with `use-prms` `8f81b6e`.

**Status:** done 2026-12-05 (see [Implementation](#implementation)): fixes (1) and (2) landed; the fallback (3) wasn't needed.

## Problem

Two ways the URL ends up naming the wrong section:

1. **No trailing write.** `onScroll` drops a write that lands within `WRITE_THROTTLE_MS` (100ms) of the previous one and never retries. A fast scroll whose last section change falls inside that window leaves the URL on a stale section. Repro: press `End` at the top of the home page. Chrome's animated scroll reaches the bottom in about 100–200ms; the URL says `?s=what` (the first section passed) instead of `?s=next-steps`.
2. **Scrolls with no recognized input are ignored.** `isUserScroll` only accepts scrolls within 1s of `wheel`, `touchmove`, a scrollbar `pointerdown`, or a keydown in `SCROLL_KEYS`. Anything else is treated as programmatic and never names a section:
   - Vimium (`gg`, `G`, `j`/`k`, `d`/`u`): keys outside `SCROLL_KEYS`, and Vimium may stop the event before page listeners see it
   - the browser's find-in-page (its keystrokes go to browser UI, not the page)
   - caret browsing, screen readers, middle-click autoscroll

   Repro: at the bottom of the home page, Vimium `gg`. The page is at `scrollY` 0 and the URL still names a section; at the top it should name none.

## Fix

1. **Trailing write**: when the throttle skips a write, schedule one re-check for the end of the window (and on `scrollend` where supported) that recomputes `sectionInView` and writes if it differs from `liveSection`. The final URL after any scroll must name the section actually in view.
2. **Invert attribution**: a scroll is the reader's unless the spy can say it isn't. Rather than whitelisting reader input, mark the spy's own scrolls:
   - a pursuit (deep link / restore) in progress, and the `top` action's `scrollTo`
   - `jumpToSection`'s smooth scroll, until it settles (it already writes its section)
   - the page shrinking (the existing `h < lastH` check)

   Everything else names a section. Keep the input listeners for what they're also used for: cancelling a pursuit when the reader takes over.
3. If (2) turns out to misfire somewhere the input heuristic was protecting (layout shift from late content, scroll anchoring), keep the input check as a hint but also accept any idle-time scroll: one with no pursuit or jump in progress.

## Tests (`spy.test.tsx`)

- A scroll event with no preceding input event, while idle, names the in-view section, and names none at the top.
- A burst of scroll events ending within the throttle window names the final section (fake timers).
- Scroll events during a pursuit or a `jumpToSection` don't name an intermediate section.
- The existing shrink-clamp and teardown tests still pass.

## Downstream

`epc/www` picks up the fix with `pds gh use-prms` and re-verifies `End`, `Home`, Vimium `gg`/`G` and find-in-page on the home page and `/vision`.

## Implementation <a id="implementation"></a>

- **Attribution inverted** (`userScroll.ts`, rewritten). `isSpyScroll(now)` is true only for:
  - a pursuit in progress, counted with an idempotent end. The count can't be a boolean: the old route's passive-effect cleanup can stop its pursuit *after* the new route's layout effect has started one.
  - 100ms after the `top` action's instant `scrollTo` (`markOwnScroll`).
  - a jump, from `jumpToSection` until 150ms pass with no scroll event (`beginJump` / `extendJump`).

  Reader input (`wheel`, `touchmove`, scroll keys, scrollbar `pointerdown`) still cancels a pursuit, and now also releases a jump and the `scrollTo` window. Every other scroll saves the position and names the in-view section. `isUserScroll` / `resetUserScroll` (and the 1s input window + momentum rule) are gone, along with their exports from `use-prms/sections`; that's safe because the subpath has never shipped on npm and neither dist consumer imports them.
- **Trailing write**: a write the 100ms throttle skips is retried once at the window's end (if the spy isn't scrolling by then). `scrollend` wasn't needed: the last frame's sync either writes or schedules the retry. `lastWrite` also starts at `-Infinity`, so a scroll in the page's first 100ms (`performance.now()` near 0) is no longer throttled away.
- The shrink guard (`h < lastH`) is unchanged; teardown no longer needs to reset reader input.

Tests (TFFP; each fails on the old code except the pursuit guard, which pins unchanged behavior):

- `spy.test.tsx` "scroll attribution" (fake timers + stubbed geometry): an input-less scroll names the section and the top names none; a burst ending inside the throttle names the final section (old: stays on `b`); scrolls during a pursuit name nothing; a jump's scrolls name nothing until it settles, then scrolls name again; a shrink clamp neither names nor saves.
- `nav.test.ts` `isSpyScroll`: idle, overlapping pursuits, the 100ms `scrollTo` window, the jump settle and its release on reader input.
- e2e: "any scroll names the in-view section, with or without reader input; the top names none" replaces "programmatic scroll writes nothing", which encoded the old rule. "`End` from the top names the last section" fails 2/4 on the old build (left on `point`), as epc saw.

Fallout in the demo and its tests (not library behavior):

- **The demo's page height depended on the URL**: the reflection panel's "Not recognized: s=…" line came and went as the spy named and cleared sections, shifting everything below it 33px. That cut `End` short in e2e, since `End` targets the height at keypress. The spy's `s` is now described in the reflection catalogue (a standing "Section" row).
- **Playwright's actionability scroll before `click()` / `fill()` now names a section.** That's correct by the new rule, but it adds `s=` to the exact URLs `params.spec.ts` asserts. The demo now remembers the panel's spy mode per tab (`sessionStorage`, also handy for trying fragment-mode deep links across a reload), and `params.spec.ts` presets it to `off`. In `sections.spec.ts`, the `/hash` test dispatches its button click, and the wheel-to-bottom tests wheel from the right gutter (over the map, MapLibre took the wheel as a zoom and wrote `ll`).
