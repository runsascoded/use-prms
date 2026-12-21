# Write `,` `:` `/` `@` unescaped in query values

From the file-tree session (`~/c/js/file-tree`), 2026-12-21. path hit it adopting file-tree's URL state (file-tree's `specs/done/path-feedback.md`, item 3).

## Problem

`serializeMultiParams` (`src/strategies.ts`) and `serializeParams` (`src/core.ts`) build the string with `URLSearchParams.toString()`. That uses the form-urlencoded set, so every `,` is written `%2C` (and `:` `%3A`, `/` `%2F`, `@` `%40`). List params read badly in shared links:

- file-tree: `?open=a.parquet%2Cb.csv`, `?hide=id%2Crecorded`
- path: `?ym=25-06%2C26-05` whenever the app writes it; only hand-typed links (`?ym=25-06,26-05`, as in its specs and e2e tests) have literal commas
- use-prms's own `src/dates.ts` doc cites `?c=2026-08-18%2C…%2C2026-08-24`

## Proposal

After `toString()`, unescape `%2C` `%3A` `%2F` `%40` in the result, in both serializers (`queryStrategy` and `hashStrategy` share `serializeMultiParams`).

- They're legal in a query or fragment (RFC 3986: `query = *( pchar / "/" / "?" )`, and `pchar` includes `:`, `@` and the sub-delims, `,` among them).
- Reading is unchanged: `URLSearchParams` and `URL` decode both forms alike.
- The `search` / `hash` setters the strategies write through (`base.search = …`) leave these characters as given.
- A plain string replace on the output is safe: an input `%` is written `%25`, so `%2C` in the output only ever comes from a `,`. A value `%2C` serializes to `%252C`, untouched.
- `&`, `=`, `+`, `#`, `%` and spaces stay escaped.

## Tests

Exact serialized strings, and round-trips through the parsers:

- `{ open: ['a.parquet,b.csv'] }` → `open=a.parquet,b.csv`
- `{ t: ['12:30'], p: ['a/b'], u: ['x@y'] }` → `t=12:30&p=a/b&u=x@y`
- `{ q: ['a&b=c d+e'] }` → `q=a%26b%3Dc+d%2Be` (unchanged)
- `{ x: ['%2C'] }` → `x=%252C`, parsing back to `%2C`

## Consumers

No change needed in file-tree or path; they get literal commas when they bump use-prms. Update the `dates.ts` doc's example to match.
