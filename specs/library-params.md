# Libraries' params inside apps: owners, conflicts, renames; a unique-slug list param

From the file-tree session (`~/c/js/file-tree`), 2026-12-22. Two separate asks; the first matters more.

## 1. Libraries bringing their own params

### Problem

A library whose components keep state in the URL (file-tree: `view`, `open`, `q`, `page`, `sort`, `hide`, `table`, `fold`, `depth`, `jq`, `cw`) mounts those keys inside an app that has its own. Today use-prms can't tell them apart:

- **Silent sharing.** `registerParam` ref-counts by `(strategy, key)`: a second registration of a key, from anywhere, shares the entry, and the first one's `param` and metadata win. If an app's `?p=` (path mode) and a library's `?p=` (page) mount together, both decode the same value and nothing warns.
- **No owner.** Reflection can't say which library a key belongs to, so use-kbd's "URL parameters" view can't group or attribute them.
- **Renames are per library.** An app that wants a library's keys short (`?v=l` for `?view=list`), or out of the way of its own, needs that library to offer renaming. file-tree now does, in its `url-state` adapter (`makeUrlPersistedState`, commit `25a7ed0`): `keys`, `codes`, functional `codecs`, `aliases` (the old name still reads, via `useUrlAlias`), a collision check among its own keys, and `urlKey()` / `params()` for apps that build links to its state. Every library would have to rebuild that.

### Proposal

1. **`owner` on registration.** `useUrlState(key, param, { owner: 'file-tree' })`, and the same on `useUrlAlias`, `useUrlStates`, `describeParams`. Reflection reports it; a host can group by it.
2. **Cross-owner conflicts.** The same `(strategy, key)` registered by two different owners is a conflict: a `conflict` field on its `ParamReflection` (both owners), and one `console.warn` per key in development. One owner registering a key from several components with different params is allowed: file-tree's `view` is a folder layout on one route and table/text on another.
3. **App-level renames.** The app configures a library's keys once, e.g. `configureParams({ 'file-tree': { keys: { view: 'v' }, codes: { view: { list: 'l' } } } })` or a provider, and hooks registered with that `owner` read and write through it. Old names read as aliases and are rewritten, as `useUrlAlias` does now. The library needs no adapter, and the app gets a `urlKey(owner, key)` for building links.

file-tree's adapter would then pass `owner: 'file-tree'` and could drop its own rename code. Its options (`keys`, `codes`, `codecs`, `aliases`, `urlKey`, `params`) are one data point for the shape; see `src/url-state/index.ts` there.

Open: whether renames belong here at all, or each library keeps an adapter and use-prms only does (1) and (2).

## 2. A list param of unique slugs

### Problem

file-tree's `?open=` lists file names: `?o=events.parquet,path-2013.parquet`. Names get long, and a few make a long URL. The ask is an opt-in mode writing the shortest text that picks out each name among its siblings.

### Proposal

`slugsParam(candidates, { mode })`, a `Param<string[]>`:

- **Candidates at construction.** The caller passes the current names. A page showing a listing has already fetched it, so the param is rebuilt (memoized) when the listing changes; use-prms fetches nothing, and codecs stay synchronous. When the listing changes, the hook re-decodes the URL with the new param.
- **Encode:** for each name, the shortest slug that decodes to it alone, ties broken deterministically. `mode: 'prefix'` (readable) or `'substring'` (shorter). For `catalog.sqlite`, `events.parquet`, `events.pqt`, `path-2013.parquet`:
  - prefix: `c`, `events.pa`, `events.pq`, `p`
  - substring (earliest position wins a tie): `c`, `s.pa`, `pq`, `h`
- **Decode:** an exact name wins, so full-name links never break. Otherwise the slug's unique match. No match, or several, is reported, not guessed: a diagnostic (`ambiguous`, with the matches) the app can turn into a "which one?" prompt. An option can take all matches instead.
- **Before candidates exist** (listing still loading), slugs decode unresolved and resolve on the rebuild.
- **Canonical form:** once a slug no longer resolves uniquely (a sibling was added), the canonical encoding is the current shortest slug, so the existing stale/canonical machinery can rewrite it.

Async codecs don't seem needed for this: the data a decode needs is already on the page. (use-kbd's async endpoints differ: there the async call *is* the data source.)

On file-tree's side, `open` goes through a generic string seam (`usePersistedState`), and its main entry doesn't import use-prms. So it would either get the pure helpers (`shortestSlugs(names, candidates)`, `resolveSlugs(slugs, candidates)`) from `use-prms/core` in its `url-state` adapter, or implement them itself. That's for file-tree to decide; the helpers and the param are generic.

## Status

### Done: 1.1 owners and 1.2 conflicts

- `owner?: string` on `useUrlState` / `useUrlStates` / `useMultiUrlState(s)` (`UseUrlStateOptions`), on `useUrlAlias`'s input, and `describeParams(entries, { owner })`. Vue's composables don't register params, so they don't take it. `use-prms/sections` registers its key without an owner: the app picks that key.
- The registry counts mounts per owner (`ParamOwner = string | null`, `null` for the app). `ParamReflection.owner` is a live hook's owner (even none), else the catalogue's.
- `ParamReflection.conflicts?: { key, owners }[]` rather than one `conflict`, because an alias row claims several keys. A key's owners come from every live and catalogue entry claiming it, including alias keys. So the alias case in the review notes below is reported as a conflict.
- The registry warns once per key per page, in every build rather than only in development: use-prms never checks `NODE_ENV`, and `useUrlAlias` already warns unconditionally. The warning reads `[use-prms] ?q= is registered by the app and file-tree, which share its one value; give one of them another key`.
- `describeParams` of a key that is already described now keeps a reference count like live hooks: the first description is kept, and the entry stays until every caller disposes. Before, the later call replaced the earlier one, and the earlier call's disposer deleted the later call's entry. Reflection still reports catalogue-only rows with `refs: 0`.
- The registry and reflection handle stay at `version: 1`, because the new fields are additions. An entry created by an older copy of use-prms has no per-owner counts; its `refs` count as its own `owner`'s.
- Demo: the reflection panel shows each row's owner as a tag and each conflict below the key. A checkbox mounts a stand-in library (`owner: 'demo-lib'`) that has its own `?lv=` and a `?t=` that collides with the app's.

### Pending: 1.3 renames, 2 `slugsParam`

Not started; implement only if the user asks.

## Review notes

**Renames (1.3).** The suggested shape, if done: keys and encoded-value code maps per owner, set once at module scope and kept on `globalThis`, plus `urlKey(owner, key)`. Reading old key names would be opt-in. For: only use-prms sees every owner's keys, so only it can check a rename against them. Against: every hook needs owner-scoped key and param mapping, and only file-tree needs this today.

**file-tree's `makeUrlPersistedState` alias default (`25a7ed0`).** With `aliases: true`, renaming a key away from an app key takes that app key. Example: the app has `?q=app-search` and renames file-tree's `q` to `fq`. `useUrlAlias` reads `?q=` as file-tree's old name, writes `?fq=app-search` and deletes `?q=`, so the app's `q` becomes undefined. A scratch test in use-prms confirmed it. file-tree was told.

**`slugsParam` (2).**
- The registry captures a hook's param at mount and re-registers only when the keys or strategy change. A slugs param rebuilt once the listing loads would leave reflection classifying with the empty-candidates param, so the registry would need to follow param identity. The hook's own decode does follow it, because its decode cache is keyed by codec.
- A slug whose file is gone can silently resolve to a new match. If `p` meant `path-2013.parquet` and that file is replaced by `pipeline.yml`, `p` now means `pipeline.yml`. That's acceptable for expanded rows; document it.
- "Ambiguous" isn't a `ParamDiagnostic` state. Have `resolveSlugs` return `{ names, unresolved: [{ slug, matches }] }` instead.
- `stringsParam` splits on its delimiter with no escaping. Slugs must avoid the delimiter, and full names containing it need escaping.
- Test case: `events.pq` beside `events.pqt` has no unique prefix, so it encodes as the full name, and decode's exact-match rule handles it.
