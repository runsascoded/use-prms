# The section spy's pursuit shouldn't take focus from a control the user is using

**From a consumer app's session (2026-12-26).** `useSectionSpy`'s pursuit (`spy.tsx`'s `pursue`) runs after a load that names a section, nudging it into place until the layout settles (up to `pursuitMs`, 20 s by default). Once it does, it calls `focusSection(el)`, which focuses the section with `{ preventScroll: true }`. If the user has focused something else in the meantime, that focus is taken from them.

## Repro

A page loads at `/?p=h`, a section param for `#hourly`. Its plots are still drawing and its layout is still moving. The user focuses a radio in a toggle row inside that section and presses ArrowRight. The browser moves to the next radio and checks it; the app writes a query param (`&hx=w`) and redraws the plot at a new height. About 100 ms later, focus jumps from the radio to `h2#hourly`. Log from the page (ms since load):

```
500 in input[value=day]
517 out input[value=day] -> input[value=week]
518 in input[value=week]
570 change input[value=week]
646 out input[value=week] -> h2#hourly.heading
647 in h2#hourly.heading
```

The next ArrowLeft goes to the heading, not the row. The app's Playwright test of arrow keys in that row failed about 1 run in 8 to 1 in 3, depending on how much the page was still loading.

## Why the pursuit kept going

`cancel` ends a pursuit only for input that `onInput` (`userScroll.ts`) counts as the user scrolling: scroll keys outside editable elements, the wheel, touch, and presses on the page's own scrollbar. Keys in an `<input>` (a radio counts, via `editable`) and presses inside the page don't count. That's deliberate for scrolling, but it means a user working a form control never ends the pursuit, so the final `focusSection` still runs.

## Requirements

- The pursuit's final `focusSection` doesn't take focus from an element focused after the pursuit began. Focus the section only if `document.activeElement` is still `document.body` (or null), or is the element that had focus when the pursuit started.
- Still mark the section `data-section-target` when the pursuit ends, focused or not. Consumers wait on it.
- Keep the scrolling as it is. Keeping the section parked while the layout above it changes also keeps the user's control in place.
- `jumpToSection` (an explicit jump the user asked for) keeps focusing as now.

## Acceptance

- A test: start a pursuit by loading with a section whose layout keeps moving for a while, focus an `<input>` before it settles, and press a key in it. After the pursuit ends, the input still has focus, and the section has `data-section-target`.
- Without any user focus, the section still ends up focused as now.

## Consumer side

The app's test now waits for `#hourly[data-section-target]` before focusing the radio. That keeps it deterministic either way; nothing there needs to change when this lands.

## Implementation

Done as specced, with one change: "the element that had focus when the pursuit started" is recorded when the navigation sets the pursuit's target, not when `pursue()` starts. `pursue()` restarts whenever `deps` re-arm it, and a key in a control usually writes params that redraw content and re-arm it. Recorded at restart, it would be the reader's control, and the section would take focus from it anyway.

`src/sections/spy.tsx`:

- `focusSection(el, focus = true)` always sets `data-section-target`; it adds `tabindex` and focuses only when `focus` is true. `jumpToSection` still calls it with focus.
- A `targetFocus` ref holds `document.activeElement` from the moment the layout effect sets `target` (a deep link, a restore, a router navigation to a section).
- When a pursuit settles, it focuses the section only if `document.activeElement` is null, `document.body`, or still that element. Otherwise it only marks the section. Scrolling is unchanged.

Tests in `spy.test.tsx`, "scroll attribution › focus when a pursuit settles". They stub a page whose height keeps growing until released and a `scrollIntoView` that parks the section.

- "with focus untouched, the section is focused and marked": passes before and after, as a guard.
- "a control the reader focuses meanwhile keeps focus, through a re-arm; the section is still marked". A load at `?s=c` starts a pursuit. A radio inside `sec-c` is focused and gets an ArrowRight. A `deps` change re-arms the pursuit, then the layout settles. Before the fix, focus ended on `sec-c`. Now it stays on the radio, and `sec-c` has `data-section-target`. The test also fails if focus is recorded when `pursue()` starts.

All 660 unit tests and 52 site e2e tests pass.

README: the section spy's "Deep links that land" bullet now documents `data-section-target` and the focus rule.

Not covered by e2e: on the demo site a deep-link pursuit settles within about 500 ms, too fast to focus a control first reliably. The unit test drives the sequence deterministically instead.
