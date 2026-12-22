# Reflection a toolkit can find: a global handle, value labels, and the section param

From the hbt session (`~/c/hccs/hbt`), 2026-12-20. Pairs with use-kbd's [`url-params-action.md`][kbd spec], which surfaces this in every app's omnibar.

## Why

The user, on hbt's `/nyc?p=f`: "what's `p=f`?" The param registry ([`specs/done/param-reflection.md`](done/param-reflection.md)) can answer that, but:

1. **Nothing shows it.** use-prms ships no UI by design, and no app has built one. The user wants every app that uses use-kbd to offer it by default. use-kbd shouldn't import use-prms to do that, so it needs a way to find the registry without a dependency.
2. **It can't say what a value means.** `describe` has `label`, `description` and `examples`, so the best a panel can show is "p: f". Most of these keys hold short codes (`f`, `s`, `nynj`, `3h`) that need a label per value.
3. **The section param doesn't register.** `useSectionSpy` writes `p` but never calls `registerParam`, so `p` is missing from the registry, and `reflectUnknown` would list it as an unknown key.

## Changes

1. **A global handle.** On first import, set `globalThis[Symbol.for('use-prms.reflection')] = { version: 1, reflectParams, reflectUnknown, onReflectionChange }`, and don't overwrite one already there. A toolkit reads it without importing use-prms, and two copies of use-prms in one bundle still share one handle.
2. **Value labels.** Add `values?: Record<string, string>` to `ParamDescribe` (encoded value → label: `{ f: 'NYC-wide CBD flows', h: 'Persons entering by hour' }`). `ParamReflection` gains `valueLabel?: string` for the current raw value. Multi-value params label each part (`valueLabels?: string[]`).
3. **Sections register.** `useSectionSpy` registers its key (`p` by default) with `label: 'Section'` and `values` built from the sections it's given. Use their titles, where the host passes `{ id, code, title }` or a `titles` map; otherwise each section's element id, so `f` reads as `nyc-flow-map`.

## Check

- Tests: the handle exists after import and survives a second copy; `valueLabel` follows the URL; a mounted `useSectionSpy` shows in `reflectParams()` with its codes labeled, and its key isn't in `reflectUnknown()`.
- In hbt, after both specs land: open the omnibar on `/nyc?p=f`, find "URL parameters", and see `p` labeled as the section, with `f` named.

[kbd spec]: ../../use-kbd/specs/url-params-action.md

## Implementation

- **The registry is shared, not just the handle.** tsup builds each entry point with `splitting: false`, so `use-prms`, `use-prms/core`, `/hash`, `/vue` and `/sections` each bundle their own copy of the registry module. A spy registering from `use-prms/sections` would have landed in a registry `reflectParams` (from `use-prms`) never reads. So `registry.ts` keeps its state (`live`, `catalogue`, `listeners`) at `globalThis[Symbol.for('use-prms.registry')]` (`RegistryState`, `version: 1`). The first copy creates it, and later copies of the same version join it. A different version's state is left alone.
- **The handle:** the pure read side moved from `reflection.ts` to `reflect.ts`. It's exported from `use-prms/core`, and `reflection.ts` keeps only `useParamReflection`. Loading `reflect.ts` publishes `ReflectionHandle` (`{ version: 1, reflectParams, reflectUnknown, onReflectionChange }`) at `REFLECTION_HANDLE_KEY` (`Symbol.for('use-prms.reflection')`) if nothing is there yet. Every entry's bundle publishes it: `use-prms/sections` imports `reflect.ts` for that (about 5 KB more, unminified), so a sections-only app has a handle. Since the registry is shared, the first copy's handle sees every copy's params.
- **Strategy:** the handle's `reflectParams()` defaults to the publishing copy's default strategy, which may not be the app's (see the follow-up below). A reader should pass `strategy: 'query'` and/or `'hash'`.
- **Value labels:** `ParamDescribe.values?: Record<string, string>` is carried by the hooks' `describe`, `useUrlAlias`, and `describeParams`. Live and catalogue entries merge as for the other metadata. `ParamReflection.valueLabel` is `values[raw]` when the URL has a value with a label (own properties only, so `?p=constructor` has none). A multi param gets `valueLabels`: one per URL value, `undefined` where a value has no label.
- **Sections register** in param mode only, under the mode's location (`'query'` by default). The registration has:
  - `label: 'Section'`, which the new `describe` option (label, description, examples) can override;
  - `values`: each section's encoded value mapped to its title from the new `titles` option (by id), or else its id;
  - a codec that decodes a value to its section's id (aliases resolved). So `?s=<alias>` reflects as stale with the current code as `canonical`, and `?s=<unknown>` as malformed.

  It re-registers when the mode, the section list or `deps` change; `deps` covers sections a selector finds only once content lands. Fragment mode registers nothing.
- **Tests:**
  - `src/reflect.test.ts`: the handle is published; a second copy (`vi.resetModules()` + re-import) keeps the first copy's handle and shares its registry both ways; `valueLabel` follows the URL; multi `valueLabels`; catalogue `values` survive a live hook without them.
  - `src/sections/spy.test.tsx` "reflection": registration with titles and id fallback, alias → stale, unknown → malformed, `describe`, unregistering on unmount, nothing in fragment mode.
  - Checked against `dist/`: a param registered through `dist/core.js` is visible to `dist/index.js` and to the handle.
- **Demo:** the spy passes `titles` (from `SECTION_NAV`). The reflection table shows a value's label as a tooltip on the value, with a dotted underline. Shown inline, it would resize the column as the spy writes `?s=` and reflow the page, the problem `c281ec4` fixed. E2E (`params.spec.ts`, "URL reflection panel"): on `/?s=codes`, the `s` row is "Section" and its value's tooltip reads "Code mapping".
- **README:** "URL Reflection" covers `values`, `valueLabel(s)`, the section param, and "For toolkits" (the handle and the shared registry); the Section Spy example shows `titles`.

## Follow-ups

- **Default strategy is per copy (pre-existing).** `useSectionSpy`'s `resolveMode` checks `getDefaultStrategy() === hashStrategy`, but `dist/sections.js` has its own `defaultStrategy`, which `use-prms/hash` never sets. So with the built package, the spy doesn't refuse fragment mode under `use-prms/hash`, and a mode-less `useSectionSpy()` would write `#id` over the hash params. The demo disables its fragment button under `/hash`, so the e2e doesn't catch it. The fix is to share the default strategy the same way (`globalThis`). That would also give the handle the app's own default.
- **hbt** passes `titles` (or `describe`) to its spy and adds `describe.values` to its code params. **use-kbd** implements `url-params-action.md` against the handle.
