import type { Param } from './types.js'

/**
 * `decode` and `accepts` for a param that parses its URL value, falling back to `fallback` when the value is empty or
 * `parse` returns `undefined`. Internal: keeps `accepts` in step with `decode`.
 */
export function parseOr<T>(fallback: T, parse: (raw: string) => T | undefined): Required<Pick<Param<T>, 'decode' | 'accepts'>> {
  return {
    decode: raw => (raw === undefined || raw === '' ? fallback : parse(raw) ?? fallback),
    accepts: raw => raw !== '' && parse(raw) !== undefined,
  }
}
