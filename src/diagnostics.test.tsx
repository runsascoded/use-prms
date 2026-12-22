/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import {
  classifyParam,
  inspectUrl,
  cleanUrl,
  useUrlState,
  useUrlStates,
  intParam,
  stringParam,
  llzParam,
  enumParam,
  codeParam,
  codesParam,
  floatParam,
  paginationParam,
  flagPackParam,
  defStringParam,
  stringsParam,
  numberArrayParam,
  type Param,
  type ParamDiagnostic,
} from './index.js'

beforeEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('classifyParam', () => {
  describe('absent', () => {
    it('returns absent for undefined raw', () => {
      expect(classifyParam(intParam(0), undefined)).toEqual({ state: 'absent' })
    })
  })

  describe('canonical', () => {
    it('intParam with default value as encoded equivalent', () => {
      // intParam(0).encode(0) === undefined; raw='0' decodes to 0, re-encodes to undefined → not canonical
      // canonical example: intParam(0).encode(5) === '5'; raw='5' decodes to 5, re-encodes to '5' → canonical
      expect(classifyParam(intParam(0), '5')).toEqual({ state: 'canonical', raw: '5' })
    })

    it('llzParam in current canonical (signDelim) format', () => {
      const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
      const raw = '40.7600-73.9800 13.00'
      expect(classifyParam(p, raw)).toEqual({ state: 'canonical', raw })
    })
  })

  describe('stale', () => {
    it('llzParam in legacy underscore-delim format (non-default value)', () => {
      const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
      const raw = '40.7600_-73.9800_13.00'
      expect(classifyParam(p, raw)).toEqual({
        state: 'stale',
        raw,
        canonical: '40.7600-73.9800 13.00',
      })
    })
  })

  describe('malformed', () => {
    it('intParam with non-numeric raw falls back to default', () => {
      // raw='garbage' → decode → 0 (default) → encode → undefined → !== 'garbage'
      expect(classifyParam(intParam(0), 'garbage')).toEqual({
        state: 'malformed',
        raw: 'garbage',
        canonical: undefined,
      })
    })

    it('llzParam with garbage raw', () => {
      const p = llzParam({ default: { lat: 1, lng: 2, zoom: 3 } })
      // signDelim regex matches no numbers in 'totally-not-coords-X' literal,
      // so all fields fall back to default and re-encode is undefined.
      // (Use a string with no digits to make this unambiguous.)
      expect(classifyParam(p, 'foo')).toEqual({
        state: 'malformed',
        raw: 'foo',
        canonical: undefined,
      })
    })
  })
})

describe('classifyParam: a default written out vs a malformed value', () => {
  const custom: Param<number> = {
    encode: v => (v === 0 ? undefined : String(v)),
    decode: e => (e === undefined || isNaN(Number(e)) ? 0 : Number(e)),
  }
  const cases: [string, string, Param<any>, ParamDiagnostic][] = [
    ['intParam(0)', '0', intParam(0), { state: 'stale', raw: '0', canonical: undefined }],
    ['intParam(0)', '007', intParam(0), { state: 'stale', raw: '007', canonical: '7' }],
    ['intParam(0)', 'x', intParam(0), { state: 'malformed', raw: 'x', canonical: undefined }],
    ['intParam(0)', '', intParam(0), { state: 'malformed', raw: '', canonical: undefined }],
    ["stringParam('a')", 'a', stringParam('a'), { state: 'stale', raw: 'a', canonical: undefined }],
    ["enumParam('light')", 'light', enumParam('light', ['light', 'dark']), { state: 'stale', raw: 'light', canonical: undefined }],
    ["enumParam('light')", 'blue', enumParam('light', ['light', 'dark']), { state: 'malformed', raw: 'blue', canonical: undefined }],
    ["codeParam('Rides')", 'r', codeParam('Rides', { Rides: 'r', Minutes: 'm' }), { state: 'stale', raw: 'r', canonical: undefined }],
    ["codeParam('Rides')", 'x', codeParam('Rides', { Rides: 'r', Minutes: 'm' }), { state: 'malformed', raw: 'x', canonical: undefined }],
    ['codesParam', 'ba', codesParam(['a', 'b'], { a: 'a', b: 'b' }), { state: 'stale', raw: 'ba', canonical: undefined }],
    ['codesParam', 'x', codesParam(['a', 'b'], { a: 'a', b: 'b' }), { state: 'malformed', raw: 'x', canonical: undefined }],
    ['codesParam', 'xa', codesParam(['a', 'b'], { a: 'a', b: 'b' }), { state: 'stale', raw: 'xa', canonical: 'a' }],
    ['codesParam', '', codesParam(['a', 'b'], { a: 'a', b: 'b' }), { state: 'canonical', raw: '' }],
    ['flagPackParam', '', flagPackParam({ Z: false, H: true }), { state: 'stale', raw: '', canonical: undefined }],
    ['flagPackParam', 'q', flagPackParam({ Z: false, H: true }), { state: 'malformed', raw: 'q', canonical: undefined }],
    ['flagPackParam', 'HZ', flagPackParam({ Z: false, H: true }), { state: 'stale', raw: 'HZ', canonical: 'ZH' }],
    ["floatParam(1, 'string')", '1.0', floatParam({ default: 1, encoding: 'string' }), { state: 'stale', raw: '1.0', canonical: undefined }],
    ["floatParam(1, 'string')", 'abc', floatParam({ default: 1, encoding: 'string' }), { state: 'malformed', raw: 'abc', canonical: undefined }],
    ['floatParam(1)', floatParam(0).encode(1)!, floatParam(1), { state: 'stale', raw: floatParam(0).encode(1)!, canonical: undefined }],
    ['floatParam(1)', '!!', floatParam(1), { state: 'malformed', raw: '!!', canonical: undefined }],
    ['paginationParam(20)', '0', paginationParam(20), { state: 'stale', raw: '0', canonical: undefined }],
    ['paginationParam(20)', '0 20', paginationParam(20), { state: 'stale', raw: '0 20', canonical: undefined }],
    ['paginationParam(20)', 'abc', paginationParam(20), { state: 'malformed', raw: 'abc', canonical: undefined }],
    // Without `accepts`, any value that decodes to the default counts as malformed.
    ['custom, no accepts', '0', custom, { state: 'malformed', raw: '0', canonical: undefined }],
    ['custom, no accepts', 'x', custom, { state: 'malformed', raw: 'x', canonical: undefined }],
  ]
  it.each(cases)('%s, %j', (_name, raw, param, expected) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(classifyParam(param, raw)).toEqual(expected)
    // Not accepted ⇒ the value fell back to the default.
    if (param.accepts && !param.accepts(raw)) expect(param.decode(raw)).toEqual(param.decode(undefined))
    warn.mockRestore()
  })
})

describe('encodeExplicit: the default written out', () => {
  const DAYS = ['weekday', 'saturday', 'sunday', 'holiday'] as const
  const cases: [string, Param<any>, string][] = [
    ["stringParam('a')", stringParam('a'), 'a'],
    ["defStringParam('a')", defStringParam('a'), 'a'],
    ['intParam(0)', intParam(0), '0'],
    ["enumParam('light')", enumParam('light', ['light', 'dark']), 'light'],
    ["stringsParam(['x', 'y'])", stringsParam(['x', 'y']), 'x y'],
    ['stringsParam()', stringsParam(), ''],
    ['numberArrayParam([1, 2.5])', numberArrayParam([1, 2.5]), '1,2.5'],
    ['paginationParam(20)', paginationParam(20), '0'],
    ["codeParam('peak_1hr')", codeParam('peak_1hr', { peak_1hr: '1h', all_day: 'd' }), '1h'],
    ['codesParam (all)', codesParam(['a', 'b'], { a: 'a', b: 'b' }), 'ab'],
    ['codesParam (default + group)', codesParam(DAYS, { weekday: 'w', saturday: 's', sunday: 'u', holiday: 'h' }, {
      default: ['weekday', 'saturday', 'sunday'], groups: { e: ['saturday', 'sunday'] },
    }), 'we'],
    ['floatParam(1)', floatParam(1), floatParam(0).encode(1)!],
    ['floatParam(0.5, exp/mant)', floatParam({ default: 0.5, exp: 5, mant: 22 }), floatParam({ default: 0, exp: 5, mant: 22 }).encode(0.5)!],
    ["floatParam(1.5, 'string')", floatParam({ default: 1.5, encoding: 'string' }), '1.5'],
    ["floatParam(1.25, 'string', 2 decimals)", floatParam({ default: 1.25, encoding: 'string', decimals: 2 }), '1.25'],
    ['flagPackParam', flagPackParam({ Z: false, H: true }), ''],
    ['llzParam', llzParam({ default: { lat: 40.7, lng: -74, zoom: 12 } }), '40.7000-74.0000 12.00'],
  ]
  it.each(cases)('%s → %j: decodes to the default, accepted, so stale', (_name, param, explicit) => {
    const dflt = param.decode(undefined)
    expect(param.encodeExplicit!(dflt)).toBe(explicit)
    expect(param.decode(explicit)).toEqual(dflt)
    expect(param.accepts!(explicit)).toBe(true)
    expect(classifyParam(param, explicit)).toEqual({ state: 'stale', raw: explicit, canonical: undefined })
  })

  it('is undefined for a value whose only form is absence', () => {
    expect(stringParam().encodeExplicit!(undefined)).toBeUndefined()
  })
})

describe('inspectUrl', () => {
  it('reports unrecognized keys', () => {
    window.history.replaceState({}, '', '/?known=5&unknown=foo&extra=bar')
    const diag = inspectUrl({ known: intParam(0) })
    expect(diag.unrecognized).toEqual(['unknown', 'extra'])
    expect(diag.malformed).toEqual([])
    expect(diag.stale).toEqual([])
  })

  it('reports stale keys with canonical form', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00')
    const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    const diag = inspectUrl({ ll: p })
    expect(diag.unrecognized).toEqual([])
    expect(diag.malformed).toEqual([])
    expect(diag.stale).toEqual([
      { key: 'll', raw: '40.76_-73.98_13.00', canonical: '40.7600-73.9800 13.00' },
    ])
  })

  it('reports malformed keys', () => {
    window.history.replaceState({}, '', '/?n=garbage')
    const diag = inspectUrl({ n: intParam(0) })
    expect(diag.malformed).toEqual([{ key: 'n', raw: 'garbage', canonical: undefined }])
    expect(diag.stale).toEqual([])
    expect(diag.unrecognized).toEqual([])
  })

  it('canonical URL produces an empty diagnostic', () => {
    window.history.replaceState({}, '', '/?n=42')
    const diag = inspectUrl({ n: intParam(0) })
    expect(diag).toEqual({ unrecognized: [], deprecated: [], malformed: [], stale: [] })
  })

  it('handles a mix of all three states in one call', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00&n=garbage&legacy=foo')
    const diag = inspectUrl({
      ll: llzParam({ default: { lat: 0, lng: 0, zoom: 0 } }),
      n: intParam(0),
    })
    expect(diag.unrecognized).toEqual(['legacy'])
    expect(diag.malformed).toEqual([{ key: 'n', raw: 'garbage', canonical: undefined }])
    expect(diag.stale).toEqual([
      { key: 'll', raw: '40.76_-73.98_13.00', canonical: '40.7600-73.9800 13.00' },
    ])
  })
})

describe('cleanUrl', () => {
  it('default policy is a no-op (returns diag, leaves URL unchanged)', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00&legacy=foo')
    const before = window.location.search
    const diag = cleanUrl({ ll: llzParam({ default: { lat: 0, lng: 0, zoom: 0 } }) })
    expect(window.location.search).toBe(before)
    expect(diag.unrecognized).toEqual(['legacy'])
    expect(diag.stale).toHaveLength(1)
  })

  it('unrecognized: strip removes unknown keys', () => {
    window.history.replaceState({}, '', '/?n=5&legacy=foo&also=bar')
    cleanUrl({ n: intParam(0) }, { unrecognized: 'strip' })
    // n=5 stays canonical; legacy and also are stripped.
    expect(window.location.search).toBe('?n=5')
  })

  it('stale: normalize re-emits canonical form', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00')
    const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    cleanUrl({ ll: p }, { stale: 'normalize' })
    // signDelim emits '+' (URL-encoded space) and '-' as separators.
    expect(window.location.search).toBe('?ll=40.7600-73.9800+13.00')
  })

  it('malformed: reset strips garbage values', () => {
    window.history.replaceState({}, '', '/?n=garbage')
    cleanUrl({ n: intParam(0) }, { malformed: 'reset' })
    expect(window.location.search).toBe('')
  })

  it('combines policies independently', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00&n=garbage&legacy=foo')
    cleanUrl(
      {
        ll: llzParam({ default: { lat: 0, lng: 0, zoom: 0 } }),
        n: intParam(0),
      },
      { unrecognized: 'strip', malformed: 'reset', stale: 'normalize' },
    )
    expect(window.location.search).toBe('?ll=40.7600-73.9800+13.00')
  })

  it('returns diagnostics observed before the cleanup', () => {
    window.history.replaceState({}, '', '/?legacy=foo')
    const diag = cleanUrl({}, { unrecognized: 'strip' })
    expect(diag.unrecognized).toEqual(['legacy'])
  })
})

describe('useUrlState 3-tuple', () => {
  it('legacy 2-element destructuring still works (no warnings, correct types at runtime)', () => {
    window.history.replaceState({}, '', '/?n=42')
    const { result } = renderHook(() => useUrlState('n', intParam(0)))
    // This is the existing API shape; the 3rd slot is additive.
    const [value, setValue] = result.current
    expect(value).toBe(42)
    expect(typeof setValue).toBe('function')
  })

  it('returns diagnostic as 3rd tuple element', () => {
    window.history.replaceState({}, '', '/?n=5')
    const { result } = renderHook(() => useUrlState('n', intParam(0)))
    const [value, , diag] = result.current
    expect(value).toBe(5)
    expect(diag).toEqual({ state: 'canonical', raw: '5' })
  })

  it('reports malformed for garbage URL', () => {
    window.history.replaceState({}, '', '/?n=garbage')
    const { result } = renderHook(() => useUrlState('n', intParam(0)))
    const [value, , diag] = result.current
    expect(value).toBe(0) // fell back to default
    expect(diag).toEqual({ state: 'malformed', raw: 'garbage', canonical: undefined })
  })

  it('reports stale for legacy-format llzParam URL', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00')
    const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    const { result } = renderHook(() => useUrlState('ll', p))
    const [value, , diag] = result.current
    expect(value.lat).toBeCloseTo(40.76, 2)
    expect(diag).toEqual({
      state: 'stale',
      raw: '40.76_-73.98_13.00',
      canonical: '40.7600-73.9800 13.00',
    })
  })

  it('fires onDiagnostic callback', () => {
    window.history.replaceState({}, '', '/?n=garbage')
    const onDiagnostic = vi.fn()
    renderHook(() => useUrlState('n', intParam(0), { onDiagnostic }))
    expect(onDiagnostic).toHaveBeenCalledWith({
      state: 'malformed',
      raw: 'garbage',
      canonical: undefined,
    })
  })
})

describe('useUrlStates diagnostics', () => {
  it('returns diagnostics field', () => {
    window.history.replaceState({}, '', '/?known=5&unknown=foo')
    const { result } = renderHook(() =>
      useUrlStates({ known: intParam(0) })
    )
    expect(result.current.diagnostics.unrecognized).toEqual(['unknown'])
  })

  it('cleanOnMount strips unrecognized keys at mount', () => {
    window.history.replaceState({}, '', '/?known=5&legacy=foo')
    renderHook(() =>
      useUrlStates(
        { known: intParam(0) },
        { cleanOnMount: { unrecognized: 'strip' } },
      )
    )
    expect(window.location.search).toBe('?known=5')
  })

  it('cleanOnMount normalizes stale values', () => {
    window.history.replaceState({}, '', '/?ll=40.76_-73.98_13.00')
    const p = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    renderHook(() =>
      useUrlStates({ ll: p }, { cleanOnMount: { stale: 'normalize' } })
    )
    expect(window.location.search).toBe('?ll=40.7600-73.9800+13.00')
  })

  it('fires onDiagnostics with the structured report', () => {
    window.history.replaceState({}, '', '/?known=garbage&legacy=foo')
    const onDiagnostics = vi.fn()
    renderHook(() =>
      useUrlStates({ known: intParam(0) }, { onDiagnostics })
    )
    expect(onDiagnostics).toHaveBeenCalledTimes(1)
    expect(onDiagnostics.mock.calls[0][0]).toEqual({
      unrecognized: ['legacy'],
      deprecated: [],
      malformed: [{ key: 'known', raw: 'garbage', canonical: undefined }],
      stale: [],
    })
  })

  it('observe-only without acting (onDiagnostics + no cleanOnMount)', () => {
    window.history.replaceState({}, '', '/?legacy=foo')
    const onDiagnostics = vi.fn()
    renderHook(() =>
      useUrlStates({ x: stringParam() }, { onDiagnostics })
    )
    // URL is untouched
    expect(window.location.search).toBe('?legacy=foo')
    // But the caller still got the report
    expect(onDiagnostics.mock.calls[0][0].unrecognized).toEqual(['legacy'])
  })
})

describe('cleanUrl edge cases', () => {
  it('no-op when nothing matches the policy', () => {
    window.history.replaceState({}, '', '/?n=5')
    const before = window.location.search
    cleanUrl({ n: intParam(0) }, { unrecognized: 'strip', stale: 'normalize', malformed: 'reset' })
    expect(window.location.search).toBe(before)
  })

  it('handles fully canonical URL with no policy', () => {
    window.history.replaceState({}, '', '/?n=5')
    const diag = cleanUrl({ n: intParam(0) })
    expect(diag).toEqual({ unrecognized: [], deprecated: [], malformed: [], stale: [] })
    expect(window.location.search).toBe('?n=5')
  })
})

describe('deprecated', () => {
  // Silence default console.warn so each test opts in explicitly.
  const silent: { onDeprecated: null } = { onDeprecated: null }

  it('inspectUrl reports declared-deprecated keys that are present', () => {
    window.history.replaceState({}, '', '/?known=5&v=foo')
    const diag = inspectUrl({ known: intParam(0) }, { deprecated: ['v'] })
    expect(diag.deprecated).toEqual(['v'])
    expect(diag.unrecognized).toEqual([])
  })

  it('inspectUrl: deprecated absent → empty list, key stays under unrecognized if unknown', () => {
    window.history.replaceState({}, '', '/?other=foo')
    const diag = inspectUrl({}, { deprecated: ['v'] })
    expect(diag.deprecated).toEqual([])
    expect(diag.unrecognized).toEqual(['other'])
  })

  it('inspectUrl: declared key in deprecated spec is ignored as deprecated (stays declared)', () => {
    window.history.replaceState({}, '', '/?n=5')
    const diag = inspectUrl({ n: intParam(0) }, { deprecated: ['n'] })
    expect(diag.deprecated).toEqual([])
    expect(diag.unrecognized).toEqual([])
  })

  it('cleanUrl strips deprecated keys while keeping other unknowns', () => {
    window.history.replaceState({}, '', '/?n=5&v=foo&_ga=xyz')
    cleanUrl({ n: intParam(0) }, { deprecated: ['v'], ...silent })
    expect(window.location.search).toBe('?n=5&_ga=xyz')
  })

  it('deprecated + unrecognized:strip is equivalent to plain strip', () => {
    window.history.replaceState({}, '', '/?v=foo&extra=bar')
    cleanUrl({}, { deprecated: ['v'], unrecognized: 'strip', ...silent })
    expect(window.location.search).toBe('')
  })

  it('deprecated wins over unrecognized:keep', () => {
    window.history.replaceState({}, '', '/?v=foo&extra=bar')
    cleanUrl({}, { deprecated: ['v'], ...silent })
    expect(window.location.search).toBe('?extra=bar')
  })

  it('no-op when deprecated keys absent', () => {
    window.history.replaceState({}, '', '/?n=5')
    const spy = vi.spyOn(history, 'replaceState')
    cleanUrl({ n: intParam(0) }, { deprecated: ['v'], ...silent })
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('migration: converts old raw → new typed value, then strips old key', () => {
    window.history.replaceState({}, '', '/?v=40.74_-74.01_11.8')
    const llz = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    cleanUrl(
      { llz },
      {
        deprecated: {
          v: (raw) => {
            const [lat, lng, zoom] = raw.split('_').map(Number)
            return { llz: { lat, lng, zoom } }
          },
        },
        ...silent,
      },
    )
    expect(window.location.search).toBe('?llz=40.7400-74.0100+11.80')
  })

  it('migration: null entry just drops (same as array form)', () => {
    window.history.replaceState({}, '', '/?v=foo&n=5')
    cleanUrl({ n: intParam(0) }, { deprecated: { v: null }, ...silent })
    expect(window.location.search).toBe('?n=5')
  })

  it('migration: keys not in params are silently skipped (defensive runtime)', () => {
    window.history.replaceState({}, '', '/?v=anything&n=5')
    cleanUrl(
      { n: intParam(0) },
      {
        // Tightened types reject this at compile time; the runtime is still
        // defensive against casts / loosely-typed callers, hence the assertion.
        deprecated: { v: () => ({ undeclared: 'ignored' } as any) },
        ...silent,
      },
    )
    // v dropped; undeclared not written
    expect(window.location.search).toBe('?n=5')
  })

  it('onDeprecated fires once per deprecated key found', () => {
    window.history.replaceState({}, '', '/?v=foo&w=bar&n=5')
    const onDeprecated = vi.fn()
    cleanUrl({ n: intParam(0) }, { deprecated: ['v', 'w'], onDeprecated })
    expect(onDeprecated).toHaveBeenCalledTimes(2)
    expect(onDeprecated).toHaveBeenCalledWith({ key: 'v', raw: 'foo' })
    expect(onDeprecated).toHaveBeenCalledWith({ key: 'w', raw: 'bar' })
  })

  it('onDeprecated receives the migration output when a migrator ran', () => {
    window.history.replaceState({}, '', '/?v=1_2_3')
    const llz = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })
    const onDeprecated = vi.fn()
    const migrate = (raw: string) => {
      const [lat, lng, zoom] = raw.split('_').map(Number)
      return { llz: { lat, lng, zoom } }
    }
    cleanUrl({ llz }, { deprecated: { v: migrate }, onDeprecated })
    expect(onDeprecated).toHaveBeenCalledWith({
      key: 'v',
      raw: '1_2_3',
      migrated: { llz: { lat: 1, lng: 2, zoom: 3 } },
    })
  })

  it('default onDeprecated is console.warn', () => {
    window.history.replaceState({}, '', '/?v=foo')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    cleanUrl({}, { deprecated: ['v'] })
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('onDeprecated: null silences the default warn', () => {
    window.history.replaceState({}, '', '/?v=foo')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    cleanUrl({}, { deprecated: ['v'], onDeprecated: null })
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('migration return type is inferred from params (type-level check)', () => {
    window.history.replaceState({}, '', '/?v=1_2_3')
    const llz = llzParam({ default: { lat: 0, lng: 0, zoom: 0 } })

    // ✓ key `llz` matches params; value matches the param's T (LLZ)
    cleanUrl(
      { llz },
      {
        deprecated: {
          v: (raw) => {
            const [lat, lng, zoom] = raw.split('_').map(Number)
            return { llz: { lat, lng, zoom } }
          },
        },
        onDeprecated: null,
      },
    )
    expect(window.location.search).toBe('?llz=1.0000+2.0000+3.00')

    // ✗ key not in params — caught at compile time
    window.history.replaceState({}, '', '/?v=foo')
    cleanUrl(
      { llz },
      {
        // @ts-expect-error 'undeclared' is not a key of { llz: ... }
        deprecated: { v: () => ({ undeclared: 'x' }) },
        onDeprecated: null,
      },
    )

    // ✗ value shape doesn't match the declared param's T
    window.history.replaceState({}, '', '/?v=foo')
    cleanUrl(
      { llz },
      {
        // @ts-expect-error string is not assignable to LLZ
        deprecated: { v: () => ({ llz: 'not an LLZ' }) },
        onDeprecated: null,
      },
    )
  })
})
