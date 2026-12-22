/**
 * A list's order in the URL: the permutation's index among all orders of a
 * canonical list, in base 64 (`?o=1C` for 5 items; 20 items take at most 11
 * characters).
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
}

/**
 * A list's order, e.g. a plot legend's, as its index among the orders of `canonical` (`permutationIndex`).
 *
 * - Without `default`: `null` is absent (the app's own default applies, which may depend on data); any order is
 *   written, the canonical one as `0`.
 * - With `default`: that order is omitted, and absence decodes to it.
 *
 * `canonical` is append-only: added items keep old URLs' orders (the new items go last); removing or reordering
 * items changes them. Encoding drops unknown items and appends missing ones in canonical order, so a value
 * always decodes to a full order.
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
