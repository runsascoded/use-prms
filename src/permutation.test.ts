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
