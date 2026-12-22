/**
 * Built-in parameter types with smart defaults and minimal encoding
 */

import type { Encoded, Param } from './index.js'
import { parseOr } from './parse.js'

const always = () => true

/**
 * Optional string parameter.
 * - undefined → not present
 * - empty string → ?key=
 * - non-empty → ?key=value
 */
export function stringParam(init?: string): Param<string | undefined> {
  return {
    encode: (value) => value === init ? undefined : value,
    decode: (encoded) => encoded === undefined ? init : encoded,
    accepts: always,
    encodeExplicit: (value) => value,
  }
}

/**
 * Required string parameter with default.
 * Omitted from URL when equal to default.
 */
export function defStringParam(init: string): Param<string> {
  return {
    encode: (value) => value === init ? undefined : value,
    decode: (encoded) => encoded ?? init,
    accepts: always,
    encodeExplicit: (value) => value,
  }
}

/**
 * Boolean parameter.
 * - true → ?key (valueless)
 * - false → not present
 */
export const boolParam: Param<boolean> = {
  encode: (value) => value ? '' : undefined,
  decode: (encoded) => encoded !== undefined,
  accepts: always,
}

/**
 * Integer parameter with default.
 * Omitted from URL when equal to default.
 */
export function intParam(init: number): Param<number> {
  return {
    encode: (value) => value === init ? undefined : value.toString(),
    encodeExplicit: (value) => value.toString(),
    ...parseOr(init, raw => {
      const parsed = parseInt(raw, 10)
      return isNaN(parsed) ? undefined : parsed
    }),
  }
}

/**
 * Optional integer parameter.
 * - null → not present
 * - number → ?key=123
 */
export const optIntParam: Param<number | null> = {
  encode: (value) => value === null ? undefined : value.toString(),
  decode: (encoded) => {
    if (encoded === undefined || encoded === '') return null
    const parsed = parseInt(encoded, 10)
    return isNaN(parsed) ? null : parsed
  },
}

/**
 * Enum parameter with validation.
 * Omitted from URL when equal to default.
 * Invalid values fall back to default with console warning.
 */
export function enumParam<T extends string>(
  init: T,
  values: readonly T[]
): Param<T> {
  const validSet = new Set(values)

  return {
    encode: (value) => {
      if (!validSet.has(value)) {
        console.warn(`Invalid enum value: ${value}, expected one of ${values.join(', ')}`)
        return undefined
      }
      return value === init ? undefined : value
    },
    decode: (encoded) => {
      if (encoded === undefined) return init
      if (!validSet.has(encoded as T)) {
        console.warn(`Invalid enum value: ${encoded}, expected one of ${values.join(', ')}. Using default: ${init}`)
        return init
      }
      return encoded as T
    },
    accepts: (encoded) => validSet.has(encoded as T),
    encodeExplicit: (value) => validSet.has(value) ? value : undefined,
  }
}

/**
 * String array parameter with delimiter.
 * Omitted from URL when equal to default.
 * Empty array encodes as empty string (?key=)
 */
export function stringsParam(
  init: string[] = [],
  delimiter = ' '
): Param<string[]> {
  const initEncoded = init.join(delimiter)

  return {
    encode: (values) => {
      const encoded = values.join(delimiter)
      if (encoded === initEncoded) return undefined
      return encoded
    },
    decode: (encoded) => {
      if (encoded === undefined) return init
      if (encoded === '') return []
      return encoded.split(delimiter)
    },
    accepts: always,
    encodeExplicit: (values) => values.join(delimiter),
  }
}

/**
 * Number array parameter.
 * Omitted from URL when equal to default.
 * Uses comma delimiter.
 */
export function numberArrayParam(init: number[] = []): Param<number[]> {
  const isEqual = (a: number[], b: number[]) =>
    a.length === b.length && a.every((v, i) => v === b[i])

  return {
    encode: (values) => {
      if (isEqual(values, init)) return undefined
      return values.map(v => v.toString()).join(',')
    },
    decode: (encoded) => {
      if (encoded === undefined) return init
      if (encoded === '') return []
      return encoded.split(',').map(v => parseFloat(v))
    },
    accepts: always,
    encodeExplicit: (values) => values.map(v => v.toString()).join(','),
  }
}

/**
 * Pagination parameter combining offset and page size.
 * Uses space (which encodes as + in URLs) as delimiter.
 *
 * Encoding rules:
 * - offset=0, pageSize=default → not present (undefined)
 * - offset=0, pageSize=custom → " pageSize" (e.g., " 20" → +20 in URL)
 * - offset>0, pageSize=default → "offset" (e.g., "100")
 * - offset>0, pageSize=custom → "offset pageSize" (e.g., "100 20" → 100+20 in URL)
 *
 * @param defaultPageSize - The default page size (omitted from URL when used)
 * @param validPageSizes - Optional array of valid page sizes for validation
 */
export type Pagination = { offset: number; pageSize: number }

export function paginationParam(
  defaultPageSize: number,
  validPageSizes?: readonly number[],
): Param<Pagination> {
  const encode = ({ offset, pageSize }: Pagination): Encoded => {
    if (offset === 0 && pageSize === defaultPageSize) return undefined
    if (offset === 0) return ` ${pageSize}` // Space prefix → +pageSize in URL
    if (pageSize === defaultPageSize) return String(offset)
    return `${offset} ${pageSize}` // Space encodes as + in URL
  }
  return {
    encode,
    encodeExplicit: (value) => encode(value) ?? '0',
    decode: (encoded) => {
      if (!encoded) return { offset: 0, pageSize: defaultPageSize }
      const parts = encoded.split(' ') // URL + decodes to space
      // Handle " pageSize" case (offset 0 with custom page size)
      const offset = parts[0] === '' ? 0 : parseInt(parts[0], 10) || 0
      let pageSize = parts[1] ? parseInt(parts[1], 10) : defaultPageSize
      // Validate page size if validation array provided
      if (validPageSizes && !validPageSizes.includes(pageSize)) {
        pageSize = defaultPageSize
      }
      return { offset, pageSize }
    },
    // Accepted when either part parses (the other may fall back).
    accepts: (encoded) => {
      const [offset, pageSize] = encoded.split(' ')
      const pageSizeOk = !!pageSize && !isNaN(parseInt(pageSize, 10)) && (!validPageSizes || validPageSizes.includes(parseInt(pageSize, 10)))
      return !isNaN(parseInt(offset, 10)) || pageSizeOk
    },
  }
}

/**
 * Code mapping for enum values - maps full values to short codes for compact URLs.
 * Can be specified as:
 * - Array of [value, code] tuples: [['Rides', 'r'], ['Minutes', 'm']]
 * - Object mapping values to codes: { Rides: 'r', Minutes: 'm' }
 */
export type CodeMap<T extends string> = [T, string][] | Record<T, string>

function normalizeCodeMap<T extends string>(codeMap: CodeMap<T>): [T, string][] {
  if (Array.isArray(codeMap)) return codeMap
  return Object.entries(codeMap) as [T, string][]
}

/**
 * Single-value enum parameter with short code mapping.
 * Maps full enum values to abbreviated codes for compact URLs.
 * Omitted from URL when equal to default.
 *
 * @example
 * // ?y=r for "Rides", ?y=m for "Minutes", omitted for default "Rides"
 * codeParam('Rides', [['Rides', 'r'], ['Minutes', 'm']])
 * // or with object syntax:
 * codeParam('Rides', { Rides: 'r', Minutes: 'm' })
 */
export function codeParam<T extends string>(
  // `NoInfer`: `T` comes from `codeMap`'s keys, not just `init`'s literal.
  init: NoInfer<T>,
  codeMap: CodeMap<T>,
): Param<T> {
  const entries = normalizeCodeMap(codeMap)
  const valueToCode = new Map(entries)
  const codeToValue = new Map(entries.map(([v, c]) => [c, v]))

  return {
    encode: (value) => {
      if (value === init) return undefined
      return valueToCode.get(value) ?? value
    },
    decode: (encoded) => {
      if (encoded === undefined) return init
      return codeToValue.get(encoded) ?? init
    },
    accepts: (encoded) => codeToValue.has(encoded),
    encodeExplicit: (value) => valueToCode.get(value) ?? value,
  }
}

/** Options for `codesParam`. */
export interface CodesParamOptions<T extends string> {
  /** Delimiter between codes (default `''`: each code is one character). */
  separator?: string
  /** The selection the param omits from the URL (default: `allValues`). Compared as a set. */
  default?: readonly T[]
  /** Codes for sets of values, e.g. `{ e: ['saturday', 'sunday'] }`: written when every member is selected, read
   *  back as all of them. Groups must be disjoint, and their codes distinct from `codeMap`'s. */
  groups?: Record<string, readonly T[]>
}

/**
 * Multi-value parameter with short code mapping.
 * Maps full values to abbreviated codes for compact URLs.
 * Omitted from URL when the selection is the default (every value, unless `default` says otherwise).
 *
 * Selections are sets: decoding returns values in `allValues` order, and encoding writes them in that order, so a
 * selection has one URL whatever order it was made in.
 *
 * @param allValues - Every possible value, in canonical order
 * @param codeMap - Mapping from values to short codes
 * @param options - Separator string (default `''`, for the most compact URLs), or `CodesParamOptions`
 *
 * @example
 * // Regions: ?r=nj for NYC+JC, omitted for all three
 * codesParam(['NYC', 'JC', 'HOB'], { NYC: 'n', JC: 'j', HOB: 'h' })
 * // Day types: omitted for weekday+saturday+sunday, `e` for saturday+sunday (?d=weh: all four)
 * codesParam(DAY_TYPES, { weekday: 'w', saturday: 's', sunday: 'u', holiday: 'h' }, {
 *   default: ['weekday', 'saturday', 'sunday'],
 *   groups: { e: ['saturday', 'sunday'] },
 * })
 */
export function codesParam<T extends string>(
  allValues: readonly T[],
  codeMap: CodeMap<T>,
  options: string | CodesParamOptions<T> = {},
): Param<T[]> {
  const { separator = '', default: dflt = allValues, groups = {} } = typeof options === 'string' ? { separator: options } : options
  const entries = normalizeCodeMap(codeMap)
  const valueToCode = new Map(entries)
  const codeToValue = new Map(entries.map(([v, c]) => [c, v]))

  // Canonical order: `allValues`', then any other `codeMap` values.
  const rank = new Map<string, number>()
  for (const v of [...allValues, ...entries.map(([v]) => v)]) if (!rank.has(v)) rank.set(v, rank.size)
  const rankOf = (v: T) => rank.get(v) ?? rank.size
  const canonical = (values: Iterable<T>): T[] => [...new Set(values)].sort((a, b) => rankOf(a) - rankOf(b))

  const groupOf = new Map<T, string>()
  const groupMembers = new Map<string, T[]>()
  for (const [code, members] of Object.entries(groups)) {
    if (codeToValue.has(code)) throw new Error(`codesParam: group code "${code}" is also a value's code`)
    if (!separator && code.length !== 1) throw new Error(`codesParam: group code "${code}" must be one character (no separator)`)
    for (const m of members) {
      const other = groupOf.get(m)
      if (other !== undefined) throw new Error(`codesParam: "${m}" is in groups "${other}" and "${code}"`)
      groupOf.set(m, code)
    }
    groupMembers.set(code, canonical(members))
  }

  /** A non-empty value's selection; `undefined` when it has no known code. */
  const parsed = (encoded: string): T[] | undefined => {
    const codes = separator ? encoded.split(separator) : encoded.split('')
    const known = codes.filter(c => codeToValue.has(c) || groupMembers.has(c))
    if (!known.length) return undefined
    return canonical(known.flatMap(c => {
      const v = codeToValue.get(c)
      return v !== undefined ? [v] : groupMembers.get(c)!
    }))
  }

  const dfltSet = new Set(dflt)
  const isDefault = (values: readonly T[]) => {
    const set = new Set(values)
    return set.size === dfltSet.size && [...set].every(v => dfltSet.has(v))
  }

  const write = (values: readonly T[]): string => {
    const selected = canonical(values)
    const set = new Set(selected)
    const codes: string[] = []
    for (const v of selected) {
      const group = groupOf.get(v)
      const members = group === undefined ? undefined : groupMembers.get(group)!
      if (members && members.every(m => set.has(m))) {
        // The whole group: its code, in its first member's place.
        if (members[0] === v) codes.push(group!)
      } else {
        codes.push(valueToCode.get(v) ?? v)
      }
    }
    return codes.join(separator)
  }

  return {
    encode: (values) => isDefault(values) ? undefined : write(values),
    encodeExplicit: write,
    decode: (encoded) => {
      if (encoded === undefined) return canonical(dflt)
      if (encoded === '') return []
      // Unknown codes are dropped; a value with no known code falls back to the default.
      return parsed(encoded) ?? canonical(dflt)
    },
    accepts: (encoded) => encoded === '' || parsed(encoded) !== undefined,
  }
}
