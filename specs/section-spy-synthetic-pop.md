# `useSectionSpy`: a synthetic `popstate` carrying a section the reader has left scrolls back to it

From ctbk (2026-12-23). On ctbk.dev's Home page, a reader who scrolls from the chart (`plot`) into the map (`map`) as the map mounts can be thrown back to the top. ctbk pins `use-prms` dist `efa7333`; `src/sections/` is unchanged since, so `v0.6.0` has it too.

## What happens

Instrumented e2e run on ctbk's Home page (`?section=` param mode; the spy gets React Router's `location` / `useNavigationType` as `nav`). Times are ms since navigation:

| ms | Event |
|---|---|
| 425 | The reader stops at the map's heading; the reference line is still in `plot`. The spy writes `?section=plot` (`silentReplaceState`). |
| 1592, 1603 | The map mounts, and its `useUrlState` params write (`writeParams`): `replaceState` with the entry's state copied (same `upKey`), then a synthetic `popstate`. React Router reads `?section=plot`, as `POP`. |
| 1701 | The reader scrolls to the map's middle. The spy writes `?section=map`. |
| 1849 | React commits the router's location change, ~250 ms after the `popstate`: Home is a heavy render. The spy's layout effect: same path, same key, `next.section = 'plot'`, `prev.section = ''`, `live = 'map'`. `navScroll`'s same-path rule, `next.section !== live && next.section !== prev.section`, holds, so it returns `{ kind: 'section', id: 'plot' }`. `pursue()` calls `scrollIntoView` on `#plot`: the page jumps to the top (again at 2102). |

The window is the gap between the synthetic `popstate` and React's commit of it. Any page that re-renders slowly on a location change widens it. ctbk's e2e test, which scrolls in two quick steps, hit it in up to 30% of runs.

## Why

`nav.test.ts` already states the rule: "same-path param changes (`?d=`, use-prms re-syncing the router to the spy's section) never move the page". Its case has the carried section equal to `live`. But the section a synthetic `popstate` carries is whatever the URL held when it fired. By the time the router's change commits, the spy may have written another section, and the carried one then reads as a section the router has never seen.

## Fix

In `navScroll`: a same-path `POP` that keeps the entry's key is always a re-sync (`writeParams`' synthetic `popstate`, or another library's), never the reader's navigation. A real back/forward lands on another entry, and so another key. Return `{ kind: 'none' }` for it, whatever the section:

```ts
if (navType === 'POP' && next.key === prev.key && !pathChanged) return { kind: 'none' }
```

The layout effect then rewrites the URL's section to `live`, as it already does for `none`.

`jumpToSection` writes with `silentPushState` / `silentReplaceState`, with no `popstate`, so jumps are unaffected.

## Tests

- `nav.test.ts`: `navScroll(sec('/', '', 'k'), sec('/', 'plot', 'k'), 'POP', 'map', undefined)` → `{ kind: 'none' }`. It fails today, returning `{ kind: 'section', id: 'plot' }`.
- `spy.test.tsx`, if it can drive the sequence: spy at section `a`; silent write `?s=a`; a `writeParams` (synthetic `popstate`) whose commit is delayed until after the spy has written `?s=b`. The page must not scroll to `a`.
- Keep `a same-path link to a section other than the live one scrolls to it` (a `PUSH`) passing.

## Then in ctbk

Bump `use-prms` (`pds gh use-prms`). Change `www/e2e/map-embed.spec.ts`'s `openHomeMap` back to scrolling in two steps (`scrollIntoViewIfNeeded` on `#map`, then centering the map), which reproduces the bug without the fix.
