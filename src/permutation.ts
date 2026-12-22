/**
 * A list's order in the URL: the permutation's index among all orders of a
 * canonical list, in base 64 (`?o=1C` for 5 items; 20 items take at most 11
 * characters), or its leading items' one-character codes (`?o=qb`).
 */

import { createLookupMap, resolveAlphabet, type Alphabet } from './alphabet.js'
import { parseOr } from './parse.js'
import type { Param } from './types.js'

/** Base 64, digits first, so small indexes read as numbers. URL-safe. */
const DIGITS_FIRST = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'

/** `order` as a full order of `canonical`: its known items, once each, then the rest in canonical order. */
function complete<T>(order: readonly T[], canonical: readonly T[]): T[] {
  const known = new Set(canonical)
  const out = [...new Set(order)].filter(v => known.has(v))
  const seen = new Set(out)
  return [...out, ...canonical.filter(v => !seen.has(v))]
}

/**
 * `order`'s index among the orders of `canonical` (completed as `permutationParam` does: unknown items dropped,
 * missing ones appended in canonical order). The canonical order is 0.
 *
 * Numbered so that appending to `canonical` keeps every index's meaning, with the new items last: the order is
 * built by inserting `canonical`'s items one by one, item `j` going `qⱼ ∈ [0, j]` slots from the end, and the index
 * is `Σ qⱼ·j!`.
 */
export function permutationIndex<T>(order: readonly T[], canonical: readonly T[]): bigint {
  const pos = new Map(complete(order, canonical).map((v, i) => [v, i]))
  let index = 0n
  let weight = 1n
  for (let j = 0; j < canonical.length; j++) {
    const p = pos.get(canonical[j])!
    let fromEnd = 0
    for (let k = 0; k < j; k++) if (pos.get(canonical[k])! > p) fromEnd++
    index += BigInt(fromEnd) * weight
    weight *= BigInt(j + 1)
  }
  return index
}

/** The order of `canonical` at `index` (`permutationIndex`'s inverse); `null` past the last (`index ≥ n!`). */
export function permutationAt<T>(index: bigint, canonical: readonly T[]): T[] | null {
  if (index < 0n) return null
  const out: T[] = []
  for (let j = 0; j < canonical.length; j++) {
    const radix = BigInt(j + 1)
    const fromEnd = Number(index % radix)
    index /= radix
    out.splice(out.length - fromEnd, 0, canonical[j])
  }
  return index === 0n ? out : null
}

export interface PermutationParamOptions<T> {
  /** The order the param omits from the URL (and decodes absence to). */
  default?: readonly T[]
  /** Digits of the index (default: base 64, digits first, so indexes under 10 read as numbers). */
  alphabet?: Alphabet
  /**
   * Write the order as its items' codes instead of its index: one character each, from `0-9A-Za-z-_`,
   * as `[item, code]` pairs or (for string items) a record. Only the leading items are written; the rest
   * follow in canonical order (`?o=qb` is Queens, Brooklyn, then the others).
   */
  codes?: [T, string][] | (T extends string ? Record<T, string> : never)
}

const CODE_CHAR = /^[0-9A-Za-z_-]$/

/** The shortest leading part of `order` (a full order) that `complete` extends back to it; at least one item. */
function leading<T>(order: readonly T[], canonical: readonly T[]): T[] {
  const rank = new Map(canonical.map((v, i) => [v, i]))
  // The items after the leading part are exactly the rest, so they only have to be in canonical order:
  // the leading part ends where the longest run in canonical order at the end of `order` starts.
  let start = order.length - 1
  while (start > 0 && rank.get(order[start - 1])! < rank.get(order[start])!) start--
  return order.slice(0, Math.max(start, 1))
}

/**
 * A list's order, e.g. a plot legend's, as its index among the orders of `canonical` (`permutationIndex`), or
 * with `codes`, as its leading items' codes.
 *
 * - Without `default`: `null` is absent (the app's own default applies, which may depend on data); any order is
 *   written, the canonical one as `0` (with `codes`, as its first item's code).
 * - With `default`: that order is omitted, and absence decodes to it.
 *
 * With the index, `canonical` is append-only: added items keep old URLs' orders (the new items go last); removing
 * or reordering items changes them. Codes are longer (up to one character per item but the last, against about
 * `log₆₄ n!` for the index) but readable, and an item keeps its place in old URLs as long as it keeps its code,
 * whatever else changes. Encoding drops unknown items and appends missing ones in canonical order, so a value
 * always decodes to a full order. A code URL's unknown or repeated codes are skipped (`stale`); with no known
 * code it's `malformed`.
 *
 * @example
 * const series = ['PATH', 'Ferry', 'Bus', 'Rail'] as const
 * const [order, setOrder] = useUrlState('o', permutationParam(series))
 * // null → omitted; ['Ferry', 'PATH', 'Bus', 'Rail'] → ?o=1; ['Rail', 'Bus', 'Ferry', 'PATH'] → ?o=N
 */
export function permutationParam<T>(canonical: readonly T[]): Param<T[] | null>
export function permutationParam<T>(canonical: readonly T[], options: PermutationParamOptions<T> & { default: readonly T[] }): Param<T[]>
export function permutationParam<T>(canonical: readonly T[], options?: PermutationParamOptions<T>): Param<T[] | null>
export function permutationParam<T>(canonical: readonly T[], options: PermutationParamOptions<T> = {}): Param<T[] | null> | Param<T[]> {
  if (new Set(canonical).size !== canonical.length) throw new Error('permutationParam: `canonical` has repeated items')
  if (options.codes) {
    if (options.alphabet) throw new Error('permutationParam: `alphabet` is for the index; `codes` replace it')
    return codesPermutation(canonical, options.codes, options.default)
  }
  const digits = resolveAlphabet(options.alphabet ?? DIGITS_FIRST)
  const lookup = createLookupMap(digits)
  const base = BigInt(digits.length)
  const dflt = options.default ? complete(options.default, canonical) : null
  const isDefault = (order: readonly T[]) => !!dflt && order.length === dflt.length && order.every((v, i) => v === dflt[i])

  const param: Param<T[] | null> = {
    encode: (order) => {
      if (order === null) return undefined
      const full = complete(order, canonical)
      if (isDefault(full)) return undefined
      let n = permutationIndex(full, canonical)
      let s = ''
      do {
        s = digits[Number(n % base)] + s
        n /= base
      } while (n > 0n)
      return s
    },
    ...parseOr<T[] | null>(dflt, raw => {
      let n = 0n
      for (const c of raw) {
        const d = lookup.get(c)
        if (d === undefined) return undefined
        n = n * base + BigInt(d)
      }
      return permutationAt(n, canonical) ?? undefined
    }),
  }
  return param
}

/** `permutationParam` with `codes`: the order's leading items, one character each. */
function codesPermutation<T>(
  canonical: readonly T[],
  codes: NonNullable<PermutationParamOptions<T>['codes']>,
  dfltOrder: readonly T[] | undefined,
): Param<T[] | null> {
  const pairs: [T, string][] = Array.isArray(codes) ? codes : Object.entries(codes) as [T, string][]
  const codeOf = new Map<T, string>()
  const itemOf = new Map<string, T>()
  const known = new Set(canonical)
  for (const [item, code] of pairs) {
    if (!known.has(item)) throw new Error(`permutationParam: code "${code}" is for "${String(item)}", which isn't in \`canonical\``)
    if (!CODE_CHAR.test(code)) throw new Error(`permutationParam: code "${code}" must be one character of 0-9A-Za-z-_`)
    if (itemOf.has(code)) throw new Error(`permutationParam: "${String(itemOf.get(code))}" and "${String(item)}" share code "${code}"`)
    codeOf.set(item, code)
    itemOf.set(code, item)
  }
  const uncoded = canonical.filter(v => !codeOf.has(v))
  if (uncoded.length) throw new Error(`permutationParam: no code for ${uncoded.map(v => `"${String(v)}"`).join(', ')}`)

  const dflt = dfltOrder ? complete(dfltOrder, canonical) : null
  const isDefault = (order: readonly T[]) => !!dflt && order.length === dflt.length && order.every((v, i) => v === dflt[i])
  return {
    encode: (order) => {
      if (order === null) return undefined
      const full = complete(order, canonical)
      if (isDefault(full)) return undefined
      return leading(full, canonical).map(v => codeOf.get(v)!).join('')
    },
    ...parseOr<T[] | null>(dflt, raw => {
      const items = [...raw].flatMap(c => (itemOf.has(c) ? [itemOf.get(c)!] : []))
      return items.length ? complete(items, canonical) : undefined
    }),
  }
}
