import { describe, expect, expectTypeOf, it } from 'vitest'
import { classifyParam, permutationAt, permutationIndex, permutationParam, type Param } from './index.js'

const abc = ['a', 'b', 'c'] as const
type L = typeof abc[number]

/** Every order of `items`. */
function orders<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]]
  return items.flatMap((v, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [v, ...rest]))
}

describe('permutationIndex / permutationAt', () => {
  it('numbers the orders of [a, b, c]', () => {
    const indexed = orders(abc).map(o => [o.join(''), permutationIndex(o, abc)])
    expect(Object.fromEntries(indexed)).toEqual({ abc: 0n, bac: 1n, acb: 2n, bca: 3n, cab: 4n, cba: 5n })
  })

  it('inverts, for every order of 5 items', () => {
    const items = ['a', 'b', 'c', 'd', 'e']
    const indexes = orders(items).map(o => permutationIndex(o, items))
    expect([...indexes].sort((x, y) => (x < y ? -1 : 1))).toEqual([...Array(120).keys()].map(BigInt))
    for (const o of orders(items)) expect(permutationAt(permutationIndex(o, items), items)).toEqual(o)
  })

  it('keeps an index meaning the same order when items are appended (they go last)', () => {
    for (const o of orders(abc)) {
      expect(permutationAt(permutationIndex(o, abc), [...abc, 'd', 'e'])).toEqual([...o, 'd', 'e'])
    }
  })

  it('is null past the last order', () => {
    expect(permutationAt(5n, abc)).toEqual(['c', 'b', 'a'])
    expect(permutationAt(6n, abc)).toBeNull()
    expect(permutationAt(-1n, abc)).toBeNull()
  })

  it('reverses 20 items at 20! − 1', () => {
    const items = [...Array(20).keys()]
    let f = 1n
    for (let i = 2n; i <= 20n; i++) f *= i
    expect(permutationIndex([...items].reverse(), items)).toBe(f - 1n)
  })
})

describe('permutationParam', () => {
  const param = permutationParam<L>(abc)

  it('writes an order as its index; null is absent', () => {
    expect(param.encode(null)).toBeUndefined()
    expect(['abc', 'bac', 'acb', 'cba'].map(o => param.encode(o.split('') as L[]))).toEqual(['0', '1', '2', '5'])
    expect(param.decode(undefined)).toBeNull()
    expect(param.decode('4')).toEqual(['c', 'a', 'b'])
  })

  it('completes a partial order: unknown and repeated items dropped, missing ones appended in canonical order', () => {
    expect(param.encode(['c'] as L[])).toBe('4')
    expect(param.encode(['z', 'c', 'c'] as unknown as L[])).toBe('4')
  })

  it('uses digits first, then letters', () => {
    const items = [...Array(5).keys()]
    const p = permutationParam(items)
    expect(p.encode([4, 3, 2, 1, 0])).toBe('1t') // 119 = 1·64 + 55
    expect(p.encode([0, 1, 2, 4, 3])).toBe('O') // 24 = 4·3!
    expect(p.decode('1t')).toEqual([4, 3, 2, 1, 0])
  })

  it('takes an alphabet', () => {
    const p = permutationParam<L>(abc, { alphabet: 'rfc4648' })
    expect(p.encode(['c', 'b', 'a'])).toBe('F')
    expect(p.decode('F')).toEqual(['c', 'b', 'a'])
  })

  it('omits its `default`, and decodes absence to it', () => {
    const p = permutationParam<L>(abc, { default: ['c', 'b', 'a'] })
    expect(p.encode(['c', 'b', 'a'])).toBeUndefined()
    expect(p.encode(['a', 'b', 'c'])).toBe('0')
    expect(p.decode(undefined)).toEqual(['c', 'b', 'a'])
    expect(p.decode('9')).toEqual(['c', 'b', 'a'])
  })

  it('classifies: an index past the last, or a bad digit, is malformed; extra zeros stale; the default written out redundant', () => {
    expect(classifyParam(param, '6')).toEqual({ state: 'malformed', raw: '6', canonical: undefined })
    expect(classifyParam(param, '!')).toEqual({ state: 'malformed', raw: '!', canonical: undefined })
    expect(classifyParam(param, '01')).toEqual({ state: 'stale', raw: '01', canonical: '1' })
    const withDefault = permutationParam<L>(abc, { default: ['c', 'b', 'a'] })
    expect(classifyParam(withDefault, '5')).toEqual({ state: 'stale', raw: '5', canonical: undefined })
  })

  it('is nullable without a `default`, not with one', () => {
    expectTypeOf(permutationParam(abc)).toEqualTypeOf<Param<L[] | null>>()
    expectTypeOf(permutationParam(abc, { default: abc })).toEqualTypeOf<Param<L[]>>()
  })

  it('rejects a canonical list with repeats', () => {
    expect(() => permutationParam(['a', 'b', 'a'])).toThrow('permutationParam: `canonical` has repeated items')
  })
})

describe('permutationParam with `codes`', () => {
  const boroughs = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as const
  type B = typeof boroughs[number]
  const codes = { Manhattan: 'm', Brooklyn: 'b', Queens: 'q', Bronx: 'x', 'Staten Island': 's' } as const
  const param = permutationParam<B>(boroughs, { codes })
  const byCode = (s: string) => [...s].map(c => boroughs.find(b => codes[b] === c)!)

  it('writes the leading items, until the rest are in canonical order', () => {
    const encodings = ['mbqxs', 'bmqxs', 'qmbxs', 'qbmxs', 'mbqsx', 'sxqbm'].map(o => [o, param.encode(byCode(o))])
    expect(Object.fromEntries(encodings)).toEqual({ mbqxs: 'm', bmqxs: 'b', qmbxs: 'q', qbmxs: 'qb', mbqsx: 'mbqs', sxqbm: 'sxqb' })
    expect(param.encode(null)).toBeUndefined()
    expect([param.decode('qb'), param.decode(undefined)]).toEqual([byCode('qbmxs'), null])
  })

  it('round-trips every order of 5 items, in at most 4 characters (the index takes at most 2)', () => {
    const index = permutationParam<B>(boroughs)
    const all = orders(boroughs)
    expect(all.map(o => param.decode(param.encode(o)))).toEqual(all)
    const longest = (p: Param<B[] | null>) => Math.max(...all.map(o => p.encode(o)!.length))
    expect([longest(param), longest(index)]).toEqual([4, 2])
  })

  it('skips unknown and repeated codes (stale); none known is malformed; the default written out is redundant', () => {
    expect([classifyParam(param, 'qzb'), classifyParam(param, 'qqb'), classifyParam(param, 'z!')]).toEqual([
      { state: 'stale', raw: 'qzb', canonical: 'qb' },
      { state: 'stale', raw: 'qqb', canonical: 'qb' },
      { state: 'malformed', raw: 'z!', canonical: undefined },
    ])
    const withDefault = permutationParam<B>(boroughs, { codes, default: boroughs })
    expect([withDefault.encode([...boroughs]), withDefault.decode(undefined), classifyParam(withDefault, 'mb')])
      .toEqual([undefined, [...boroughs], { state: 'stale', raw: 'mb', canonical: undefined }])
  })

  it('keeps an old URL\'s order when other items are removed or reordered, as long as codes stay', () => {
    const fewer = permutationParam(['Staten Island', 'Brooklyn', 'Queens', 'Manhattan'] as B[], { codes: { Manhattan: 'm', Brooklyn: 'b', Queens: 'q', 'Staten Island': 's' } as Record<B, string> })
    expect(fewer.decode('qb')).toEqual(['Queens', 'Brooklyn', 'Staten Island', 'Manhattan'])
  })

  it('takes `[item, code]` pairs, for items that aren\'t strings', () => {
    const p = permutationParam([1, 2, 3], { codes: [[1, 'a'], [2, 'b'], [3, 'c']] })
    expect([p.encode([3, 1, 2]), p.decode('cb')]).toEqual(['c', [3, 2, 1]])
  })

  it('rejects codes that are missing, too long, outside 0-9A-Za-z-_, shared, or for unknown items', () => {
    const attempts: [string, [L, string][]][] = [
      ['permutationParam: no code for "c"', [['a', 'a'], ['b', 'b']]],
      ['permutationParam: code "ab" must be one character of 0-9A-Za-z-_', [['a', 'ab'], ['b', 'b'], ['c', 'c']]],
      ['permutationParam: code "." must be one character of 0-9A-Za-z-_', [['a', '.'], ['b', 'b'], ['c', 'c']]],
      ['permutationParam: "a" and "b" share code "x"', [['a', 'x'], ['b', 'x'], ['c', 'c']]],
      ['permutationParam: code "z" is for "z", which isn\'t in `canonical`', [['a', 'a'], ['b', 'b'], ['c', 'c'], ['z' as L, 'z']]],
    ]
    expect(attempts.map(([, c]) => { try { permutationParam<L>(abc, { codes: c }); return 'ok' } catch (e) { return (e as Error).message } }))
      .toEqual(attempts.map(([msg]) => msg))
    expect(() => permutationParam<L>(abc, { codes: { a: 'a', b: 'b', c: 'c' }, alphabet: 'rfc4648' }))
      .toThrow('permutationParam: `alphabet` is for the index; `codes` replace it')
  })

  it('is typed like the index form', () => {
    expectTypeOf(permutationParam(boroughs, { codes })).toEqualTypeOf<Param<B[] | null>>()
    expectTypeOf(permutationParam(boroughs, { codes, default: boroughs })).toEqualTypeOf<Param<B[]>>()
  })
})
