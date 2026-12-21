import { describe, it, expect } from 'vitest'
import { parseParams, serializeParams } from './core.js'
import { hashStrategy, parseMultiParams, queryStrategy, serializeMultiParams } from './strategies.js'

// `,` `:` `/` `@` are legal in a query or fragment, so they're written as is;
// everything `URLSearchParams` escapes for a reason stays escaped.
const cases: [Record<string, string[]>, string][] = [
  [{ open: ['a.parquet,b.csv'] }, 'open=a.parquet,b.csv'],
  [{ t: ['12:30'], p: ['a/b'], u: ['x@y'] }, 't=12:30&p=a/b&u=x@y'],
  [{ q: ['a&b=c d+e'] }, 'q=a%26b%3Dc+d%2Be'],
  [{ h: ['a#b?c%d'] }, 'h=a%23b%3Fc%25d'],
  // An escape sequence in a value is itself escaped, so it isn't unescaped.
  [{ x: ['%2C'] }, 'x=%252C'],
  [{ k: ['a', 'b,c'] }, 'k=a&k=b,c'],
  [{ ym: ['25-06,26-05'], v: [''] }, 'ym=25-06,26-05&v'],
]

describe('serializeMultiParams', () => {
  it.each(cases)('%j → %s', (params, expected) => {
    expect(serializeMultiParams(params)).toBe(expected)
  })

  it.each(cases)('%j round-trips', params => {
    expect(parseMultiParams(serializeMultiParams(params))).toEqual(params)
  })
})

describe('serializeParams', () => {
  const single = cases.filter(([params]) => Object.values(params).every(values => values.length === 1))

  it.each(single)('%j → %s', (params, expected) => {
    const flat = Object.fromEntries(Object.entries(params).map(([key, [value]]) => [key, value]))
    expect(serializeParams(flat)).toBe(expected)
    expect(parseParams(serializeParams(flat))).toEqual(flat)
  })
})

describe('strategies write literal `,` `:` `/` `@`', () => {
  const params = { open: ['a,b'], t: ['12:30'], p: ['a/b'], u: ['x@y'] }

  it('query', () => {
    const url = queryStrategy.buildUrl(new URL('https://x.test/p'), params)
    expect(url).toBe('https://x.test/p?open=a,b&t=12:30&p=a/b&u=x@y')
    expect(parseMultiParams(new URL(url).search)).toEqual(params)
  })

  it('hash', () => {
    const url = hashStrategy.buildUrl(new URL('https://x.test/p'), params)
    expect(url).toBe('https://x.test/p#open=a,b&t=12:30&p=a/b&u=x@y')
    expect(parseMultiParams(new URL(url).hash.slice(1))).toEqual(params)
  })
})
