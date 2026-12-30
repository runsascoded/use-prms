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

## Implementation

Requirements 1, 2 and 4 are done; restores are left as they are (option 1 of requirement 3). The detection rule changed from the spec's, as below.

### The rule: `scrollY` moved, and not by the section's shift

The spec's test, "`S` moved and `D` moved by 2px or less", misses an outside scroll whenever content above the section is still landing in the same interval. `D` then moves too, and the step reads as a layout shift. That is the case that matters: a pursuit is open because content is still landing. The e2e test below grows content above the app throughout, and with the spec's rule both of its cancel cases still failed (the section re-parked).

`scrolledOutside(prev, now, vh)` in `nav.ts` compares the two movements instead. A layout shift above moves `D` and leaves `S`, or with scroll anchoring moves `S` by the same `ΔD`. So `S` moving by neither 0 nor `ΔD` (each within 2px) means something else scrolled the page:

```ts
const dy = now.y - prev.y
if (Math.abs(dy) <= 2 || Math.abs(dy - (now.d - prev.d)) <= 2) return false
const clamped = now.h < prev.h && dy < 0 && now.y >= Math.max(0, now.h - vh) - 1
return !clamped
```

Every row of the spec's table comes out the same. The new rows (an outside scroll while `D` moves, with and without anchoring) are now caught. One miss remains: the anchor node is inside the section, below its top, and content grows between the two. Then `S` shifts and `D` doesn't. With the section parked at the viewport's top, the anchor is its first visible content, so the gap is a few pixels at most.

### `spy.tsx`

- A `parked` ref records `{ y, d, h }` right after each nudge's `scrollIntoView`. Each navigation that sets `target` resets it, and re-arms keep it. A per-`pursue()` baseline would miss an outside scroll just before a `deps` re-arm, because the re-armed pursuit nudges at once.
- Before nudging, a section step checks `scrolledOutside`. On a hit it sets `target` to none, clears `parked`, stops the pursuit (explicitly, since the first `step()`'s return value is ignored), and runs the scroll spy's `sync` through a `syncScroll` ref. That saves the position for the entry and names the section in view, as a reader's scroll would.
- Keeping the baseline across re-arms also fixes an older case. After a pursuit settles, `target` stays set, so a later `deps` change re-ran the pursuit and pulled a reader who had scrolled away back to the section. Now the re-armed step sees `S` moved and `D` didn't, and leaves the page there.

Restores (`kind: 'restore'`) have no section to measure and are unchanged. The README says so.

### Tests

- `nav.test.ts`, "scrolledOutside": five cases that count as outside scrolls (including the two with `D` moving) and six that don't (content above grew; the same with anchoring; content above shrank with anchoring; content below grew; within 2px; the clamp).
- `spy.test.tsx`, "scroll attribution › a scroll the spy didn't make, during a pursuit". The page grows while the pursuit of `?s=c` runs; `scrollIntoView` parks a section as far as the page allows.
  - An outside scroll, then a `deps` re-arm before the next nudge: no further `scrollIntoView`, `?s=b`, `sec-b` named, position 900 saved, `sec-c` not marked. Fails before the fix.
  - An outside scroll while the section also moved 100px: the same. Fails before the fix, and also under the spec's rule.
  - A re-arm after the pursuit settled and the reader scrolled away: the page stays, `?s=b`. Fails before the fix.
  - Tab (a `keydown`, then `focus()` on a button in `sec-b`, then the browser's scroll): the page stays, `?s=b`, and focus stays on the button. Fails before the fix.
  - Guards, passing before and after: content above grows (re-parks, then settles and marks), anchoring (goes on), the shrink clamp (goes on, then parks once content lands).
- `site/e2e/sections.spec.ts`, "A deep link pursued while content lands above it". No demo knob was needed: an init script prepends a `div` to `<body>` and grows it 40px every 100ms for 3s, which keeps a real pursuit of `/?s=codes` open in Chromium, with real scroll anchoring.
  - Guard: with nothing else scrolling, the section ends parked and marked.
  - An app's `scrollBy(0, 900)`: 1.5s later the section is still 900px above the viewport, unmarked, and the URL names another section.
  - `focus()` on a button in `#section-flagpack` (the browser scrolls it into view): 1.5s later it's still in view, and the section is unmarked.
  - The last two fail before the fix. A real `keyboard.press('Tab')` from the body passed before the fix (its first stop is already on screen), so it's not included.

669 unit tests and 55 site e2e tests pass; the three new e2e tests passed 15 of 15 with `--repeat-each=5`.

README: the "Deep links that land" bullet now says outside scrolls end the pursuit and the URL names the section in view. It also says an ended pursuit marks nothing (so a test waiting on `data-section-target` shouldn't scroll first), and that restores still hold their position.
