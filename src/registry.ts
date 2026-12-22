/**
 * A registry of the params a running app has mounted, so a host can
 * reflect on its own URL — what each key means, which keys it would
 * honour, why a stale link decodes differently — without the library
 * dictating any UI. See `reflect.ts` for the read side.
 *
 * The registry is deliberately framework-agnostic (a `Map` plus a
 * listener set): the React hooks call `registerParam` on mount and the
 * returned disposer on unmount, but nothing here imports React.
 *
 * Its state lives on `globalThis` (see {@link RegistryState}), so every copy
 * of this module in a page shares it: each entry point bundles its own copy
 * (`use-prms` and `use-prms/sections` are separate bundles), and an app can
 * end up with two versions of use-prms.
 */

import type { Encoded, Param } from './index.js'
import type { MultiParam } from './multiParams.js'
import type { LocationStrategy } from './strategies.js'
import { hashStrategy } from './strategies.js'

export type StrategyName = 'query' | 'hash'

/** Map a live `LocationStrategy` to its reflection name. */
export function strategyName(strategy: LocationStrategy): StrategyName {
  return strategy === hashStrategy ? 'hash' : 'query'
}

/** Human copy a caller attaches to a param via the `describe` hook option. */
export interface ParamDescribe {
  /** Short label, e.g. "Diff window". Falls back to the key when absent. */
  label?: string
  /** Longer copy. `string` in the pure layer; a host may pass a ReactNode. */
  description?: unknown
  /** Example encodings a host can show, e.g. `['260916-2001-1d']`. */
  examples?: string[]
  /**
   * Labels for encoded values, e.g. `{ f: 'NYC-wide CBD flows', h: 'Persons
   * entering by hour' }`, for params whose values are short codes. Reflection
   * reports the current value's as `valueLabel` (`valueLabels` for a multi param).
   */
  values?: Record<string, string>
}

/** What a mounted hook (or a `describeParams` catalogue entry) registers. */
export interface ParamRegistration extends ParamDescribe {
  /** Primary URL key (the canonical key, for an alias). */
  key: string
  /** Every URL key this entry claims — one, except aliases claim all. */
  keys: string[]
  strategy: StrategyName
  /** Encoder/decoder for canonical forms and classification. */
  param: Param<unknown>
  /** Per-key decoders for an alias entry (canonical + alias keys). */
  aliasParams?: Record<string, Param<unknown>>
  /** True for `useMultiUrlState` (repeated-key) params. */
  multi: boolean
  /** `param.encode(param.decode(undefined))` — the "currently default" form. */
  defaultEncoded: Encoded
  /** Mount count — the same key may be read by several components. */
  refs: number
  /**
   * The library this param belongs to (the hooks' `owner` option), e.g. `'file-tree'`;
   * absent for the app's own params. The first registration's, like the metadata.
   */
  owner?: string
}

/** Arguments to {@link registerParam}. */
export interface RegisterInput extends ParamDescribe {
  key: string
  keys?: string[]
  strategy: StrategyName
  param: Param<unknown>
  aliasParams?: Record<string, Param<unknown>>
  multi?: boolean
  /** The library registering this param; leave unset for the app's own. */
  owner?: string
}

/** The registry's state, at `globalThis[Symbol.for('use-prms.registry')]`. */
export interface RegistryState {
  version: 1
  live: Map<string, ParamRegistration>
  catalogue: Map<string, ParamRegistration>
  listeners: Set<() => void>
}

const REGISTRY_KEY = Symbol.for('use-prms.registry')

/** The first copy to load creates the shared state; later copies of the same `version` join it. */
function sharedState(): RegistryState {
  const g = globalThis as { [REGISTRY_KEY]?: RegistryState }
  const existing = g[REGISTRY_KEY]
  if (existing?.version === 1) return existing
  const state: RegistryState = { version: 1, live: new Map(), catalogue: new Map(), listeners: new Set() }
  // A different version's state is left alone: this copy keeps its own.
  if (!existing) g[REGISTRY_KEY] = state
  return state
}

const { live, catalogue, listeners } = sharedState()

const idOf = (strategy: StrategyName, key: string): string => `${strategy}::${key}`

/** Who registered a param: a library's `owner`, or `null` for the app (no `owner`). */
export type ParamOwner = string | null

/**
 * A registry entry with its mount count per owner. `ownerRefs` is created lazily: an entry an older
 * copy of use-prms created has none, and its `refs` count as its `owner`'s.
 */
type Entry = ParamRegistration & { ownerRefs?: Map<ParamOwner, number> }

function addOwnerRef(entry: Entry, owner: ParamOwner, delta: 1 | -1): void {
  // `refs` already includes this registration; the rest are the entry's own `owner`'s.
  const refs = entry.ownerRefs ??= new Map([[entry.owner ?? null, entry.refs - delta]])
  const n = (refs.get(owner) ?? 0) + delta
  if (n > 0) refs.set(owner, n)
  else refs.delete(owner)
}

function ownersOfEntry(entry: Entry): ParamOwner[] {
  return entry.ownerRefs ? [...entry.ownerRefs.keys()] : [entry.owner ?? null]
}

/**
 * Every owner registering URL key `key` (as a param's key or one of its alias keys), live hooks
 * first, then `describeParams` entries; more than one is a conflict (they read and write one value).
 */
export function ownersOf(strategy: StrategyName, key: string): ParamOwner[] {
  const owners = new Set<ParamOwner>()
  for (const map of [live, catalogue]) {
    for (const entry of map.values()) {
      if (entry.strategy !== strategy || !entry.keys.includes(key)) continue
      for (const o of ownersOfEntry(entry)) owners.add(o)
    }
  }
  return [...owners]
}

/** `?key=` / `#key=` for messages. */
const urlForm = (strategy: StrategyName, key: string) => `${strategy === 'hash' ? '#' : '?'}${key}=`
const ownerName = (o: ParamOwner) => o ?? 'the app'

/** Keys already warned about, so each conflict warns once per page. */
const warned = new Set<string>()

/** `console.warn` (once per key) when `keys` now have more than one owner. */
function warnConflicts(strategy: StrategyName, keys: readonly string[]): void {
  for (const key of keys) {
    const id = idOf(strategy, key)
    if (warned.has(id)) continue
    const owners = ownersOf(strategy, key)
    if (owners.length < 2) continue
    warned.add(id)
    console.warn(`[use-prms] ${urlForm(strategy, key)} is registered by ${owners.map(ownerName).join(' and ')}, which share its one value; give one of them another key`)
  }
}

function notify(): void {
  for (const cb of listeners) cb()
}

/** Subscribe to registry mutations (register / unregister / describeParams). */
export function onRegistryChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

function defaultEncodedOf(input: RegisterInput): Encoded {
  // Multi params encode/decode arrays; there's no single-string default, so
  // leave it undefined and let reflection report multi presence + value.
  if (input.multi) return undefined
  try {
    return input.param.encode(input.param.decode(undefined))
  } catch {
    return undefined
  }
}

/**
 * Register a mounted param. Returns a disposer to call on unmount.
 *
 * The same `(strategy, key)` registered by several components ref-counts:
 * the first registration's `param` and metadata are kept (a stable
 * identity for the key), and later registrations only bump `refs`. The
 * disposer is idempotent and drops the entry when `refs` hits zero.
 */
export function registerParam(input: RegisterInput): () => void {
  const id = idOf(input.strategy, input.key)
  const owner = input.owner ?? null
  const existing: Entry | undefined = live.get(id)
  if (existing) {
    existing.refs += 1
    addOwnerRef(existing, owner, 1)
  } else {
    const entry: Entry = {
      key: input.key,
      keys: input.keys ?? [input.key],
      strategy: input.strategy,
      param: input.param,
      aliasParams: input.aliasParams,
      multi: input.multi ?? false,
      label: input.label,
      description: input.description,
      examples: input.examples,
      values: input.values,
      defaultEncoded: defaultEncodedOf(input),
      refs: 1,
      ...(input.owner !== undefined && { owner: input.owner }),
      ownerRefs: new Map([[owner, 1]]),
    }
    live.set(id, entry)
  }
  warnConflicts(input.strategy, input.keys ?? [input.key])
  notify()

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    const entry: Entry | undefined = live.get(id)
    if (!entry) return
    entry.refs -= 1
    addOwnerRef(entry, owner, -1)
    if (entry.refs <= 0) live.delete(id)
    notify()
  }
}

/**
 * Register descriptive metadata for keys with no mounted hook — a
 * whole-app catalogue. Entries reflect with `refs: 0` and are merged
 * under any live registration of the same key (the live entry wins;
 * catalogue fills in metadata the hook didn't supply). Pass a `param`
 * for a dormant entry to still classify against the URL (a `MultiParam`
 * with `multi: true`). A library passes its `owner` to declare every key it
 * may use, so a conflict with the app shows before both are mounted.
 *
 * The same key described twice (e.g. by two owners) ref-counts like
 * {@link registerParam}: the first call's metadata is kept.
 *
 * Returns a disposer that removes the entries it added.
 */
export function describeParams(
  // `any`: a `Param<number>` isn't a `Param<unknown>` (`encode` takes a `T`).
  entries: Record<string, ParamDescribe & { param?: Param<any> | MultiParam<any>; multi?: boolean }>,
  opts: { strategy?: StrategyName; owner?: string } = {},
): () => void {
  const strategy = opts.strategy ?? 'query'
  const owner = opts.owner ?? null
  const ids: string[] = []
  for (const [key, meta] of Object.entries(entries)) {
    const id = idOf(strategy, key)
    ids.push(id)
    const existing: Entry | undefined = catalogue.get(id)
    if (existing) {
      existing.refs += 1
      addOwnerRef(existing, owner, 1)
      continue
    }
    const param = (meta.param as Param<unknown> | undefined) ?? passthroughParam
    const entry: Entry = {
      key,
      keys: [key],
      strategy,
      param,
      multi: meta.multi ?? false,
      label: meta.label,
      description: meta.description,
      examples: meta.examples,
      values: meta.values,
      defaultEncoded: meta.param ? defaultEncodedOf({ key, strategy, param, multi: meta.multi }) : undefined,
      // Counts `describeParams` calls; reflection reports a catalogue-only key with `refs: 0`.
      refs: 1,
      ...(opts.owner !== undefined && { owner: opts.owner }),
      ownerRefs: new Map([[owner, 1]]),
    }
    catalogue.set(id, entry)
  }
  warnConflicts(strategy, Object.keys(entries))
  notify()
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    for (const id of ids) {
      const entry: Entry | undefined = catalogue.get(id)
      if (!entry) continue
      entry.refs -= 1
      addOwnerRef(entry, owner, -1)
      if (entry.refs <= 0) catalogue.delete(id)
    }
    notify()
  }
}

/** Identity param for catalogue entries declared without their own decoder. */
const passthroughParam: Param<unknown> = {
  encode: v => (v === undefined || v === null ? undefined : String(v)),
  decode: e => e,
}

/** Snapshot of all live registrations for a strategy (or all strategies). */
export function liveRegistrations(strategy?: StrategyName): ParamRegistration[] {
  const all = [...live.values()]
  return strategy ? all.filter(e => e.strategy === strategy) : all
}

/** Snapshot of all catalogue entries for a strategy (or all strategies). */
export function catalogueRegistrations(strategy?: StrategyName): ParamRegistration[] {
  const all = [...catalogue.values()]
  return strategy ? all.filter(e => e.strategy === strategy) : all
}

/** Test-only: drop every live and catalogue registration. */
export function __resetRegistry(): void {
  live.clear()
  catalogue.clear()
  warned.clear()
  notify()
}
