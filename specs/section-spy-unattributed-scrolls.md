# Section spy: name the section after every reader scroll, not just attributed ones

From `epc/www` (home page, param mode `?s=`), reproduced on https://embankment.org/ on 2026-12-05 with `use-prms` `8f81b6e`.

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
