# Reflection: report an absent param's default as a URL code and label

## Context

use-kbd's URL params view (`UrlParams.tsx`, the "URL parameters" omnibar action; demo at kbd.rbw.sh/url-params) lists every reflected param. For a param the URL doesn't carry (`state: 'absent'`), it can only show the decoded default: `default: peak_1hr`, or raw JSON for tuple params like `ll`. A row for a param that *is* in the URL shows the code and its `values` label (`valueLabel`). Absent rows should match: `default: 1h · Peak hour`.

Reflection can't provide that today. `defaultEncoded` is `param.encode(param.decode(undefined))`, and codecs omit the default from the URL by returning `undefined` from `encode`. So for most params, including `codeParam`, `intParam`, and the `numberTupleParam` family, there is no code and so no `values` label to look up.

## Ask

1. Give codecs a way to write a value even when it's the default, e.g. an optional `Param.encodeExplicit?: (value: T) => string`. For `codeParam(init, codeMap)`, that is `valueToCode.get(value) ?? value`. For `intParam(0)`, it is `'0'`. For `numberTupleParam`, it is the full tuple string. The name is up to you.
   - It must round-trip: `decode(encodeExplicit(v))` equals `v`, and `accepts(encodeExplicit(v))` is true (that is, writing the default out explicitly classifies as `stale`, not `malformed`).
2. Add two fields to `ParamReflection` (or `ParamRegistration`):
   - `defaultRaw?: string`: `defaultEncoded` when that is defined, else `param.encodeExplicit?.(param.decode(undefined))`.
   - `defaultLabel?: string`: `values[defaultRaw]`, when the param has `values`.
   - Multi params: `defaultRaw` joined like `raw`, and `defaultLabels` parallel to `valueLabels`, if that's cheap. Otherwise leave them out.
3. Implement `encodeExplicit` for the built-in codecs where it makes sense, at least `codeParam`, `codesParam`, `intParam`, `floatParam`, `boolParam`, `stringParam` and `numberTupleParam` (and so `llz`). Codecs without it just leave `defaultRaw` undefined. The field is optional, so this is not a breaking change.

## Tests

- Round-trip: `decode(encodeExplicit(default))` equals the default, and `accepts` is true, for each codec that implements it.
- Reflection of an absent `codeParam` with `values` gives exactly `{ state: 'absent', defaultRaw: '1h', defaultLabel: 'Peak hour', … }`, asserted as one equality on the reflected entry.

## Downstream

Once this is on a dist SHA, use-kbd shows absent rows as `default: <defaultRaw> · <defaultLabel>`, falling back to the decoded value as it does now. Tell the use-kbd session the SHA.

## Implementation

- **`Param.encodeExplicit?: (value: T) => Encoded`:** `encode` without omitting the default. It returns `string | undefined`, not `string`: `undefined` for a value whose only URL form is absence (`stringParam()`'s `undefined`, `boolParam`'s `false`).
- **Implemented for:**
  - `stringParam`, `defStringParam`, `intParam`, `enumParam`
  - `stringsParam`, `numberArrayParam`
  - `paginationParam` (`'0'`)
  - `codeParam`, `codesParam` (path's default → `we`)
  - the four `floatParam` encodings
  - `flagPackParam` (`''`)
  - `numberTupleParam`, so `llzParam` and `bboxParam`, which return it directly. `numberTupleParam` also gained `accepts`: some field parses.
- **Not implemented:**
  - `pointParam` and `viewStateParam`: they wrap a tuple with their own null handling.
  - binary, dates, tag filter.
  - `boolParam` and the opt params: their default is absence.
- **Every implementation round-trips:** `decode(encodeExplicit(default))` equals the default, `accepts` it, and so `classifyParam` reports it stale with no `canonical`.
- **Reflection:**
  - `defaultRaw` (single-value params) is `defaultEncoded ?? param.encodeExplicit?.(param.decode(undefined))`.
  - `defaultLabel` is `values[defaultRaw]`, own properties only, as for `valueLabel`.
  - Multi params get neither: their defaults are empty lists, with no URL form.
- **Tests:**
  - `src/diagnostics.test.tsx` "encodeExplicit": per codec, the exact explicit form; it decodes to the default, is accepted, and classifies stale.
  - `src/reflect.test.ts`: the absent `codeParam` row, as one equality (`defaultRaw: '1h'`, `defaultLabel: 'Peak hour'`); a param that writes its default; one with no explicit form.
  - 20 tests fail without the implementation.
