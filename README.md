# use-prms

[![npm version](https://img.shields.io/npm/v/use-prms)](https://www.npmjs.com/package/use-prms)
[![license](https://img.shields.io/npm/l/use-prms)](https://github.com/runsascoded/use-prms/blob/main/LICENSE)
[![bundle size](https://img.shields.io/bundlephobia/minzip/use-prms)](https://bundlephobia.com/package/use-prms)

Type-safe URL-parameter (query and hash) management with minimal, human-readable encoding and decoding.

<!-- `toc` -->
- [Features](#features)
- [Installation](#install)
- [Quick Start](#quick-start)
- [Built-in Param Types](#param-types)
- [Custom Params](#custom)
- [Batch Updates](#batch)
- [Multi-key State](#alias)
- [URL Encoding](#encoding)
- [Binary Encoding](#binary)
- [Map / Tuple Params](#tuple)
- [Tag Filters](#tag-filter)
- [Flag Packs](#flag-pack)
- [Date Sets](#dates)
- [URL Diagnostics](#diagnostics)
- [URL Reflection](#reflection)
- [Section Spy](#sections)
- [Framework-Agnostic Core](#core)
- [Vue](#vue)
- [Hash Params](#hash)
- [API Reference](#api)
- [Examples](#examples)
- [Reverse Inspo](#reverse-inspo)
- [License](#license)

## Features <a id="features"></a>

- 🎯 **Type-safe**: Full TypeScript support with generic `Param<T>` interface
- 📦 **Tiny URLs**: Smart encoding - omit defaults, use short keys, `+` for spaces
- ⚛️ **React & Vue bindings**: `useUrlState()` / `useUrlStates()` for both, on a shared engine — identical URLs from either (`use-prms` / `use-prms/vue`)
- 🔧 **Framework-agnostic core**: codecs, strategies, diagnostics, and the `UrlBinding` engine run anywhere (Workers, Node) via `use-prms/core`
- 🌳 **Tree-shakeable**: ESM + CJS builds with TypeScript declarations
- 0️⃣ **Zero dependencies**: React and Vue are optional peer dependencies
- 🔁 **Multi-value params**: Support for repeated keys like `?tag=a&tag=b`
- #️⃣ **Hash params**: Use hash fragment (`#key=value`) instead of query string

## Installation <a id="install"></a>

```bash
npm install use-prms
```
Or:
```bash
pnpm add use-prms
```

## Quick Start <a id="quick-start"></a>

```typescript
import { useUrlState, boolParam, stringParam, intParam } from 'use-prms'

function MyComponent() {
  const [zoom, setZoom] = useUrlState('z', boolParam)
  const [device, setDevice] = useUrlState('d', stringParam())
  const [count, setCount] = useUrlState('n', intParam(10))

  // URL: ?z&d=gym&n=5
  // zoom = true, device = "gym", count = 5

  return (
    <div>
      <button onClick={() => setZoom(!zoom)}>Toggle Zoom</button>
      <input value={device ?? ''} onChange={e => setDevice(e.target.value)} />
      <button onClick={() => setCount(count + 1)}>Count: {count}</button>
    </div>
  )
}
```

## Built-in Param Types <a id="param-types"></a>

### Boolean
```typescript
const [enabled, setEnabled] = useUrlState('e', boolParam)
// ?e → true
// (absent) → false
```

### Strings
```typescript
const [name, setName] = useUrlState('n', stringParam())           // optional
const [mode, setMode] = useUrlState('m', defStringParam('auto'))  // with default
// ?n=foo → "foo"
// (absent) → undefined / "auto"
```

### Numbers
```typescript
const [count, setCount] = useUrlState('c', intParam(0))
const [ratio, setRatio] = useUrlState('r', floatParam(1.0))
const [id, setId] = useUrlState('id', optIntParam)           // number | null
const [iso, setIso] = useUrlState('iso', optFloatParam())    // number | null
// ?c=5&r=1.5&id=123&iso=<base64> → 5, 1.5, 123, 0.75
// (absent) → 0, 1.0, null, null
```

### Enums
```typescript
const [theme, setTheme] = useUrlState(
  't',
  enumParam('light', ['light', 'dark', 'auto'] as const)
)
// ?t=dark → "dark"
// ?t=invalid → "light" (warns in console)
```

### Arrays (delimiter-separated)
```typescript
const [tags, setTags] = useUrlState('tags', stringsParam([], ','))
const [ids, setIds] = useUrlState('ids', numberArrayParam([]))
// ?tags=foo,bar,baz → ["foo", "bar", "baz"]
// ?ids=1,2,3 → [1, 2, 3]
```

### Multi-value Arrays (repeated keys)
```typescript
import { useMultiUrlState, multiStringParam, multiIntParam } from 'use-prms'

const [tags, setTags] = useMultiUrlState('tag', multiStringParam())
// ?tag=foo&tag=bar&tag=baz → ["foo", "bar", "baz"]

const [ids, setIds] = useMultiUrlState('id', multiIntParam())
// ?id=1&id=2&id=3 → [1, 2, 3]

// Also available: multiFloatParam()
```

### Compact Code Mapping
```typescript
// Single value with short codes
const [metric, setMetric] = useUrlState('y', codeParam('Rides', {
  Rides: 'r',
  Minutes: 'm',
}))
// ?y=m → "Minutes", omitted for default "Rides"

// Multi-value with short codes (omits when all selected)
const [regions, setRegions] = useUrlState('r', codesParam(
  ['NYC', 'JC', 'HOB'],
  { NYC: 'n', JC: 'j', HOB: 'h' }
))
// ?r=nj → ["NYC", "JC"], omitted when all three selected

// A default other than "all", and a code for a group of values
const [dayTypes, setDayTypes] = useUrlState('d', codesParam(
  ['weekday', 'saturday', 'sunday', 'holiday'],
  { weekday: 'w', saturday: 's', sunday: 'u', holiday: 'h' },
  { default: ['weekday', 'saturday', 'sunday'], groups: { e: ['saturday', 'sunday'] } },
))
// omitted for weekday + saturday + sunday; ?d=e → saturday + sunday;
// ?d=ws → weekday + saturday (a partly selected group is written member by member);
// ?d=weh → all four
```

A `codesParam` value is a set: it decodes in `allValues` order and is written in that order, so a selection has one URL however it was made. Group codes must be one character unless a `separator` is given (the third argument also takes a separator string, as before).

### Permutation (list order)
```typescript
// A list's order (e.g. a plot legend's, after dragging) as its index among all orders, in base 64
const series = ['PATH', 'Ferry', 'Bus', 'Rail'] as const
const [order, setOrder] = useUrlState('o', permutationParam(series))
// null → omitted (the app's default order applies, e.g. one computed from data)
// ['Ferry', 'PATH', 'Bus', 'Rail'] → ?o=1, ['Rail', 'Bus', 'Ferry', 'PATH'] → ?o=N (4! − 1 = 23)

// Or with a fixed default, omitted from the URL:
permutationParam(series, { default: series })  // Param<Series[]>

// Or as its leading items' one-character codes, until the rest are in list order:
permutationParam(series, { codes: { PATH: 'p', Ferry: 'f', Bus: 'b', Rail: 'r' } })
// ['Ferry', 'PATH', 'Bus', 'Rail'] → ?o=f, ['Bus', 'Ferry', 'PATH', 'Rail'] → ?o=bf, the canonical order → ?o=p
```

The index is relative to the canonical list, so it doesn't depend on a view's default order. The list is append-only: items added later go last in old URLs' orders; removing or reordering items changes them. 10 items take at most 4 characters, 20 items 11. Encoding completes a partial order (unknown items dropped, missing ones appended in canonical order). `permutationIndex(order, canonical)` and `permutationAt(index, canonical)` are exported too.

With `codes` (one character each, from `0-9A-Za-z-_`; `[item, code]` pairs for items that aren't strings), the URL is longer (up to one character per item but the last) but readable, and stable in a way the index isn't: an item keeps its place in old URLs as long as it keeps its code, whatever is added, removed or reordered around it. Unknown or repeated codes are skipped (`stale`); a value with no known code is `malformed`.

### Pagination
```typescript
const [page, setPage] = useUrlState('p', paginationParam(20))
// Encodes offset + pageSize compactly using + as delimiter:
// { offset: 0, pageSize: 20 } → (omitted)
// { offset: 0, pageSize: 50 } → ?p=+50
// { offset: 100, pageSize: 20 } → ?p=100
// { offset: 100, pageSize: 50 } → ?p=100+50
```

## Custom Params <a id="custom"></a>

Create your own param encoders/decoders:

```typescript
import type { Param } from 'use-prms'

// Example: Compact date encoding (YYMMDD)
const dateParam: Param<Date> = {
  encode: (date) => {
    const yy = String(date.getFullYear()).slice(-2)
    const mm = String(date.getMonth() + 1).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    return `${yy}${mm}${dd}`
  },
  decode: (str) => {
    if (!str || str.length !== 6) return new Date()
    const yy = parseInt('20' + str.slice(0, 2), 10)
    const mm = parseInt(str.slice(2, 4), 10) - 1
    const dd = parseInt(str.slice(4, 6), 10)
    return new Date(yy, mm, dd)
  }
}

const [date, setDate] = useUrlState('d', dateParam)
// ?d=251123 → Date(2025, 10, 23)
```

When `decode` falls back to a default for a value it can't parse, also give the param `accepts(encoded)`: whether `decode` takes its value from `encoded`. [Diagnostics](#diagnostics) and [reflection](#reflection) use it to tell an unreadable value (malformed) from the default written out (`?c=0` for `intParam(0)`: stale, and redundant). Likewise `encodeExplicit(value)`: `encode` without omitting the default, which reflection uses to show an absent param's default as a URL value. The built-in params have both, except `binaryParam`/`base64Param`, `pointParam`, `viewStateParam`, `datesParam` and `tagFilterParam`. Params whose default is absence (`boolParam`, `optIntParam`, `optFloatParam`) don't need them.

## Batch Updates <a id="batch"></a>

Use `useUrlStates()` to update multiple parameters atomically:

```typescript
import { useUrlStates, intParam, boolParam } from 'use-prms'

const { values, setValues } = useUrlStates({
  page: intParam(1),
  size: intParam(20),
  grid: boolParam
})

// Update multiple params at once (single history entry)
setValues({ page: 2, size: 50 })
```

## Multi-key State <a id="alias"></a>

`useUrlAlias` resolves one logical value sourced from several URL keys —
the canonical key plus zero-or-more *aliases* — and normalizes the URL on
mount so shared links are predictable.

The prototypical case is supporting two URL spellings of the same id:

```typescript
import { stringParam, useUrlAlias } from 'use-prms'
import type { Param } from 'use-prms'

// Alias decoder: bare numeric id ↔ canonical `mp-<id>` form
const mpAliasParam: Param<string | undefined> = {
  encode: v => v ? v.slice(3) : undefined,
  decode: v => v ? `mp-${v}` : undefined,
}

const [materialId, setMaterialId] = useUrlAlias<string>({
  keys: ['m', 'mp'] as const,                       // index 0 = canonical
  params: { m: stringParam(), mp: mpAliasParam },
  merge: ({ m, mp }) => {
    if (m && mp && m !== mp) return new Error(`m=${m} vs mp=${mp}`)
    return m ?? mp
  },
})
```

Behavior:

| input URL | after mount | `materialId` |
|-----------|-------------|--------------|
| `?m=mp-2375705` | `?m=mp-2375705` (unchanged) | `'mp-2375705'` |
| `?mp=2375705` | `?m=mp-2375705` (alias adopted, stripped) | `'mp-2375705'` |
| `?m=mp-149&mp=2375705` | `?m=mp-149` (canonical wins, conflict warned) | `'mp-149'` |
| *(none)* | *(none)* | `undefined` |

`setMaterialId` always writes to the canonical key (`m`), never the
alias.

### Options

- `keys`: ordered tuple — index 0 is the canonical write target, the
  rest are read-only aliases.
- `params`: per-key `Param<T | undefined>`. Different aliases can use
  different decoders (e.g. `mp` maps `'2375705' → 'mp-2375705'`).
- `merge(vals)`: combine the decoded values into one. Return the value
  (or `undefined`), or return / throw an `Error` to signal a conflict.
- `onConflict`: `'warn'` (default — `console.warn` + adopt the canonical
  key's decoded value), `'throw'`, or a callback `(err: Error) => void`.
- `canonicalizeOnMount`: default `true`. Strips alias keys and rewrites
  the canonical key on first render. Set `false` to leave the URL alone.

## URL Encoding <a id="encoding"></a>

- **Spaces**: Encoded as `+` (standard form-urlencoded)
- **`,` `:` `/` `@`**: Written as is (`?ym=25-06,26-05`, not `%2C`): they're legal in a query or fragment, and read back the same either way
- **Defaults**: Omitted from URL (keeps URLs minimal)
- **Booleans**: Present = true (`?z`), absent = false
- **Empty values**: Valueless params (`?key` without `=`)

Example:
```typescript
const [devices, setDevices] = useUrlState('d', stringsParam([], ' '))
setDevices(['gym', 'bedroom'])
// URL: ?d=gym+bedroom
```

## Binary Encoding <a id="binary"></a>

For complex data that doesn't fit well into string encoding, `use-prms` provides binary encoding utilities with URL-safe base64.

### BitBuffer

Low-level bit packing for custom binary formats:

```typescript
import { BitBuffer } from 'use-prms'

// Encoding
const buf = new BitBuffer()
buf.encodeInt(myEnum, 3)      // 3 bits for enum (0-7)
buf.encodeInt(myCount, 8)     // 8 bits for count (0-255)
buf.encodeBigInt(myId, 48)    // 48 bits for ID
const urlParam = buf.toBase64()

// Decoding
const buf = BitBuffer.fromBase64(urlParam)
const myEnum = buf.decodeInt(3)
const myCount = buf.decodeInt(8)
const myId = buf.decodeBigInt(48)
```

### Float Params

Encode floats compactly as base64:

```typescript
import { floatParam, optFloatParam } from 'use-prms'

// Lossless (11 chars, exact IEEE 754)
const [zoom, setZoom] = useUrlState('z', floatParam(1.0))

// Lossy (fewer chars, configurable precision)
const [lat, setLat] = useUrlState('lat', floatParam({
  default: 0,
  exp: 5,      // exponent bits
  mant: 22,    // mantissa bits (~7 decimal digits)
}))

// Optional (null when absent, like optIntParam)
const [iso, setIso] = useUrlState('iso', optFloatParam())
const [level, setLevel] = useUrlState('lv', optFloatParam({
  encoding: 'string', decimals: 2,
}))
```

### Point Params

Encode 2D points compactly:

```typescript
import { pointParam } from 'use-prms'

// String encoding (human-readable)
const [pos, setPos] = useUrlState('p', pointParam({ encoding: 'string', decimals: 2 }))
// ?p=1.23+5.68 → { x: 1.23, y: 5.68 }

// Binary encoding (more compact, default)
const [pos, setPos] = useUrlState('p', pointParam({ precision: 22 }))
// ?p=<base64> → { x: 1.234, y: 5.678 }
```

### Custom Alphabets

Choose between standard base64url or ASCII-sorted alphabet:

```typescript
import { ALPHABETS, binaryParam, floatParam } from 'use-prms'

// Standard RFC 4648 (default)
// ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_

// ASCII-sorted (lexicographic sort = numeric sort)
// -0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz

const param = floatParam({ default: 0, alphabet: 'sortable' })
```

The `sortable` alphabet is useful when encoded strings need to sort in the same order as their numeric values (e.g., for database indexing).

## Map / Tuple Params <a id="tuple"></a>

For URL params that pack multiple numbers into a single value (lat/lng/zoom, bounding boxes, camera state, …), use `numberTupleParam` or one of the named wrappers built on top of it.

### `numberTupleParam`

A general-purpose primitive: declares a heterogeneous tuple of numbers (each with its own encoding — `decimals`, `sigfigs`, or `int`) at typed paths within a shape `T`. The path type `NumberPath<T>` is recursive, so dotted paths like `'sw.lat'` autocomplete and reject non-number leaves.

```typescript
import { numberTupleParam } from 'use-prms'

type Camera = { lat: number; lng: number; zoom: number; pitch: number }

const cam = numberTupleParam<Camera>({
  default: { lat: 0, lng: 0, zoom: 0, pitch: 0 },
  fields: [
    { path: 'lat',   decimals: 4 },
    { path: 'lng',   decimals: 4 },
    { path: 'zoom',  decimals: 2 },
    { path: 'pitch', int: true },
  ],
})
// ?cam=40.7400-74.0120+11.80+45  (signDelim default; ` ` URL-encodes to `+`)
```

`fields[i]` accepts exactly one of `decimals`, `sigfigs`, or `int`. Nested shapes work via dotted paths:

```typescript
type BBox = { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } }

const bb = numberTupleParam<BBox>({
  default: { sw: { lat: 0, lng: 0 }, ne: { lat: 0, lng: 0 } },
  fields: [
    { path: 'sw.lat', decimals: 4 },
    { path: 'sw.lng', decimals: 4 },
    { path: 'ne.lat', decimals: 4 },
    { path: 'ne.lng', decimals: 4 },
  ],
})
```

### `signDelim` and auto-migration

By default, `numberTupleParam` (and the named wrappers below) use a "sign-as-delimiter" encoding: a space (URL-encodes to `+`) between non-negative numbers, no delimiter before negative numbers (the `-` itself separates). This reads naturally for signed coordinates.

```
{ lat: 40.74, lng: -74.01, zoom: 11.8 }
→  '40.7400-74.0100 11.80'   (literal: `40.7400-74.0100+11.80` in URL)
```

The decoder splits on any non-numeric char (`[ +\-_,]` etc.), so URLs in older delimited formats (e.g. `40.7400_-74.0100_11.80`) parse correctly. On the next state change, encode emits the new format — auto-migrating bookmarks in place. Pass `signDelim: false` to opt out and use a strict `delimiter` (default `'_'`).

### Named wrappers

Three thin shells over `numberTupleParam` for the common map-state cases:

```typescript
import { llzParam, bboxParam, viewStateParam } from 'use-prms'

// Lat/lng/zoom (+ optional pitch/bearing)
const view = llzParam({
  default: { lat: 40.74, lng: -74.012, zoom: 11.8 },
  // latLngDecimals, zoomDecimals, pitchDecimals, bearingDecimals are individually configurable
})
// ?ll=40.7400-74.0120+11.80

// Bounding box (sw/ne corners)
const bb = bboxParam({
  default: { sw: { lat: 40.7, lng: -74.1 }, ne: { lat: 40.8, lng: -74.0 } },
})

// deck.gl-style ViewState; supports `default: null` for "no override / use auto-fit"
const vs = viewStateParam({ default: null, pitchFallback: 45 })
```

All three accept `signDelim`, `delimiter`, and per-field decimal options.

## Tag Filters <a id="tag-filter"></a>

`tagFilterParam<T>` encodes a tri-state tag filter: each tag is independently `'in'` (item must have), `'out'` (must not have), or `'off'` (no constraint). Per-tag *defaults* are part of the param spec, and only **overrides of those defaults** land in the URL — clean URLs stay clean.

```typescript
import { tagFilterParam, useUrlState } from 'use-prms'

type RunTag = 'AR' | 'MaskGIT' | 'CE' | 'EMD' | 'bunk' | 'smoke'

const [filters, setFilters] = useUrlState(
  'tags',
  tagFilterParam<RunTag>({
    defaults: { bunk: 'out' },  // tags not listed default to 'off'
  }),
)
// filters: Map<RunTag, 'in' | 'out' | 'off'>   (overrides only)
```

URL encoding mirrors the `numberTupleParam` sign-as-delim convention: tokens are space-separated (which `URLSearchParams` encodes as `+`), with single-char prefixes selecting state.

| Filter Map                          | URL                  |
| ----------------------------------- | -------------------- |
| `{}` (all defaults)                 | (param absent)       |
| `{ CE: 'in' }`                      | `?tags=CE`           |
| `{ CE: 'in', EMD: 'out' }`          | `?tags=CE+-EMD`      |
| `{ bunk: 'off' }`                   | `?tags=~bunk`        |
| `{ CE: 'in', bunk: 'off' }`         | `?tags=CE+~bunk`     |
| `{ 'CE+EMD': 'in' }`                | `?tags=CE%2BEMD`     |

Defaults: `in: ''`, `out: '-'`, `off: '~'`. Override via `prefixes: { in?, out?, off? }`; `out` and `off` must be non-empty and distinct. Tag names that begin with a configured prefix (or contain whitespace) throw at construction time.

### Helpers

`use-prms` exports three standalone helpers for working with the resulting `Map`. They each take the per-tag defaults as their last argument (so you can keep the defaults next to the param definition):

```typescript
import {
  effectiveTagState, runPassesTagFilters, cycleTagFilter,
} from 'use-prms'

const defaults = { bunk: 'out' } as const

effectiveTagState(filters, 'bunk', defaults)
// → 'out' when filters has no 'bunk' override

runPassesTagFilters(item.tags, filters, defaults)
// → boolean — AND across all 'in'/'out' constraints (defaults included)

setFilters(cycleTagFilter(filters, 'CE', defaults))
// Advance CE one step around in → out → off → in.
// If the new state matches the per-tag default, the entry is removed
// from the Map so the URL stays minimal. Returns a fresh Map.
```

`cycleTagFilter` accepts an optional fourth argument to override the cycle order (default `['in', 'out', 'off']`); e.g. pass `['off', 'in', 'out']` to visit `'in'` before `'out'`.

## Flag Packs <a id="flag-pack"></a>

`flagPackParam` collapses N boolean flags into one URL key. Each entry in the spec is `<letter>: <default>`; the encoded value lists only the letters whose current state differs from their default, in spec-declared order. So when every flag is at its default, the key is omitted entirely.

```typescript
import { flagPackParam, useUrlState } from 'use-prms'

const flagsParam = flagPackParam({
  Z: true,  // default on; presence in pack means Z=false
  H: true,
  A: true,
  C: true,
  L: true,
  E: true,
})

const [flags, setFlags] = useUrlState('_', flagsParam)
// initial URL `?_=ZH` → { Z: false, H: false, A: true, C: true, L: true, E: true }

setFlags({ ...flags, A: false })
// URL becomes `?_=ZHA`
```

| Flags | URL |
| ----- | --- |
| all defaults | *(absent)* |
| `Z` off | `?_=Z` |
| `Z`, `H` off | `?_=ZH` |
| `Z` default-on flipped off + `G` default-off flipped on | `?_=ZG` |

Declaration order is canonical — `?_=HZ` decodes to the same state as `?_=ZH`, but encode emits `?_=ZH`. `cleanUrl({ stale: 'normalize' })` will rewrite stale orderings, duplicates (`?_=ZZ` → `?_=Z`), and empty packs (`?_=` → absent).

Decode is lenient: unknown letters are silently ignored (they fall under `inspectUrl`'s `stale`/`unrecognized` diagnostics when round-tripped against the spec), and multi-character flag tokens are matched longest-prefix first.

## Date Sets <a id="dates"></a>

`datesParam` encodes a set of ISO dates at a length someone might actually share. The naive form of a week is ~90 characters of mostly redundant digits; this says the same in 9.

```typescript
import { datesParam, useUrlState } from 'use-prms'

const [dates, setDates] = useUrlState('c', datesParam())
// ?c=260818-24 → ['2026-08-18', '2026-08-19', ..., '2026-08-24']
```

Three compressions, in order of how much they buy:

1. **Runs contract.** Calendar-consecutive days collapse to `start-end`. A week costs one token whatever its length.
2. **Digits are inherited.** Each token drops the leading digits it shares with the one before it. A token is 2 (day), 4 (month-day), 6 (2-digit year), or 8 digits (full year). The first token is never abbreviated.
3. **The separator is a space.** `URLSearchParams` writes it as `+` and reads it back as a space, so the URL bar shows `?c=260731+0805+24-25` with nothing escaped. Decode also accepts a literal `+`.

| Dates | URL |
| ----- | --- |
| *(empty)* | *(absent)* |
| Aug 24, 2026 | `?c=260824` |
| Aug 18–24, 2026 | `?c=260818-24` |
| Jul 31, Aug 5, Aug 24–25 (2026) | `?c=260731+0805+24-25` |
| Dec 29 2025 – Jan 1 2026 | `?c=251229-260101` |
| Dec 31 1999, Jan 1 2100 | `?c=19991231+21000101` |

Canonical form is sorted ascending and deduped — a URL is a cache key and a thing people diff by eye. Decoding is deliberately lenient: an unparseable token (invalid calendar date, backwards range, leading abbreviated token with nothing to inherit from) is skipped rather than thrown. A typo should cost one day's state, not white-screen the page.

The 6-digit `YYMMDD` form hard-codes the 21st century (2000–2099). Dates outside that fall back to the 8-digit form. Values are ISO `YYYY-MM-DD` strings, not `Date`s — round-tripping a *day* through a timestamp invites exactly the local-vs-UTC bug this param exists to avoid.

### Half-open ranges (`latest` / `genesis`)

Pass `latest` or `genesis` to drop the matching end from the URL when a run touches the domain's boundary:

```typescript
const today = () => new Date().toISOString().slice(0, 10)

const [dates, setDates] = useUrlState('c', datesParam({
  latest:  today,           // string | (() => string)
  genesis: '2020-01-01',
}))
```

- A run ending at `latest` encodes as `start-` (trailing dash): `?c=260818-` = "Aug 18 through today".
- A run starting at `genesis` encodes as `-end` (leading dash): `?c=-260824` = "from the beginning through Aug 24".
- Both are resolved fresh on every encode/decode, so a callback form keeps the URL meaning "through today" as the calendar moves.
- Single-day selections that land on an anchor still encode as a single date (never `260826-` or `-260826`).
- A half-open token whose anchor isn't configured decodes to nothing — same lenient contract as any other malformed token.

| Anchor | Dates | URL |
| ------ | ----- | --- |
| `latest = 2026-08-24` | Aug 18–24, 2026 | `?c=260818-` |
| `genesis = 2026-08-18` | Aug 18–24, 2026 | `?c=-24` |
| both | Aug 1–3, Aug 10, Aug 20–31 | `?c=-03+10+20-` |

Also exported as pure functions for use outside React: `encodeDates(dates, options?)` and `decodeDates(encoded, options?)`.

## URL Diagnostics <a id="diagnostics"></a>

`use-prms` can report on the relationship between the URL and your declared param spec — which keys are unrecognized, which values are malformed (unreadable, so decoded to the default), and which are stale (read, but not as the param would write them; including the default written out, which normalizes to nothing). Reporting and cleanup are decoupled: you can observe without acting, act without observing, or both.

### Pure helpers (framework-agnostic)

```typescript
import { classifyParam, inspectUrl, cleanUrl, intParam, llzParam } from 'use-prms'

// Classify a single value
classifyParam(intParam(0), '5')        // { state: 'canonical', raw: '5' }
classifyParam(intParam(0), 'garbage')  // { state: 'malformed', raw: 'garbage', canonical: undefined }

const ll = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
classifyParam(ll, '40.76_-73.98_13.00')
//   → { state: 'stale', raw: '40.76_-73.98_13.00', canonical: '40.7600-73.9800 13.00' }

// Inspect the full URL — pure, no side effects
inspectUrl({ ll, n: intParam(0) })
//   → { unrecognized: ['legacy'], malformed: [{ key: 'n', raw: 'garbage', ... }], stale: [...] }

// Apply a cleanup policy in place (history.replaceState)
cleanUrl({ ll, n: intParam(0) }, {
  unrecognized: 'strip',     // default 'keep'
  malformed:    'reset',     // default 'keep'
  stale:        'normalize', // default 'keep'
})
```

`cleanUrl` returns the diagnostics it observed, so you can log/notify based on what was acted on.

### React integration

`useUrlState` returns a 3-tuple now (the 3rd element is additive — existing 2-element destructuring still works):

```typescript
const [view, setView, diag] = useUrlState('ll', llzParam({ default: ... }))
// diag: { state: 'absent' | 'canonical' | 'stale' | 'malformed', raw?, canonical? }

// Or fire-and-forget via callback:
useUrlState('ll', llz, {
  onDiagnostic: (d) => { if (d.state === 'malformed') toast.warn('bad URL') },
})
```

`useUrlStates` adds a `diagnostics` field plus two new options:

```typescript
const { values, setValues, diagnostics } = useUrlStates(
  { ll: llzParam(...), bb: bboxParam(...) },
  {
    // Fire whenever the URL changes
    onDiagnostics: (d) => console.log(d),

    // Auto-clean once on mount (orthogonal to onDiagnostics)
    cleanOnMount: { unrecognized: 'strip', stale: 'normalize' },
  },
)
```

A param's `accepts` decides the malformed/stale split: `?c=0` for `intParam(0)` is stale (`canonical: undefined`), `?c=x` malformed. For a param without `accepts`, any value that decodes to the default counts as malformed. That's a benign false positive for the default written out, since `cleanUrl` drops the key either way.

### Deprecating a param

`unrecognized: 'strip'` is too coarse when your app shares its URL with third-party tooling (analytics, A/B-test frameworks, share-link augmenters): it would clobber everything your app doesn't declare. For "we used to read this key, we don't anymore, please strip just this one", use `deprecated`:

```typescript
import { cleanUrl, llzParam } from 'use-prms'

const llz = llzParam({ default: { lat: 40.74, lng: -74.012, zoom: 11.8 } })

useEffect(() => {
  // Simple form: drop these keys (default: console.warn each one)
  cleanUrl({ llz }, { deprecated: ['v'] })

  // Migration form: rewrite old → new typed value, then drop the old key
  cleanUrl({ llz }, {
    deprecated: {
      v: (raw) => {
        const [lat, lng, zoom] = raw.split('_').map(Number)
        return { llz: { lat, lng, zoom } }
      },
      u: null,  // null = just drop (same as the array form)
    },
    onDeprecated: (info) => analytics.track('legacy_url_param', info),
    // onDeprecated: null  to silence the default warn
  })
}, [])
```

Surgical (only the named keys are touched, third-party params survive), independent of `unrecognized`, and both the strip and the migration land in one `replaceState`. `inspectUrl` mirrors this: `inspectUrl(params, { deprecated: [...] })` returns a `deprecated: string[]` field reporting which listed keys are actually in the URL.

Migration callbacks are type-checked against the declared `params`: keys must be declared, and values must match each param's `T`. A typo (`{ ll: ... }` instead of `{ llz: ... }`) or wrong value shape is caught at compile time, not at runtime.

## URL Reflection <a id="reflection"></a>

A running app can enumerate the params it has mounted and how the live URL maps onto them — so a host can render a "what does this URL mean?" panel, a `?`-key overlay, or a dev inspector, without the library dictating any UI.

Every `useUrlState` / `useUrlStates` / `useMultiUrlState` / `useUrlAlias` registers its key on mount (ref-counted) and unregisters on unmount. A new `describe?` option attaches human copy:

```typescript
const [count, setCount] = useUrlState('c', intParam(0), {
  describe: { label: 'Count', description: 'Items per page', examples: ['5', '20'] },
})

// Short codes can label each value: reflection reports `valueLabel: 'NYC-wide CBD flows'` for `?p=f`
const [plot, setPlot] = useUrlState('p', codeParam('flows', { flows: 'f', hourly: 'h' }), {
  describe: { label: 'Plot', values: { f: 'NYC-wide CBD flows', h: 'Persons entering by hour' } },
})
```

Read the registry against the current URL with the pure helpers, or the React hook:

```typescript
import { reflectParams, reflectUnknown, useParamReflection } from 'use-prms'

// Pure — framework-agnostic
reflectParams()   // → [{ key, label, value, state, raw, canonical, refs, defaultEncoded, ... }]
reflectUnknown()  // → [{ key, raw }]  (URL keys nothing registered)

// React — re-renders on hook mount/unmount and on URL navigation
const { params, unknown } = useParamReflection()
```

Each `ParamReflection` carries the param's live classification (`absent` / `canonical` / `stale` / `malformed`, the same axis as `classifyParam`), its decoded `value`, the `raw` URL value, the `canonical` form it would normalize to, and `atDefault` (whether `value` is the default). So a row tells apart a default that's absent (`absent`), written out (`stale` with no `canonical`: redundant), or fallen back to from an unreadable value (`malformed`). `defaultRaw` is the default's URL form (via `encodeExplicit`), and `defaultLabel` its `values` label, so an absent row can show `default: 1h · Peak hour`. For a whole-app catalogue of keys — including ones not currently mounted (they reflect with `refs: 0`) — register metadata once with `describeParams({ c: { label: 'Count', param: intParam(0) } })`; a live hook of the same key merges over it (the hook wins, the catalogue fills gaps). With `describe.values`, a row also has the URL value's `valueLabel` (`valueLabels` for a multi param, one per value). The section spy registers its own param (in param mode), labeled "Section", with each section's title as its value label. See the [demo](https://prms.rbw.sh/#section-reflection) for a panel built entirely from this API.

**Libraries' params.** A library that keeps its own state in the URL passes `owner` to its hooks (`useUrlState('view', param, { owner: 'file-tree' })`, likewise `useUrlStates`, the multi hooks, `useUrlAlias`, and `describeParams(entries, { owner })`). Reflection reports each row's `owner` (absent for the app's own params), so a host can group by it. One key registered by two owners (the app counts as one, `null`) is a conflict: they read and write one value. The row's `conflicts` lists each such key with its owners (`[{ key: 'q', owners: [null, 'file-tree'] }]`), and the registry warns once per key. An alias's keys all count as its owner's, so a library reading an old key name the app uses is caught too. A library can `describeParams` every key it may use, under its `owner`, to surface conflicts before its components mount. One owner registering a key from several components is fine.

**For toolkits.** Loading use-prms publishes a `ReflectionHandle` at `globalThis[Symbol.for('use-prms.reflection')]`: `{ version: 1, reflectParams, reflectUnknown, onReflectionChange }`. A toolkit (e.g. a command palette's "URL parameters" view) can read an app's params through it without depending on use-prms. Every copy of use-prms in a page shares one registry, kept on `globalThis` too: each entry point (`use-prms`, `use-prms/sections`, …) bundles its own copy, and an app can end up with two versions. The first copy's handle stays, and sees every copy's params. Pass `strategy` (`'query'` and/or `'hash'`) when calling it: its default is the publishing copy's, which may not be the app's.

## Section Spy <a id="sections"></a>

A separate entry point, `use-prms/sections`, names the section a reader is looking at in the URL — as a query param (`?s=diff`, visible to a dynamic `og:image`), a fragment (`#diff`), or off — and restores scroll across navigation. React-only; not re-exported from `use-prms` or `use-prms/hash`.

```typescript
import { useSectionSpy, useSectionInView, SectionLink, jumpToSection } from 'use-prms/sections'
import { useLocation, useNavigationType } from 'react-router-dom'

useSectionSpy({
  sections: { selector: 'section[id^="section-"]' },   // or an explicit id array, in page order
  mode: { kind: 'param', key: 's',                      // default key 's'; or { kind: 'fragment' }
    encode: id => id.replace(/^section-/, ''),          // ?s=boolean ↔ #section-boolean
    decode: v => `section-${v}` },
  nav: { location: useLocation(), navType: useNavigationType() },  // omit for a window adapter
  titles: { 'section-diff': 'Diff' },   // param mode: value labels for URL reflection (else the id)
})

const inView = useSectionInView()   // the current section (a store; for TOC highlighting)
```

What you get:

- **Deep links that land** — `?s=diff` (or `#diff`) scrolls its section under the header on load, *pursuing* it as late content (query data, lazy charts) settles above. Once it settles, the section gets `data-section-target` (for tests to wait on) and focus, unless the reader has focused something else meanwhile (a radio, a text field). Reader input ends the pursuit, and so does any scroll the spy didn't make (Tab to a far control, an app's `scrollIntoView` or `scrollBy`, find-in-page, Vimium): the page stays where it was taken, and the URL names the section in view. An ended pursuit marks nothing, so a test waiting on `data-section-target` shouldn't scroll first. A Back/Forward restore still holds its position until the layout settles.
- **A URL that names the view** — after any scroll the reader makes (wheel, keys, scrollbar, but also Vimium, find-in-page, an app's `scrollTo`), the in-view section is written with `replaceState` (no history spam), *silently* so no `useUrlState` consumer re-renders per frame, and always ending on the section actually in view. Only the spy's own scrolls (a deep link or restore being pursued, a jump settling) name nothing. Other params' writes (a `useUrlState` setter) never move the page, even when a slow render commits them after the reader has scrolled on.
- **Back/forward restore** — each history entry returns to where it was left.
- **Plain anchors just work** — in param mode, any `#id` fragment naming a section (or an `aliases` key) is adopted into `?s=` whenever it appears: an `<a href="#diff">` heading link, a nav menu, rendered Markdown, a hand-edited URL. The hash is dropped and the page lands on the section, as with `SectionLink`; Back returns to the pre-click entry. Other fragments (`#footnote-1`) are left alone, and the spy's writes never keep a section-id hash, so `?s=` and the fragment can't disagree.
- **Param mode for dOGI** — the fragment never reaches the server, but `?s=diff` does, so a Cloudflare Worker can render a per-section `og:image`. Under `use-prms/hash` the section defaults to the query (`?s=diff#e&c=5`) so it stays server-visible.

Helpers: `jumpToSection(id)` (scroll + name it), `sectionHref(id)` (a link / copy URL), `withoutSection(search)` (strip the section param), and `SectionLink` (a heading link: a plain click jumps, a modified / middle click opens natively). Fragment mode is refused under `use-prms/hash` (the fragment holds params) with a dev warning. See the [demo](https://prms.rbw.sh/#section-sections).

## Framework-Agnostic Core <a id="core"></a>

Every codec, the location strategies, multi-value parsing, the reflection registry, and URL diagnostics are framework-free. Import them from **`use-prms/core`** to use them with no UI framework in the module graph — a Cloudflare Worker, a Node script, a Svelte app:

```typescript
import { boolParam, serializeMultiParams, parseMultiParams } from 'use-prms/core'

// Encode
const params = { z: [boolParam.encode(true) ?? ''], d: ['gym'] }
const search = serializeMultiParams(params)  // "z&d=gym"

// Decode
const parsed = parseMultiParams('?z&d=gym')
const zoom = boolParam.decode(parsed.z?.[0])  // true
```

`use-prms/core` also exports the `UrlBinding` engine — the subscribe/snapshot + causality + debounce state machine that both the React and Vue bindings are built on — plus `writeParams` and `getUrlSnapshot`. That's enough to canonicalize a URL's params (parse → drop defaults → re-encode) server-side for stable dynamic-`og:image` cache keys, without a DOM. Both `use-prms` and `use-prms/vue` re-export this whole surface, so the same codecs are available from whichever entry you already import.

## Vue <a id="vue"></a>

`use-prms/vue` is the Vue 3 binding. It reuses the same codecs and the same `UrlBinding` engine as React, so a React app and a Vue app produce **byte-identical URLs** for identical state.

```vue
<script setup lang="ts">
import { useUrlState, useUrlStates, boolParam, intParam } from 'use-prms/vue'

const zoom = useUrlState('z', boolParam)       // writable Ref
const { values, setValues } = useUrlStates({   // reactive object + batched setter
  x: intParam(0),
  y: intParam(0),
})
</script>

<template>
  <input type="checkbox" v-model="zoom" />
  <input type="number" v-model.number="values.x" />
</template>
```

- `useUrlState` / `useMultiUrlState` return a writable `Ref` (v-model-able).
- `useUrlStates` / `useMultiUrlStates` return `{ values, setValues }`, where `values` is a `reactive` object (two-way per key) and `setValues` batches several keys into one history entry.
- Each composable holds its URL subscription for the component scope and tears it down via `onScopeDispose`.

`vue` is an optional peer dependency. Live: the [Vue demo](https://prms.rbw.sh/vue), byte-equal with the [React one](https://prms.rbw.sh/parity).

## Hash Params <a id="hash"></a>

Use hash fragment (`#key=value`) instead of query string (`?key=value`):

```typescript
// Just change the import path
import { useUrlState, boolParam } from 'use-prms/hash'

const [zoom, setZoom] = useUrlState('z', boolParam)
// URL: https://example.com/#z (instead of ?z)
```

Same API, different URL location. Useful when query strings conflict with server routing or you want params to survive page reloads without server involvement.

## API Reference <a id="api"></a>

### `useUrlState<T>(key, param, options?)`

React hook for managing a single URL parameter.

- `key`: Query parameter key
- `param`: Param encoder/decoder
- `options`: `UseUrlStateOptions | boolean` (boolean is legacy shorthand for `push`)
  - `push?`: Use pushState (true) or replaceState (false, default)
  - `debounce?`: Debounce URL writes in ms (state updates immediately)
  - `onDiagnostic?`: Callback fired with a `ParamDiagnostic` whenever the URL value changes shape (state + raw)
  - `describe?`: Human copy for [reflection](#reflection)
  - `owner?`: The library this param belongs to, for [reflection and conflict reporting](#reflection); unset for the app's own
- Returns: `[value: T, setValue: (value: T) => void, diagnostic: ParamDiagnostic]`

### `useUrlStates<P>(params, options?)`

React hook for managing multiple URL parameters together.

- `params`: Object mapping keys to Param types
- `options`: `UseUrlStatesOptions | boolean`
  - All `useUrlState` options except `onDiagnostic`
  - `onDiagnostics?`: Callback fired with a `UrlDiagnostics` whenever the URL changes shape
  - `cleanOnMount?`: `CleanUrlPolicy` — runs `cleanUrl(params, policy)` once on mount
- Returns: `{ values, setValues, diagnostics: UrlDiagnostics }`

### `useMultiUrlState<T>(key, param, options?)`

React hook for managing a multi-value URL parameter (repeated keys).

- `key`: Query parameter key
- `param`: MultiParam encoder/decoder
- `options`: Same as `useUrlState`
- Returns: `[value: T, setValue: (value: T) => void]`

### `useMultiUrlStates<P>(params, options?)`

React hook for managing multiple multi-value URL parameters together.

- `params`: Object mapping keys to MultiParam types
- `options`: Same as `useUrlState`
- Returns: `{ values, setValues }`

### `useUrlAlias<T>(input)`

React hook for one logical value sourced from N URL keys, with a
designated canonical key for writes. See [Multi-key State](#alias).

- `input.keys`: ordered tuple — index 0 canonical, rest aliases
- `input.params`: per-key `Param<T | undefined>`
- `input.merge`: combines decoded values into the resolved state
- `input.onConflict?`: `'warn'` (default) | `'throw'` | `(err: Error) => void`
- `input.canonicalizeOnMount?`: default `true`
- Returns: `[value: T | undefined, setValue: (v: T | undefined) => void]`

### `Param<T>`

Bidirectional encoder/decoder interface:

```typescript
type Param<T> = {
  encode: (value: T) => string | undefined
  decode: (encoded: string | undefined) => T
  /** Whether `decode` takes its value from `encoded` (vs falling back to the default); see Custom Params. */
  accepts?: (encoded: string) => boolean
  /** `encode`, without omitting the default. */
  encodeExplicit?: (value: T) => string | undefined
}
```

### `MultiParam<T>`

Multi-value encoder/decoder interface:

```typescript
type MultiParam<T> = {
  encode: (value: T) => string[]
  decode: (encoded: string[]) => T
}
```

### Built-in Param Types

| Param | Type | Description |
|-------|------|-------------|
| `boolParam` | `Param<boolean>` | `?key` = true, absent = false |
| `stringParam(init?)` | `Param<string \| undefined>` | Optional string |
| `defStringParam(init)` | `Param<string>` | Required string with default |
| `intParam(init)` | `Param<number>` | Integer with default |
| `floatParam(init)` | `Param<number>` | Float with default |
| `optIntParam` | `Param<number \| null>` | Optional integer |
| `optFloatParam(opts?)` | `Param<number \| null>` | Optional float (all `floatParam` encodings) |
| `enumParam(init, values)` | `Param<T>` | Validated enum |
| `stringsParam(init?, delim?)` | `Param<string[]>` | Delimiter-separated strings |
| `numberArrayParam(init?)` | `Param<number[]>` | Comma-separated numbers |
| `codeParam(init, codeMap)` | `Param<T>` | Enum with short URL codes |
| `codesParam(allValues, codeMap, opts?)` | `Param<T[]>` | Multi-value with short codes; `opts`: separator, `default`, `groups` |
| `permutationParam(canonical, opts?)` | `Param<T[] \| null>` (`Param<T[]>` with `default`) | A list's order, as its permutation index in base 64, or its leading items' `codes` |
| `paginationParam(defaultSize, validSizes?)` | `Param<Pagination>` | Offset + page size |
| `numberTupleParam<T>(opts)` | `Param<T>` | Heterogeneous number tuple (typed dotted paths, decimals/sigfigs/int per field, signDelim) |
| `llzParam(opts)` | `Param<LLZ>` | Lat/lng/zoom (+ optional pitch/bearing) |
| `bboxParam(opts)` | `Param<BBox>` | Bounding box (`sw`/`ne` corners) |
| `viewStateParam(opts)` | `Param<ViewState \| null>` | deck.gl camera state; nullable default for "no override" |
| `tagFilterParam<T>(opts?)` | `Param<Map<T, TagState>>` | Tri-state tag filter (`'in'`/`'out'`/`'off'`) with per-tag defaults; encodes overrides only |
| `flagPackParam<S>(spec)` | `Param<{[K in keyof S]: boolean}>` | N boolean flags packed into one key (only off-from-default letters listed, in spec-declared order) |
| `datesParam` | `(options?) => Param<string[]>` | Set of ISO `YYYY-MM-DD` dates; runs contract to `start-end`, tokens inherit shared leading digits (a week → 9 chars); optional `latest`/`genesis` anchors for half-open ranges |

### Built-in MultiParam Types

| Param | Type | Description |
|-------|------|-------------|
| `multiStringParam(init?)` | `MultiParam<string[]>` | Repeated string params |
| `multiIntParam(init?)` | `MultiParam<number[]>` | Repeated integer params |
| `multiFloatParam(init?)` | `MultiParam<number[]>` | Repeated float params |

### Binary Encoding

| Export | Description |
|--------|-------------|
| `BitBuffer` | Bit-level buffer for packing/unpacking arbitrary bit widths |
| `floatParam(opts)` | Float with configurable encoding (string or base64) and precision |
| `optFloatParam(opts?)` | Optional float (`null` when absent); same encoding options as `floatParam` |
| `pointParam(opts?)` | 2D point (`{ x, y }`) with string or packed binary encoding |
| `binaryParam(opts)` | Create param from `toBytes`/`fromBytes` converters |
| `base64Param(toBytes, fromBytes)` | Shorthand for `binaryParam` |
| `base64Encode(bytes, opts?)` | Encode `Uint8Array` to base64 string |
| `base64Decode(str, opts?)` | Decode base64 string to `Uint8Array` |
| `ALPHABETS` | Preset alphabets: `rfc4648` (default), `sortable` (ASCII-ordered) |

### Core Utilities

- `serializeParams(params)`: Convert params object to URL query string *(deprecated, use `serializeMultiParams`)*
- `parseParams(source)`: Parse URL string or URLSearchParams to object *(deprecated, use `parseMultiParams`)*
- `serializeMultiParams(params)`: Convert multi-value params to URL query string
- `parseMultiParams(source)`: Parse URL to multi-value params object
- `getCurrentParams()`: Get current URL params (browser only)
- `updateUrl(params, push?)`: Update URL without reloading (browser only)
- `clearParams(strategy?)`: Clear all URL params (`'query'` or `'hash'`)
- `notifyLocationChange()`: Manually notify hooks of a URL change (for edge cases like direct `location` assignment)

### Diagnostics

| Export | Description |
|--------|-------------|
| `classifyParam(param, raw)` | Classify a single raw URL value: `'absent' \| 'canonical' \| 'stale' \| 'malformed'` |
| `inspectUrl(params, opts?, strategy?)` | Pure: returns `UrlDiagnostics` for the current URL. `opts.deprecated?: DeprecatedSpec` to detect old keys. |
| `cleanUrl(params, policy?, strategy?)` | Mutates URL per `CleanUrlPolicy` (defaults are all `'keep'`); returns observed diagnostics |
| `ParamDiagnostic` | Per-key state tagged union |
| `UrlDiagnostics` | `{ unrecognized, deprecated: string[], malformed: KeyedDiagnostic[], stale: KeyedDiagnostic[] }` |
| `CleanUrlPolicy<P>` | `{ unrecognized?, malformed?, stale?, deprecated?: DeprecatedSpec<P>, onDeprecated?: ((info) => void) \| null }` |
| `DeprecatedSpec<P>` | `readonly string[] \| Record<string, null \| ((raw: string) => Partial<ParamValues<P>>)>` |
| `DeprecatedInfo` | `{ key: string, raw: string, migrated?: Partial<ParamValues<Params>> }` |
| `ParamValues<P>` | `{ [K in keyof P]: P[K] extends Param<infer T> ? T : never }` — exported helper |

### Tag Filter helpers

| Export | Description |
|--------|-------------|
| `TagState` | `'in' \| 'out' \| 'off'` |
| `TagFilters<T>` | `Map<T, TagState>` — overrides only |
| `TagDefaults<T>` | `Partial<Record<T, TagState>>` |
| `effectiveTagState(filters, tag, defaults?)` | Override if present, else per-tag default (else `'off'`) |
| `runPassesTagFilters(itemTags, filters, defaults?)` | `boolean` — AND across all `in`/`out` constraints |
| `cycleTagFilter(filters, tag, defaults?, cycle?)` | Returns a new Map; entry is removed if new state matches default |
| `DEFAULT_TAG_CYCLE` | `readonly ['in', 'out', 'off']` |

## Examples <a id="examples"></a>

Projects using `use-prms`:

- **[awair.runsascoded.com]** – Air quality dashboard ([GitHub][awair-gh], [usage][awair-search])

  Example: [`?d=+br&y=thZ&t=-3d`][awair-example]
  - `d=+br`: devices (leading space = "include default")
  - `y=thZ`: Y-axes config
  - `t=-3d`: time range

- **[ctbk.dev]** – Citi Bike trip data explorer ([GitHub][ctbk-gh], [usage][ctbk-search])

- **[kbd.rbw.sh]** – Keyboard shortcut manager demo site ([GitHub][use-kbd-gh], [usage][use-kbd-search])

[awair.runsascoded.com]: https://awair.runsascoded.com
[awair-gh]: https://github.com/runsascoded/awair
[awair-search]: https://github.com/search?q=repo%3Arunsascoded%2Fawair+use-prms&type=code
[awair-example]: https://awair.runsascoded.com/?d=+br&y=thZ&t=-3d

[ctbk.dev]: https://ctbk.dev
[ctbk-gh]: https://github.com/hudcostreets/ctbk.dev
[ctbk-search]: https://github.com/search?q=repo%3Ahudcostreets%2Fctbk.dev+use-prms&type=code

[kbd.rbw.sh]: https://kbd.rbw.sh
[use-kbd-gh]: https://github.com/runsascoded/use-kbd
[use-kbd-search]: https://github.com/search?q=repo%3Arunsascoded%2Fuse-kbd+use-prms&type=code

## Reverse Inspo <a id="reverse-inspo"></a>

It's nice when URLs are concise but also reasonably human-readable. Some examples I've seen in the wild that exhibit room for improvement:

### UUID Soup (OpenAI Careers)
```
https://openai.com/careers/search/
  ?l=e8062547-b090-4206-8f1e-7329e0014e98%2C07ed9191-5bc6-421b-9883-f1ac2e276ad7
  &c=e1e973fe-6f0a-475f-9361-a9b6c095d869%2Cf002fe09-4cec-46b0-8add-8bf9ff438a62
    %2Cab2b9da4-24a4-47df-8bed-1ed5a39c7036%2C687d87ec-1505-40e7-a2b5-cc7f31c0ea48
    %2Cd36236ec-fb74-49bd-bd3f-9d8365e2e2cb%2C27c9a852-c401-450e-9480-d3b507b8f64a
    %2C6dd4a467-446d-4093-8d57-d4633a571123%2C7cba3ac0-2b6e-4d52-ad38-e39a5f61c73f
    %2C0f06f916-a404-414f-813f-6ac7ff781c61%2Cfb2b77c5-5f20-4a93-a1c4-c3d640d88e04
```
12 UUIDs for location and category filters. Each UUID is 36 characters. With short codes, this could be `?l=sf,ny&c=eng,res,des,acct,data,hr,infra,accel,acq,bus`.

### Encrypted Blobs (Supercast, Priceline)
```
https://feeds.supercast.com/episodes/8a1aa9e2dde4319825e6a8171b4d51fa1835ef4a
  6730170db60a92c8f0670bb08c3cef884f0e4288c970c980083820e89cd692f582c44cde
  544c7aae86fc721f69ed9f695a43e5e21f4d344b32e70bae48a8fe0ae8b472d99502041a
  bad3dc650a6973653c094eae0631f637d96bb42ab5d26b8ea6b1638b7ffa23f66e46282b
  52970b59b2c13f9e6214251ad793be244bb9dc7e5bd7cefe77b6ec71b06c85e3bc9c194a
  d4ca10b27cfd7b8b1c181b3d9aea144bb978d1d790f08d89049d5a29a477651f1b799eec
  827ed95209dc741207e2b331170cb01c625d51982913eb8757ef2b2037235624a7bbfab9
  8a641e98a507ee096d0678c8ab458fd87731a9a7a0bdc87a99fbbfe684be10f5d4259265
  68b041a308017ce2901b3c6bf4b3bc89a2b13f3c54047d2fc5f69e9a5053b5e5bb2e0f70
  a2a77d9a25c97b890faec970e29f1c6961b1e00ccd1d8ba9c4006ba8b657193fe5a5b8e4
  6aa6a86492c381c79afe09d347d25c550c195d080695e3b97c012be3ebf1e2e64bd9f6c2
  9977e4b34184858bcf99164010dc3746f49d90df559f7dfa6f029f50f35f7777c44d1247
  ecdfc7861969f172d63eb3acc620ac25919cdc5caf4397793b7d564ccc4b0519118027.mp3
  ?key=8kSKDMBUEi2TCGyzhdzZBVSN&v=0
```

```
https://www.priceline.com/relax/at/2003205/from/20240628/to/20240629/rooms/1
  ?meta-id=AyOy_-ov9Edvq6cYGWUbaO9KdvlksSZCnHtEiIUqbvfIqUNLp0ZV0WiDB-MXSyZhxM
    mSw6xJm0HTePNNo_NwvV_Mzo1DeUvJhE53dMnjIqnwb7rfeGGSHOuOML_0zcWCYppfcv6Cf8T
    Na_TIadYlC8PJkvC_qY7bm0lXIqygsn03MyXPyXyUCXNRcKiIm2QS5bWoOeiO48zWgHRtLUDm
    cNx8o6rdlIukl18vqu8RQYajSd3Yt9bbWwDTBjeEduJ2sfoh4Mi3XtGzbqy8YpUrRgIUCGCYf
    DHBdaS47dUkqKfqtQvY7yCPh9Y4YNUZtt9w-TRqndd6AdvbOMprSAbawg8IU5wIj-yEbZr82e
    CcQg2dylETYccSaRK07WHSEJx7
  &pclnId=0571D9ABC99167E702D55CD454625E1BD51BC6742D4EB3A6869799404CB9B21E0E31
    CA463BDC3DE5A56EDB9C6B55C3F06EB5CBBC77502608C5279D0943A5F2545B3F0E4366F3FB
    CCDE32424FB9D2CC10B7E2B68DD59C89151023C9B800744FDDF1C7D85AEB2CF27E
  &gid=5369&cityId=3000035889&cur=USD&backlink-id=gotjhpxt5bp
```
900 hex characters, 400-char tracking IDs, session blobs.

### Tracking Parameter Avalanche (Apple TV)
```
https://tv.apple.com/us/show/severance/umc.cmc.1srk2goyh2q2zdxcx605w8vtx
  ?ign-itscg=MC_20000&ign-itsct=atvp_brand_omd
  &mttn3pid=Google%20AdWords&mttnagencyid=a5e&mttncc=US
  &mttnsiteid=143238&mttnsubad=OUS2019927_1-592764821446-m
  &mttnsubkw=133111427260__zxnj5jSX_&mttnsubplmnt=
```
Seven `mttn*` tracking parameters that are excessively verbose (and come from a single ad click).

### Base64-Encoded Redirect URLs (Wired)
```
https://link.wired.com/external/39532383.1121/aHR0cHM6Ly9jb25kZW5hc3Quem9vbS
  51cy93ZWJpbmFyL3JlZ2lzdGVyL1dOX29kcldRdE5uUkdhSUN3MHZob0N3ckE_dXRtX3Nvd
  XJjZT1ubCZ1dG1fYnJhbmQ9d2lyZWQmdXRtX21haWxpbmc9V0lSX1BheXdhbGxTdWJzXzA0
  MjMyNV9TcGVjaWFsX0FJVW5sb2NrZWRfTkxTVUJTSW52aXRlJnV0bV9jYW1wYWlnbj1hdWQ
  tZGV2JnV0bV9tZWRpdW09ZW1haWwmdXRtX2NvbnRlbnQ9V0lSX1BheXdhbGxTdWJzXzA0Mj
  MyNV9TcGVjaWFsX0FJVW5sb2NrZWRfTkxTVUJTSW52aXRlJmJ4aWQ9NWNjOWUwZjdmYzk0M
  mQxM2ViMWY0YjhjJmNuZGlkPTUwNTQyMzY4Jmhhc2hhPTQwODY5ZjRmY2ExOWRkZjU2NTUz
  M2Q2NzMxYmVkMTExJmhhc2hiPWFjNzQxNjk4NjkyMTE1YWExOGRkNzg5N2JjMTIxNmIwNWM
  0YmI2ODgmaGFzaGM9ZTA5YTA4NzM0MTM3NDA4ODE3NzZlNjExNzQ3NzQ3NDM5ZDYzMGM2YT
  k0NGVmYTIwOGFhMzhhYTMwZjljYTE0NyZlc3JjPU9JRENfU0VMRUNUX0FDQ09VTlRfUEFHR
  Q/5cc9e0f7fc942d13eb1f4b8cB8513f7ce
```
A URL containing another (base64-encoded) URL containing UTM params, hashes, and tracking IDs.

### Kitchen Sink (Grubhub)
```
https://www.grubhub.com/restaurant/bobs-noodle-house-123-main-st-newark/4857291
  /grouporder/Xk7rPwchQfDsT3J9yCtghR
  ?pageNum=1&pageSize=20
  &facet=scheduled%3Afalse&facet=orderType%3AALL
  &includePartnerOrders=true&sorts=default&blockModal=true
  &utm_source=grubhub_web&utm_medium=content_owned
  &utm_campaign=product_sharedcart_join&utm_content=share-link
```
Session IDs, pagination defaults that could be omitted, boolean flags, four UTM parameters, and all more verbose than necessary, resulting in an unwieldy URL.

### The `use-prms` way

This may not be best in all cases, but `use-prms` encourages encoding the same information more compactly:

| Verbose                                | Compact                          | Meaning                              |
|----------------------------------------|----------------------------------|--------------------------------------|
| `?show_grid=true`                      | `?g`                             | Boolean flag                         |
| `?page_number=5&page_size=50`          | `?p=5x50`                        | Compact, combined state              |
| `?page_number=5&page_size=20`          | `?p=5`                           | Default values omitted               |
| `?category=e1e973fe-6f0a-...`          | `?c=eng`                         | Short, human-readable codes for enums |
| `?latitude=40.7128&longitude=-74.0060` | `?ll=40.7128-74.0060`            | Compact, combined state              |

URLs are part of your UI. Treat them with the same care as your design.

## License <a id="license"></a>

MIT
