# Section spy: a scroll the spy didn't make ends its pursuit

From a consumer app's session (2026-12-30), reproduced with `use-prms` `fb3ff09` (dist `2d0f3e0`).

## Problem

A deep-link pursuit (`pursue` in `spy.tsx`) re-parks its section every `NUDGE_MS` until the layout settles, which can take seconds on a page whose plots load late. It ends early only on the input events `onInput` counts as the reader scrolling: the wheel, touch, scroll keys outside editables, and a press on the page's scrollbar. Anything else that moves the page during the pursuit gets scrolled back at the next nudge:

- **Tab.** The browser scrolls the newly focused control into view. The pursuit then parks the section again, and the control the reader is on is off-screen. Focus stays on it, so the next Tab or key works on a control the reader can't see.
- **An app's own scroll**: `scrollIntoView`, `scrollTo`, or `element.focus()` without `preventScroll`. This includes test drivers: Playwright's `scrollIntoViewIfNeeded` and its actionability scroll before a `click`.
- **Find-in-page, Vimium (`j`, `d`, `G`, …), caret browsing, screen readers.** None of these sends an input event the spy counts. `section-spy-unattributed-scrolls` already treats them as the reader's when it names sections, but the pursuit doesn't.

## Repro

Load `/?p=m` (param mode; `m` names `#monthly`, about 900px down the page) with the CPU throttled 4x. Once the heading is first parked, and before `[data-section-target]` appears, move the page. Timeline from the page (ms since load; Chromium on macOS):

```
Tab from the body:
 672 keydown Tab
 683 focus a (top 40)          ← the first link, in the header
 688 scroll 0                  ← the browser shows it
1392 scroll 932                ← the pursuit parks #monthly again; the focused link is off-screen

Tab to a control ~1500px below the section:
 510 keydown Tab
 514 focus button (top 389)
 535 scroll 2085
1129 scroll 932                ← parked again; the focused button is off-screen

An app's scrollBy(0, 900):
 451 scrollBy(0, 900)
 524 scroll 1592
 883 scroll 932                ← undone
```

This happened in 6 of 6 runs of each. In CI, the same thing made a test's touch land on the wrong control: it scrolled a slider into view with `scrollIntoViewIfNeeded`, measured it, and touched it, but in between the pursuit had moved the page back 42px. The app's test now swipes with real touch events instead, which cancel the pursuit.

## Why the pursuit can't tell

`step` sees only that the section isn't at `parkedAt(el)`. It can't tell whether the layout moved the section or something scrolled the page.

The two look different in document coordinates. Write `S` for `scrollY` and `D` for the section's document offset, `getBoundingClientRect().top + scrollY`. Between two steps:

| What happened | `S` | `D` |
|---|---|---|
| Content above the section grew or shrank | same | changed |
| The same, with scroll anchoring adjusting `S` | changed by ΔD | changed |
| Content below grew, or the page was too short to park the section | same | same |
| **Something else scrolled the page** | **changed** | **same** |
| The page shrank, and the browser clamped `S` to the new bottom | lower | same |

## Requirements

1. **Detect an outside scroll at each step.** When a section pursuit re-parks, record `S` and `D` right after its `scrollIntoView`. At the next step, if `S` moved by more than 2px and `D` moved by 2px or less, something else scrolled the page. End the pursuit as `cancel` does (`target` becomes none): no nudge, and no focus.
   - Exception: the clamp (the last row of the table). The page is shorter than at the last step, and `S` sits at its new maximum (`h - innerHeight`, within 1px). That isn't an outside scroll; keep pursuing, as `sync` already does with `clamped`.
   - Scroll anchoring moves `S` and `D` together, so it keeps the pursuit going.
2. **Name the section the reader is now on.** The outside scroll happened while `isSpyScroll` was true, so `sync` ignored it. After ending the pursuit this way, run the same save-and-name path a reader's scroll would: save the position for the entry, and write the section in view (or none, at the top). Without this the URL keeps naming the deep-linked section while the page shows another.
3. **Restores (`t.kind === 'restore'`).** These have no section to measure. Either leave them as they are and say so in the README, or apply the same test to an element sampled at the top of the viewport after the restore's `scrollTo` (`elementFromPoint`, recorded the same way as the section). Choose based on what the unit-test stubs can express. Leaving them alone is acceptable for this spec.
4. **Leave the rest alone.** Reader input still cancels at once. A pursuit nobody interrupts still parks and settles as now, including `focusSection`'s rule from `section-spy-focus-steal`. When a pursuit is cancelled, `data-section-target` is not set, as for any cancel today. Document that consumers waiting on it should also allow for a cancel.

## Tests

Unit tests in `spy.test.tsx` ("scroll attribution"), using the existing stubs for geometry and a growing page. Each case controls `scrollY` and the section's rect separately:

- **Outside scroll.** During a pursuit, `scrollY` changes with no input event, and the section's document offset stays put. The next step doesn't call `scrollIntoView`, and the pursuit is over. The URL names the section in view at the new position, and the position is saved. This test fails before the fix.
- **Layout shift above.** The section's document offset grows and `scrollY` stays put. The pursuit re-parks. This one is a guard and passes before and after.
- **Anchoring.** Both grow by the same amount. The pursuit continues (guard).
- **Clamp.** The page shrinks and `scrollY` drops to the new bottom. The pursuit continues (guard).
- **Tab.** A `focus()` on an element far below the section, followed by the browser's scroll (stubbed). Same result as the outside-scroll case.

If the demo site can hold a pursuit open (for example a section above the target whose content keeps growing for a few seconds behind a demo-only knob), add an e2e test. Load a deep link, press Tab to a control far from the section before the pursuit settles, and check that the page stays where focus took it and the focused control is in view 1s later. The earlier note still applies: a deep link on the demo usually settles in about 500ms, too fast to do this reliably without such a knob.

## Consumer side

The consumer app moves to the new dist, and its e2e tests should keep passing. Its phone test's touch swipe still works but is no longer needed only to stop the pursuit. A `scrollIntoViewIfNeeded` would now end the pursuit too.
