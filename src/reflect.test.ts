/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import {
  __resetRegistry,
  codeParam,
  describeParams,
  multiStringParam,
  stringParam,
  intParam,
  onReflectionChange,
  registerParam,
  useUrlAlias,
  useUrlStates,
  reflectParams,
  reflectUnknown,
  REFLECTION_HANDLE_KEY,
  useMultiUrlState,
  useUrlState,
  type Param,
  type ParamReflection,
  type ReflectionHandle,
} from './index.js'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  __resetRegistry()
})

const handle = (): ReflectionHandle =>
  (globalThis as Record<symbol, unknown>)[Symbol.for('use-prms.reflection')] as ReflectionHandle

const rowFor = (key: string): ParamReflection => reflectParams().find(p => p.key === key)!

const plots = codeParam('flows', { flows: 'f', hourly: 'h' })
const PLOT_LABELS = { f: 'NYC-wide CBD flows', h: 'Persons entering by hour' }

describe('the global reflection handle', () => {
  it('is published on import, at `Symbol.for("use-prms.reflection")`', () => {
    expect(REFLECTION_HANDLE_KEY).toBe(Symbol.for('use-prms.reflection'))
    const h = handle()
    expect([h.version, h.reflectParams, h.reflectUnknown, h.onReflectionChange])
      .toEqual([1, reflectParams, reflectUnknown, onReflectionChange])
  })

  it("a second copy of use-prms keeps the first copy's handle, and shares its registry", async () => {
    const first = handle()
    vi.resetModules()
    const copy = await import('./core.js')
    expect(copy.reflectParams).not.toBe(reflectParams)
    expect(handle()).toBe(first)

    // A param the second copy registers is reflected by the first, and vice versa.
    window.history.replaceState({}, '', '/?p=h&c=3')
    const dispose = copy.registerParam({ key: 'p', strategy: 'query', param: plots as Param<unknown>, label: 'Plot' })
    renderHook(() => useUrlState('c', copy.intParam(0), { describe: { label: 'Count' } }))
    const rows = (reflect: typeof reflectParams) => reflect().map(p => [p.key, p.label, p.value])
    expect(rows(reflectParams)).toEqual([['p', 'Plot', 'hourly'], ['c', 'Count', 3]])
    expect(rows(copy.reflectParams)).toEqual(rows(reflectParams))
    dispose()
    expect(reflectUnknown()).toEqual([{ key: 'p', raw: 'h' }])
  })
})

describe('value labels', () => {
  it('`valueLabel` follows the URL, and is absent for a value with no label', () => {
    renderHook(() => useUrlState('p', plots, { describe: { label: 'Plot', values: PLOT_LABELS } }))
    const state = () => {
      const { state, raw, value, valueLabel } = rowFor('p')
      return { state, raw, value, valueLabel }
    }
    expect(state()).toEqual({ state: 'absent', raw: undefined, value: 'flows', valueLabel: undefined })
    expect(rowFor('p').values).toEqual(PLOT_LABELS)

    window.history.replaceState({}, '', '/?p=h')
    expect(state()).toEqual({ state: 'canonical', raw: 'h', value: 'hourly', valueLabel: 'Persons entering by hour' })

    // An unknown code, and one that's an `Object.prototype` key, have no label.
    for (const raw of ['x', 'constructor']) {
      window.history.replaceState({}, '', `/?p=${raw}`)
      expect(state()).toEqual({ state: 'malformed', raw, value: 'flows', valueLabel: undefined })
    }
  })

  it('a multi param labels each of its values', () => {
    window.history.replaceState({}, '', '/?tag=a&tag=z&tag=b')
    renderHook(() => useMultiUrlState('tag', multiStringParam(), { describe: { values: { a: 'Alpha', b: 'Beta' } } }))
    const { raw, valueLabel, valueLabels } = rowFor('tag')
    expect({ raw, valueLabel, valueLabels }).toEqual({ raw: 'a,z,b', valueLabel: undefined, valueLabels: ['Alpha', undefined, 'Beta'] })
  })

  it('a `describeParams` catalogue entry labels values, and a live hook without `values` keeps them', () => {
    window.history.replaceState({}, '', '/?p=h')
    const dispose = describeParams({ p: { label: 'Plot', param: plots, values: PLOT_LABELS } })
    expect(rowFor('p').valueLabel).toBe('Persons entering by hour')
    const { unmount } = renderHook(() => useUrlState('p', plots))
    expect([rowFor('p').refs, rowFor('p').valueLabel]).toEqual([1, 'Persons entering by hour'])
    unmount()
    dispose()
  })
})

describe('defaults', () => {
  it('`atDefault`, and a default written out (stale, no `canonical`) vs a malformed value', () => {
    renderHook(() => useUrlState('p', plots, { describe: { values: PLOT_LABELS } }))
    const row = () => {
      const { state, raw, canonical, value, atDefault, valueLabel } = rowFor('p')
      return { state, raw, canonical, value, atDefault, valueLabel }
    }
    expect(row()).toEqual({ state: 'absent', raw: undefined, canonical: undefined, value: 'flows', atDefault: true, valueLabel: undefined })

    window.history.replaceState({}, '', '/?p=f')
    expect(row()).toEqual({ state: 'stale', raw: 'f', canonical: undefined, value: 'flows', atDefault: true, valueLabel: 'NYC-wide CBD flows' })

    window.history.replaceState({}, '', '/?p=x')
    expect(row()).toEqual({ state: 'malformed', raw: 'x', canonical: undefined, value: 'flows', atDefault: true, valueLabel: undefined })

    window.history.replaceState({}, '', '/?p=h')
    expect(row()).toEqual({ state: 'canonical', raw: 'h', canonical: undefined, value: 'hourly', atDefault: false, valueLabel: 'Persons entering by hour' })
  })

  it('a multi param is at its default with no values', () => {
    renderHook(() => useMultiUrlState('tag', multiStringParam()))
    expect(rowFor('tag').atDefault).toBe(true)
    window.history.replaceState({}, '', '/?tag=a')
    expect(rowFor('tag').atDefault).toBe(false)
  })
})

describe('an absent param\'s default as a URL value', () => {
  it('`defaultRaw` (from `encodeExplicit`) and its `values` label', () => {
    const hours = codeParam('peak_1hr', { peak_1hr: '1h', all_day: 'd' })
    const values = { '1h': 'Peak hour', d: 'All day' }
    renderHook(() => useUrlState('h', hours, { describe: { label: 'Hours', values } }))
    expect(rowFor('h')).toEqual({
      key: 'h',
      keys: ['h'],
      strategy: 'query',
      param: hours,
      multi: false,
      label: 'Hours',
      values,
      refs: 1,
      state: 'absent',
      value: 'peak_1hr',
      atDefault: true,
      defaultRaw: '1h',
      defaultLabel: 'Peak hour',
    })
  })

  it('a param that writes its default reports that; one with no explicit form, none', () => {
    renderHook(() => useUrlState('n', { encode: (v: number) => String(v), decode: (e?: string) => Number(e ?? 7) }))
    renderHook(() => useUrlState('q', stringParam()))
    expect([rowFor('n').defaultRaw, rowFor('q').defaultRaw]).toEqual(['7', undefined])
  })
})

describe('owners and conflicts', () => {
  afterEach(() => { vi.restoreAllMocks() })
  /** Each row's key, owner and conflicts, sorted by key. */
  const owners = () => reflectParams()
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(r => [r.key, r.owner, r.conflicts])
  const warnings = () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    return () => warn.mock.calls.map(c => c[0])
  }
  const qMessage = '[use-prms] ?q= is registered by the app and file-tree, which share its one value; give one of them another key'

  it('a hook reports its `owner`; the app\'s own params have none', () => {
    renderHook(() => useUrlState('v', stringParam(), { owner: 'file-tree' }))
    renderHook(() => useUrlStates({ pg: intParam(1), sort: stringParam() }, { owner: 'file-tree' }))
    renderHook(() => useUrlState('c', intParam(0)))
    expect(owners()).toEqual([
      ['c', undefined, undefined],
      ['pg', 'file-tree', undefined],
      ['sort', 'file-tree', undefined],
      ['v', 'file-tree', undefined],
    ])
  })

  it('the app and a library on one key conflict, and warn once', () => {
    const calls = warnings()
    renderHook(() => useUrlState('q', stringParam()))
    const lib = renderHook(() => useUrlState('q', stringParam(), { owner: 'file-tree' }))
    renderHook(() => useUrlState('q', stringParam(), { owner: 'file-tree' }))
    expect(owners()).toEqual([['q', undefined, [{ key: 'q', owners: [null, 'file-tree'] }]]])
    expect(calls()).toEqual([qMessage])
    lib.unmount()
    expect(owners()).toEqual([['q', undefined, [{ key: 'q', owners: [null, 'file-tree'] }]]])
  })

  it('the conflict ends when one owner\'s last hook unmounts', () => {
    warnings()
    renderHook(() => useUrlState('q', stringParam()))
    const lib = renderHook(() => useUrlState('q', stringParam(), { owner: 'file-tree' }))
    lib.unmount()
    expect(owners()).toEqual([['q', undefined, undefined]])
  })

  it('one owner registering a key from several components, with different params, is no conflict', () => {
    const calls = warnings()
    renderHook(() => useUrlState('view', stringParam('list'), { owner: 'file-tree' }))
    renderHook(() => useUrlState('view', stringParam('table'), { owner: 'file-tree' }))
    expect([owners(), calls()]).toEqual([[['view', 'file-tree', undefined]], []])
  })

  it("an alias key counts as the alias's owner's", () => {
    const calls = warnings()
    window.history.replaceState({}, '', '/?q=app-search')
    renderHook(() => useUrlState('q', stringParam()))
    renderHook(() => useUrlAlias<string>({
      keys: ['fq', 'q'],
      params: { fq: stringParam(), q: stringParam() },
      merge: v => v.fq ?? v.q,
      canonicalizeOnMount: false,
      owner: 'file-tree',
    }))
    expect(owners()).toEqual([
      ['fq', 'file-tree', [{ key: 'q', owners: [null, 'file-tree'] }]],
      ['q', undefined, [{ key: 'q', owners: [null, 'file-tree'] }]],
    ])
    expect(calls()).toEqual([qMessage])
  })

  it("a library's `describeParams` catalogue conflicts with the app's hook before the library mounts", () => {
    const calls = warnings()
    const dispose = describeParams({ q: { label: 'Filter' }, view: { label: 'View' } }, { owner: 'file-tree' })
    renderHook(() => useUrlState('q', stringParam()))
    expect(owners()).toEqual([
      ['q', undefined, [{ key: 'q', owners: [null, 'file-tree'] }]],
      ['view', 'file-tree', undefined],
    ])
    expect(calls()).toEqual([qMessage])
    dispose()
    expect(owners()).toEqual([['q', undefined, undefined]])
  })

  it('a key two owners describe keeps the first description, until both dispose', () => {
    const calls = warnings()
    const a = describeParams({ t: { label: 'Theme' } })
    const b = describeParams({ t: { label: 'Table' } }, { owner: 'file-tree' })
    expect([rowFor('t').label, rowFor('t').refs, rowFor('t').conflicts]).toEqual(['Theme', 0, [{ key: 't', owners: [null, 'file-tree'] }]])
    a()
    expect([rowFor('t').label, rowFor('t').conflicts]).toEqual(['Theme', undefined])
    b()
    expect(reflectParams()).toEqual([])
    expect(calls()).toEqual(['[use-prms] ?t= is registered by the app and file-tree, which share its one value; give one of them another key'])
  })

  it('names hash keys with `#`, and query and hash keys are separate', () => {
    const calls = warnings()
    registerParam({ key: 'q', strategy: 'hash', param: stringParam() as Param<unknown> })
    registerParam({ key: 'q', strategy: 'query', param: stringParam() as Param<unknown>, owner: 'file-tree' })
    registerParam({ key: 'q', strategy: 'hash', param: stringParam() as Param<unknown>, owner: 'b' })
    expect(calls()).toEqual(['[use-prms] #q= is registered by the app and b, which share its one value; give one of them another key'])
  })
})
