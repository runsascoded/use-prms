# `codesParam` options: a default other than "all", and group codes

**Status:** requested 2026-12-19 from the path session (`~/c/hccs/path`). It replaces the `setParam` that pltly's `specs/controls.md` drafted: that is `codesParam` plus these two options, so it belongs here.

## Why

`codesParam(allValues, codeMap, separator)` omits the param only when every value is selected, and has no way to write a set of values as one code. Consumers work around both:

- **path's `dayTypesParam`** (`www/src/dayTypes.ts`) is hand-written. Its default is Weekday + Saturday + Sunday (not Holiday), and `e` stands for Saturday + Sunday: written whenever both are selected, read back as both. `e` is how older links wrote the single "Weekend" day type, so they kept their meaning when path split it into Saturday and Sunday; it also keeps the param short (`?d=weh`, not `?d=wsuh`).
- **path's `airportsParam`** (`www/src/Airports.tsx`) passes `['EWR']` as `allValues` so that "EWR only" is the omitted default. It works, but only because encoding never consults `allValues` beyond that check; `allValues` no longer means what it says.
- **hbt's `sectorsParam`** (`www/src/components/CrowdingChart.tsx`) is a hand-written set codec whose default is 4 of 6 sectors.
- **ctbk's day-of-week picker** (branch `sp-stats`) has Weekdays and Weekend groups; group codes would let its param name them.

## API

The third argument takes an options object, or a separator string as now:

```ts
codesParam<T extends string>(
  allValues: readonly T[],
  codeMap: CodeMap<T>,
  options?: string | {
    separator?: string
    /** The selection the param omits; default `allValues`. */
    default?: readonly T[]
    /** Codes for sets of values, e.g. `{ e: ['saturday', 'sunday'] }`. Groups must be disjoint, and their codes
     *  distinct from `codeMap`'s. */
    groups?: Record<string, readonly T[]>
  },
): Param<T[]>
```

path's codec becomes:

```ts
codesParam(DAY_TYPES, { weekday: 'w', saturday: 's', sunday: 'u', holiday: 'h' }, {
  default: ['weekday', 'saturday', 'sunday'],
  groups: { e: ['saturday', 'sunday'] },
})
```

## Behavior

- **Omitted** when the selection equals `default` as a set (any order). Every other selection is written, "all" included when it isn't the default (path: all four day types → `weh`).
- **Empty** selection → `''`, as now.
- **Groups, encoding:** a group whose members are all selected is written as its code, in its first member's place; a partly selected group's members are written one by one (`ws` for Weekday + Saturday).
- **Groups, decoding:** a group code expands to its members. Unknown codes are dropped, as now.
- **Order:** decode returns values in `allValues` order, so a selection doesn't depend on the order its codes were written. Consider also encoding in `allValues` order, so the same selection always writes the same URL whatever order the user clicked in (path's hand-written codec does both). Encoding order is a visible change for existing callers' URLs (old URLs still decode), so it could be an option if that matters.

## Tests

Round-trips, with exact equality, for path's day types:

| Selection | Encoded |
|---|---|
| weekday, saturday, sunday (default) | omitted |
| all four | `weh` |
| weekday, saturday | `ws` |
| saturday, sunday | `e` |
| sunday, holiday | `uh` |
| none | `''` |

Plus: decoding `hsw` gives weekday, saturday, holiday; a default that isn't "all" (`['EWR']`) omits only that selection; the separator-string form is unchanged.

## Downstream

When published, path replaces `dayTypesParam`'s body and `airportsParam`'s `allValues` workaround; hbt replaces `sectorsParam`; ctbk can name its day-of-week groups.

## Implementation

- `codesParam(allValues, codeMap, options?)`: `options` is a separator string as before, or `CodesParamOptions` (`separator`, `default`, `groups`), exported from `use-prms` and `use-prms/core`.
- **Order:** decode and encode both use `allValues` order (then any other `codeMap` values), without an option. A selection has one URL whatever order it was clicked in. Existing URLs written in another order still decode (to the same set) and are classified stale. A permutation param (separate) is the tool for an order.
- **Repeats** decode once (`esu` → saturday, sunday).
- **Validation, at construction:**
  - groups must be disjoint;
  - a group's code can't be a value's code;
  - without a separator, a group's code must be one character, since codes are split per character.

  Each throws `codesParam: …`. `codeMap`'s own codes aren't checked, so existing callers can't start throwing.
- **Tests:** `src/params.test.ts`: the spec's table (each row both ways), `hsw`, the `['EWR']` default, the options separator, canonical order, multi-character group codes with a separator, and the three validation errors. 12 fail with the old `codesParam`.
- **Demo:** "Day types (default + group)" in the code-mapping section (`?dy`, path's day types), plus its row in the reflection panel. The code sample now passes real `allValues` (it showed `[]`).
  - E2E (`params.spec.ts`): clicking through Holiday, Weekday, Sunday… writes `weh`, `eh`, `sh`, `s`, `e`, and finally omits the param.
  - E2E: `/?dy=he` selects Saturday, Sunday and Holiday.
- **README:** day-types example; set semantics; one-character group codes.
