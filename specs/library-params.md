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
