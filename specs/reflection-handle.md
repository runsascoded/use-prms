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
