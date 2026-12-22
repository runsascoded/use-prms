/**
 * Reflection, the pure read side of the {@link registry}: what each
 * registered param means and how the current URL maps onto it. The React
 * hook over it is `useParamReflection` (`reflection.ts`).
 *
 * Loading this module also publishes {@link ReflectionHandle} at
 * `globalThis[Symbol.for('use-prms.reflection')]`, so a toolkit (e.g. use-kbd)
 * can surface an app's params without importing use-prms.
 */

import { getDefaultStrategy, queryStrategy, hashStrategy } from './strategies.js'
import { classifyParam } from './diagnostics.js'
import type { Param } from './types.js'
import {
  catalogueRegistrations,
  liveRegistrations,
  onRegistryChange,
  ownersOf,
  strategyName,
  type ParamOwner,
  type ParamRegistration,
  type StrategyName,
} from './registry.js'

/** A URL key more than one owner registers: they all read and write its one value. */
export interface ParamConflict {
  key: string
  /** Every owner registering `key`; `null` is the app (a registration with no `owner`). */
  owners: ParamOwner[]
}

/** A registered param plus its live classification against the current URL. */
export interface ParamReflection extends ParamRegistration {
  /** For an alias entry, which of `keys` the URL currently carries. */
  liveKey?: string
  /** Classification of the URL value (as `classifyParam` / `UrlDiagnostics`). */
  state: 'absent' | 'canonical' | 'stale' | 'malformed'
  /** What the URL has (joined, for multi-value). */
  raw?: string
  /** What it would normalize to, when `stale`/`malformed` (none: the key would be removed). */
  canonical?: string
  /** The decoded value. */
  value: unknown
  /**
   * Whether `value` is the param's default: absent, fallen back to (`malformed`), or written out explicitly
   * (`stale` with no `canonical`: a redundant default, which normalizing removes).
   */
  atDefault: boolean
  /** `values[raw]`: the label of the URL's value, when the param has one. */
  valueLabel?: string
  /** For a multi param with `values`: each URL value's label (`undefined` where it has none). */
  valueLabels?: (string | undefined)[]
  /**
   * The default's URL form, to show what an absent param means: `defaultEncoded`, else
   * `param.encodeExplicit(default)` (`'0'` for `intParam(0)`). Single-value params only.
   */
  defaultRaw?: string
  /** `values[defaultRaw]`: the default's label, when the param has one. */
  defaultLabel?: string
  /**
   * The param's URL keys that another owner also registers (live, or via `describeParams`).
   * Absent when there are none.
   */
  conflicts?: ParamConflict[]
}

const sameStrings = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i])

/** A URL key nothing registered, with its raw value. */
export interface UnknownParam {
  key: string
  raw: string
}

export interface ReflectOptions {
  /** Which strategy's params to reflect. Defaults to the active default. */
  strategy?: StrategyName
}

function resolveStrategy(opts: ReflectOptions): StrategyName {
  return opts.strategy ?? strategyName(getDefaultStrategy())
}

function parseFor(strategy: StrategyName): Record<string, string[]> {
  return (strategy === 'hash' ? hashStrategy : queryStrategy).parse()
}

/**
 * Every registered param for a strategy, each with its live classification.
 * A live hook and a `describeParams` catalogue entry for the same key merge
 * (the live entry wins; the catalogue fills in metadata it lacks).
 */
export function reflectParams(opts: ReflectOptions = {}): ParamReflection[] {
  const strategy = resolveStrategy(opts)
  const urlParams = parseFor(strategy)

  const merged = new Map<string, { live?: ParamRegistration; cat?: ParamRegistration }>()
  for (const e of liveRegistrations(strategy)) {
    (merged.get(e.key) ?? merged.set(e.key, {}).get(e.key)!).live = e
  }
  for (const e of catalogueRegistrations(strategy)) {
    (merged.get(e.key) ?? merged.set(e.key, {}).get(e.key)!).cat = e
  }

  const out: ParamReflection[] = []
  for (const [key, { live: L, cat: C }] of merged) {
    const base = (L ?? C)!
    const keys = base.keys
    const isAlias = keys.length > 1
    const liveKey = isAlias
      ? (keys.find(k => urlParams[k] !== undefined) ?? keys[0])
      : key
    const decodeParam = base.aliasParams?.[liveKey] ?? base.param

    let state: ParamReflection['state']
    let raw: string | undefined
    let canonical: string | undefined
    let value: unknown
    let atDefault: boolean
    const values = L?.values ?? C?.values
    let valueLabel: string | undefined
    let valueLabels: (string | undefined)[] | undefined
    let defaultRaw: string | undefined
    let defaultLabel: string | undefined

    if (base.multi) {
      const arr = urlParams[liveKey] ?? []
      raw = arr.length ? arr.join(',') : undefined
      const multi = decodeParam as unknown as { decode: (e: string[]) => unknown; encode: (v: unknown) => string[] }
      value = multi.decode(arr)
      state = arr.length ? 'canonical' : 'absent'
      atDefault = sameStrings(multi.encode(value), multi.encode(multi.decode([])))
      if (values && arr.length) valueLabels = arr.map(v => labelOf(values, v))
    } else {
      const enc = urlParams[liveKey]?.[0]
      const c = classifyParam(decodeParam, enc)
      state = c.state
      value = decodeParam.decode(enc)
      atDefault = decodeParam.encode(value) === decodeParam.encode(decodeParam.decode(undefined))
      if (c.state !== 'absent') raw = c.raw
      if (values && enc !== undefined) valueLabel = labelOf(values, enc)
      if (c.state === 'stale' || c.state === 'malformed') canonical = c.canonical
      const param = base.param as Param<unknown>
      defaultRaw = base.defaultEncoded ?? param.encodeExplicit?.(param.decode(undefined))
      if (values && defaultRaw !== undefined) defaultLabel = labelOf(values, defaultRaw)
    }
    // A live hook's owner, even none (the app's), over the catalogue's.
    const owner = L ? L.owner : C?.owner
    const conflicts = keys
      .map(k => ({ key: k, owners: ownersOf(strategy, k) }))
      .filter(c => c.owners.length > 1)

    out.push({
      key,
      keys,
      strategy,
      param: base.param,
      aliasParams: base.aliasParams,
      multi: base.multi,
      label: L?.label ?? C?.label,
      description: L?.description ?? C?.description,
      examples: L?.examples ?? C?.examples,
      values,
      defaultEncoded: base.defaultEncoded,
      refs: L?.refs ?? 0,
      ...(owner !== undefined && { owner }),
      ...(isAlias && { liveKey }),
      state,
      ...(raw !== undefined && { raw }),
      ...(canonical !== undefined && { canonical }),
      value,
      atDefault,
      ...(valueLabel !== undefined && { valueLabel }),
      ...(valueLabels !== undefined && { valueLabels }),
      ...(defaultRaw !== undefined && { defaultRaw }),
      ...(defaultLabel !== undefined && { defaultLabel }),
      ...(conflicts.length > 0 && { conflicts }),
    })
  }
  return out
}

/** The URL's keys nothing registered (query or catalogue), with raw values. */
export function reflectUnknown(opts: ReflectOptions = {}): UnknownParam[] {
  const strategy = resolveStrategy(opts)
  const urlParams = parseFor(strategy)
  const known = new Set<string>()
  for (const e of liveRegistrations(strategy)) for (const k of e.keys) known.add(k)
  for (const e of catalogueRegistrations(strategy)) for (const k of e.keys) known.add(k)
  return Object.keys(urlParams)
    .filter(k => !known.has(k))
    .map(k => ({ key: k, raw: (urlParams[k] ?? []).join(',') }))
}

/** Subscribe to registry mutations and URL navigations. */
export function onReflectionChange(cb: () => void): () => void {
  const unRegistry = onRegistryChange(cb)
  const unQuery = queryStrategy.subscribe(cb)
  const unHash = hashStrategy.subscribe(cb)
  return () => { unRegistry(); unQuery(); unHash() }
}

/** Own properties only: a code like `constructor` isn't a label. */
function labelOf(values: Record<string, string>, v: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(values, v) ? values[v] : undefined
}

/**
 * What `globalThis[Symbol.for('use-prms.reflection')]` holds. The first copy
 * of use-prms to load publishes it and later copies leave it be; all copies
 * share one registry, so any copy's handle sees every param.
 *
 * A reader should pass `strategy` (`'query'` and/or `'hash'`): the default is
 * the publishing copy's default strategy, which may not be the app's.
 */
export interface ReflectionHandle {
  version: 1
  reflectParams: typeof reflectParams
  reflectUnknown: typeof reflectUnknown
  onReflectionChange: typeof onReflectionChange
}

/** The `globalThis` key of the {@link ReflectionHandle}. */
export const REFLECTION_HANDLE_KEY: symbol = Symbol.for('use-prms.reflection')

const g = globalThis as Record<symbol, unknown>
if (g[REFLECTION_HANDLE_KEY] === undefined) {
  const handle: ReflectionHandle = { version: 1, reflectParams, reflectUnknown, onReflectionChange }
  g[REFLECTION_HANDLE_KEY] = handle
}
