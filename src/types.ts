/**
 * Fundamental, framework-free value ↔ URL types.
 *
 * Kept in a dependency leaf (no imports) so every codec and the `core`
 * barrel can import them without forming a cycle.
 */

/**
 * Encodes a value to a URL query parameter string.
 * - undefined: parameter not present in URL
 * - "": valueless parameter (e.g., ?z)
 * - string: parameter with value (e.g., ?z=foo)
 */
export type Encoded = string | undefined

/**
 * A bidirectional converter between a typed value and its URL representation.
 */
export type Param<T> = {
  encode: (value: T) => Encoded
  decode: (encoded: Encoded) => T
  /**
   * Whether `decode` takes its value from this URL value, rather than falling back to the default because it can't
   * parse it. Optional; diagnostics and reflection use it to tell a malformed value (not accepted) from a stale one,
   * including the default written out explicitly (`?c=0` for `intParam(0)`). Without it, a value that decodes to
   * the default counts as malformed.
   */
  accepts?: (encoded: string) => boolean
  /**
   * `encode` without omitting the default: the URL form of any value, the default included (`'0'` for
   * `intParam(0)`'s 0). `undefined` for a value whose only form is absence (`boolParam`'s false). Optional;
   * reflection uses it to show an absent param's default as a URL value (`defaultRaw`). Round-trips through
   * `decode`, and `accepts` it.
   */
  encodeExplicit?: (value: T) => Encoded
}
