import { a as MultiEncoded, P as Param, M as MultiParam, L as LocationStrategy, l as ParamOwner, j as ParamRegistration, S as StrategyName } from './registry-CmjfrhNl.cjs';
export { E as Encoded, i as ParamDescribe, R as RegisterInput, k as RegistryState, _ as __resetRegistry, w as catalogueRegistrations, c as clearParams, u as describeParams, g as getDefaultStrategy, h as hashStrategy, v as liveRegistrations, e as multiFloatParam, d as multiIntParam, m as multiStringParam, n as notifyLocationChange, r as onRegistryChange, o as ownersOf, p as parseMultiParams, q as queryStrategy, t as registerParam, s as serializeMultiParams, b as setDefaultStrategy, f as strategyName } from './registry-CmjfrhNl.cjs';

/**
 * Framework-free URL-state store.
 *
 * This is the engine the React (`useUrlState` & friends) and Vue bindings are
 * both built on — it owns the parts that have nothing to do with a UI
 * framework:
 *
 * - a cached snapshot of the current strategy's params (`getUrlSnapshot`),
 * - the actual URL write (`writeParams`: build URL → `history` → `popstate`),
 * - a per-instance `UrlBinding` that holds the causality + debounce + pending
 *   bookkeeping for a set of keys, and selects the right value each render.
 *
 * No React/Vue import lives here; an adapter supplies an `onChange` callback
 * (React's force-update, Vue's `triggerRef`) and drives re-reads however its
 * framework prefers (`useSyncExternalStore`, `shallowRef` + `watch`, …).
 *
 * Everything works in the multi-value (`MultiEncoded`) domain so a single
 * implementation covers single- and multi-value params alike; single-value
 * params are adapted with `toMultiCodec`.
 */

/**
 * A value ↔ `MultiEncoded` converter. `MultiParam<T>` already is one; a
 * single-value `Param<T>` becomes one via {@link toMultiCodec}.
 */
type MultiCodec<T> = {
    encode: (value: T) => MultiEncoded;
    decode: (encoded: MultiEncoded) => T;
};
/** Convert single-value `Encoded` to `MultiEncoded`. */
declare function singleToMulti(encoded: string | undefined): MultiEncoded;
/** Convert `MultiEncoded` to single-value `Encoded` (first value, if any). */
declare function multiToSingle(multi: MultiEncoded): string | undefined;
/** Adapt a single-value `Param<T>` to a `MultiCodec<T>`. */
declare function toMultiCodec<T>(param: Param<T>): MultiCodec<T>;
/** A `MultiParam<T>` is already a `MultiCodec<T>`; returned as-is. */
declare function multiCodec<T>(param: MultiParam<T>): MultiCodec<T>;
/**
 * Current params for `strategy`, reusing the cached object if the raw URL
 * hasn't changed since the last call.
 */
declare function getUrlSnapshot(strategy: LocationStrategy): Record<string, MultiEncoded>;
/** Server-side snapshot (always empty). */
declare function getServerSnapshot(): Record<string, MultiEncoded>;
/** Options controlling how `UrlBinding` writes to the URL. */
interface WriteOptions {
    /** Use `pushState` (true) or `replaceState` (false, default). */
    push?: boolean;
}
/**
 * Apply `updates` (per key: a `MultiEncoded`; an empty array deletes the key)
 * to `strategy`'s params in a single history entry, then notify listeners
 * (React Router etc.) via a synthetic `popstate`.
 */
declare function writeParams(strategy: LocationStrategy, updates: Record<string, MultiEncoded>, options?: WriteOptions): void;
/**
 * Holds the stateful bookkeeping for one consumer (one React hook call / one
 * Vue setup) across a set of keys:
 *
 * - **causality** (`lastWritten`): after a write, keep returning the value we
 *   wrote until the URL catches up — avoids a lossy re-decode / snap-back with
 *   imprecise encodings.
 * - **debounce + pending**: while a debounced write is in flight, return the
 *   value we intend to write. The discard check is **per key**: an external
 *   write to a *different* key (e.g. the section spy's silent `?s=…`) must not
 *   drop this binding's pending value — only a change to one of *our* keys
 *   does.
 * - **decode memoization**: a stable decoded reference while a key's encoded
 *   value and codec are unchanged, so params whose `decode` returns fresh
 *   objects don't churn referential identity each render.
 *
 * The adapter sets the live codec map each render (`setCodecs`) and the write
 * options (`push`), creates/tears down the debounce timer when the debounce ms
 * changes (`setDebounce`), reads values with `read(snapshot)`, writes with
 * `write(values)`, and calls `dispose()` on unmount. `onChange` is invoked
 * only when the binding needs the adapter to re-render without a URL change
 * (i.e. to reflect a freshly-set pending value).
 */
declare class UrlBinding {
    private readonly strategy;
    private readonly onChange;
    private codecs;
    private push;
    private debounceMs;
    private debounced;
    private lastWritten;
    private pending;
    private decodeCache;
    constructor(strategy: LocationStrategy, onChange: () => void);
    /** Replace the live key → codec map (called each render; cheap). */
    setCodecs(codecs: Record<string, MultiCodec<any>>): void;
    /** Set the write method used by subsequent writes. */
    setPush(push: boolean): void;
    /**
     * Create/replace or tear down the debounce timer for `ms`. A no-op when `ms`
     * is unchanged. Call from an effect; returns nothing.
     */
    setDebounce(ms: number): void;
    private decode;
    /**
     * The decoded value for every owned key, given the live `snapshot`. May
     * discard a stale pending value (if one of our keys changed externally) as a
     * side-effect — matching the original hooks' render-time bookkeeping.
     */
    read(snapshot: Record<string, MultiEncoded>): Record<string, unknown>;
    /**
     * Write `values` (a partial map of owned keys). Batched into one history
     * entry; debounced if a debounce timer is active.
     */
    write(values: Record<string, unknown>): void;
    /** Cancel any in-flight debounced write. Call on unmount. */
    dispose(): void;
}

/**
 * Built-in parameter types with smart defaults and minimal encoding
 */

/**
 * Optional string parameter.
 * - undefined → not present
 * - empty string → ?key=
 * - non-empty → ?key=value
 */
declare function stringParam(init?: string): Param<string | undefined>;
/**
 * Required string parameter with default.
 * Omitted from URL when equal to default.
 */
declare function defStringParam(init: string): Param<string>;
/**
 * Boolean parameter.
 * - true → ?key (valueless)
 * - false → not present
 */
declare const boolParam: Param<boolean>;
/**
 * Integer parameter with default.
 * Omitted from URL when equal to default.
 */
declare function intParam(init: number): Param<number>;
/**
 * Optional integer parameter.
 * - null → not present
 * - number → ?key=123
 */
declare const optIntParam: Param<number | null>;
/**
 * Enum parameter with validation.
 * Omitted from URL when equal to default.
 * Invalid values fall back to default with console warning.
 */
declare function enumParam<T extends string>(init: T, values: readonly T[]): Param<T>;
/**
 * String array parameter with delimiter.
 * Omitted from URL when equal to default.
 * Empty array encodes as empty string (?key=)
 */
declare function stringsParam(init?: string[], delimiter?: string): Param<string[]>;
/**
 * Number array parameter.
 * Omitted from URL when equal to default.
 * Uses comma delimiter.
 */
declare function numberArrayParam(init?: number[]): Param<number[]>;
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
type Pagination = {
    offset: number;
    pageSize: number;
};
declare function paginationParam(defaultPageSize: number, validPageSizes?: readonly number[]): Param<Pagination>;
/**
 * Code mapping for enum values - maps full values to short codes for compact URLs.
 * Can be specified as:
 * - Array of [value, code] tuples: [['Rides', 'r'], ['Minutes', 'm']]
 * - Object mapping values to codes: { Rides: 'r', Minutes: 'm' }
 */
type CodeMap<T extends string> = [T, string][] | Record<T, string>;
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
declare function codeParam<T extends string>(init: NoInfer<T>, codeMap: CodeMap<T>): Param<T>;
/** Options for `codesParam`. */
interface CodesParamOptions<T extends string> {
    /** Delimiter between codes (default `''`: each code is one character). */
    separator?: string;
    /** The selection the param omits from the URL (default: `allValues`). Compared as a set. */
    default?: readonly T[];
    /** Codes for sets of values, e.g. `{ e: ['saturday', 'sunday'] }`: written when every member is selected, read
     *  back as all of them. Groups must be disjoint, and their codes distinct from `codeMap`'s. */
    groups?: Record<string, readonly T[]>;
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
declare function codesParam<T extends string>(allValues: readonly T[], codeMap: CodeMap<T>, options?: string | CodesParamOptions<T>): Param<T[]>;

/**
 * `flagPackParam`: collapse N boolean flags into one URL key. Each entry
 * in the spec is `<letter>: <default>`; the encoded value lists only the
 * letters whose current state differs from their default, in spec-declared
 * order. So `?_=` is omitted entirely when every flag is at its default.
 *
 * @example
 * ```ts
 * const flagsParam = flagPackParam({ Z: true, H: true, A: true })
 * const [flags, setFlags] = useUrlState('_', flagsParam)
 * // ?_=Z → { Z: false, H: true, A: true }
 * // ?_=ZA → { Z: false, H: true, A: false }  (declaration order)
 * // ?    → { Z: true,  H: true, A: true }    (all default)
 * ```
 *
 * Decode is lenient: out-of-order tokens (`?_=AZ`), duplicates (`?_=ZZ`),
 * and unknown letters all parse without throwing — they round-trip through
 * `cleanUrl({ stale: 'normalize' })` to the canonical spec-declared form.
 */

/** Spec describing a flag pack: `<letter>: <default value>` map. */
type FlagPackSpec = Record<string, boolean>;
/** Flag-record type derived from a {@link FlagPackSpec}. */
type FlagPackValues<S extends FlagPackSpec> = {
    [K in keyof S]: boolean;
};
/**
 * Create a {@link Param} that packs `spec`'s flags into one URL token.
 * Encode emits the letters whose current state differs from their default,
 * in declaration order. Decode parses the same format (lenient on order,
 * dupes, and unknown letters).
 */
declare function flagPackParam<S extends FlagPackSpec>(spec: S): Param<FlagPackValues<S>>;

/**
 * Base64 alphabet definitions and utilities
 *
 * Provides named presets for common base64 alphabets and validation.
 */
/**
 * Named alphabet presets
 */
declare const ALPHABETS: {
    /**
     * RFC 4648 base64url alphabet (default)
     * Standard URL-safe encoding, but NOT lexicographically sortable.
     */
    readonly rfc4648: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    /**
     * ASCII-ordered alphabet for lexicographic sortability
     * Encoded strings sort in the same order as their numeric values.
     * Uses URL-safe characters only (- and _).
     */
    readonly sortable: "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
};
/**
 * Preset alphabet names
 */
type AlphabetName = keyof typeof ALPHABETS;
/**
 * Alphabet specification: either a preset name or a 64-character string
 */
type Alphabet = AlphabetName | (string & {});
/**
 * Validate an alphabet string
 * @throws Error if alphabet is invalid
 */
declare function validateAlphabet(alphabet: string): void;
/**
 * Resolve an alphabet specification to a 64-character string
 * @param alphabet - Preset name or 64-character string
 * @returns The resolved alphabet string
 * @throws Error if alphabet is invalid
 */
declare function resolveAlphabet(alphabet: Alphabet): string;
/**
 * Create a reverse lookup map for decoding
 */
declare function createLookupMap(alphabet: string): Map<string, number>;

/**
 * Binary encoding utilities for compact URL parameters
 *
 * Provides base64url encoding for arbitrary binary data.
 * Use these to create compact URL representations of complex data structures.
 */

/**
 * URL-safe base64 alphabet (RFC 4648 base64url)
 * Uses - and _ instead of + and / for URL safety
 * @deprecated Use ALPHABETS.rfc4648 instead
 */
declare const BASE64_CHARS: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/**
 * Options for base64 encoding/decoding
 */
interface Base64Options {
    /**
     * Alphabet to use: preset name or 64-character string
     * @default 'rfc4648'
     */
    alphabet?: Alphabet;
}
/**
 * Encode a Uint8Array to base64 string
 * @param bytes - The bytes to encode
 * @param options - Encoding options (alphabet)
 */
declare function base64Encode(bytes: Uint8Array, options?: Base64Options): string;
/**
 * Decode a base64 string to Uint8Array
 * @param str - The base64 string to decode
 * @param options - Decoding options (alphabet)
 */
declare function base64Decode(str: string, options?: Base64Options): Uint8Array;
/**
 * Options for binary param creation
 */
interface BinaryParamOptions<T> {
    /**
     * Convert value to bytes
     */
    toBytes: (value: T) => Uint8Array;
    /**
     * Convert bytes to value
     */
    fromBytes: (bytes: Uint8Array) => T;
    /**
     * Alphabet to use: preset name or 64-character string
     * @default 'rfc4648'
     */
    alphabet?: Alphabet;
}

/**
 * Create a param that encodes/decodes via binary representation
 *
 * This is a mid-level helper for creating custom binary-encoded params.
 * You provide toBytes/fromBytes converters, and it handles the base64url encoding.
 *
 * @example
 * ```ts
 * // Custom binary encoding for a shape array
 * const shapesParam = binaryParam<Shape[]>({
 *   toBytes: (shapes) => encodeShapesToBytes(shapes),
 *   fromBytes: (bytes) => decodeBytesToShapes(bytes),
 * })
 *
 * // Use with useUrlState
 * const [shapes, setShapes] = useUrlState('s', shapesParam)
 * ```
 */
declare function binaryParam<T>(options: BinaryParamOptions<T>): Param<T | null>;
/**
 * Create a base64-encoded binary param
 * Shorthand for binaryParam
 */
declare function base64Param<T>(toBytes: (value: T) => Uint8Array, fromBytes: (bytes: Uint8Array) => T, alphabet?: Alphabet): Param<T | null>;
/**
 * Convert a 64-bit float to 8 bytes (IEEE 754 big-endian)
 */
declare function floatToBytes(value: number): Uint8Array;
/**
 * Convert 8 bytes to a 64-bit float (IEEE 754 big-endian)
 */
declare function bytesToFloat(bytes: Uint8Array): number;

/**
 * `datesParam`: a set of ISO dates in a URL, contracted to runs.
 *
 * The naive encoding of a week is 76 chars of mostly redundant digits
 * (`?c=2026-08-18,…,2026-08-24`); this says the same in 9
 * (`?c=260818-24`). Three compressions, in order of how much they buy:
 *
 * 1. **Runs contract.** Calendar-consecutive days collapse to `start-end`.
 *    A week costs one token regardless of its length — and a week is the
 *    common case.
 * 2. **Digits are inherited.** Each token drops the leading digits it
 *    shares with the one before it: `260731 0805 24-25` is Jul 31, Aug 5,
 *    Aug 24–25 of 2026. A token is 2 (day), 4 (month-day), 6 (2-digit
 *    year), or 8 digits (full year, escape hatch for outside 2000–2099).
 *    The first token is never abbreviated.
 * 3. **The separator is a space.** `URLSearchParams` writes it as `+` and
 *    reads it back as a space, so the URL bar shows `?c=260731+0805+24-25`
 *    with nothing escaped. Decode also accepts a literal `+`, in case
 *    something hands the raw query string over un-decoded.
 *
 * Canonical form is sorted ascending and deduped — a URL is a cache key
 * and a thing people diff by eye. Empty set ⇒ `undefined` (param absent).
 *
 * Decoding is deliberately lenient: an unparseable token is skipped, not
 * thrown. This is a hand-editable URL and a typo should cost one day's
 * state rather than white-screening the page.
 *
 * ## Half-open ranges
 *
 * Pass `latest` and/or `genesis` to make ranges that touch the domain's
 * ends drop that end from the URL:
 *
 * - `latest`: a run whose *end* matches it encodes as `start-` (trailing
 *   dash). `?c=260818-` = "Aug 18 through today", and "today" is resolved
 *   fresh on every decode — so the URL keeps meaning "through today" as
 *   the calendar moves.
 * - `genesis`: a run whose *start* matches it encodes as `-end` (leading
 *   dash). `?c=-260824` = "from the beginning of the domain through Aug
 *   24".
 *
 * Both accept a `string` (fixed) or a `() => string` (resolved lazily on
 * each encode/decode). Encoded strings written without a matching option
 * decode to nothing — a half-open token with no anchor is a lenient
 * skip, same as any other malformed token.
 *
 * Single-day selections that land on `latest` or `genesis` still encode
 * as a single date (`260826`), never as `260826-` or `-260826` — a
 * lone-dash suffix on a single day would just be noise.
 *
 * The 6-digit `YYMMDD` form is a Y2K-shaped decision: it hard-codes the
 * 21st century. Dates outside 2000–2099 fall back to the 8-digit form
 * (`19991231 21000101`) — that path is untested by daily use, so treat it
 * as the escape hatch it is.
 *
 * Values are ISO `YYYY-MM-DD` strings, not `Date`s: `Date` is a timestamp
 * and a selected *day* is not one — round-tripping through `Date` invites
 * exactly the local-vs-UTC bug this param exists to avoid. Consumers who
 * want `Date`s can map.
 */

/**
 * A fixed ISO date, or a `() => ISO date` that's resolved lazily on every
 * encode/decode. Use the callback form when the anchor should track
 * "now" — e.g. `latest: () => new Date().toISOString().slice(0, 10)`.
 */
type DateOrGetter = string | (() => string);
interface DatesParamOptions {
    /**
     * If set, a run whose end matches this date encodes as `start-`, and a
     * `D-` token on decode expands to a range ending here.
     */
    latest?: DateOrGetter;
    /**
     * If set, a run whose start matches this date encodes as `-end`, and a
     * `-D` token on decode expands to a range starting here.
     */
    genesis?: DateOrGetter;
}
/**
 * Encode a set of ISO dates. Sorted ascending, deduped, invalid entries
 * dropped. Empty result → `undefined` (param absent from the URL).
 *
 * With `options.latest` or `options.genesis`, runs whose end or start
 * matches contract to `start-` or `-end` respectively; the `latest` form
 * is preferred when both would apply. Single-day runs are never
 * half-open — a lone day at the boundary stays as its own date.
 */
declare function encodeDates(dates: readonly string[], options?: DatesParamOptions): string | undefined;
/**
 * Decode a `datesParam` string to an ascending, deduped array of ISO
 * dates. Malformed tokens (unparseable, invalid calendar date, backwards
 * range, half-open with no matching anchor) are skipped rather than
 * thrown. Accepts both `' '` and `'+'` as separators.
 */
declare function decodeDates(encoded: string | undefined, options?: DatesParamOptions): string[];
/**
 * `use-prms` `Param` for a set of ISO dates. See module docs for the
 * encoding.
 *
 * @example
 * ```ts
 * const [dates, setDates] = useUrlState('c', datesParam())
 * // ?c=260818-24 → ['2026-08-18', ..., '2026-08-24']
 *
 * // With half-open anchors:
 * const today = () => new Date().toISOString().slice(0, 10)
 * const [dates, setDates] = useUrlState('c', datesParam({ latest: today }))
 * // ?c=260818- → Aug 18 through today (resolved on every decode)
 * ```
 */
declare function datesParam(options?: DatesParamOptions): Param<string[]>;

/**
 * Float encoding utilities for compact URL parameters
 *
 * Provides IEEE 754 decomposition, fixed-point conversion, and bit-level packing
 * for encoding floats with configurable precision.
 */

/**
 * Decomposed IEEE 754 double-precision float
 */
interface Float {
    neg: boolean;
    exp: number;
    mant: bigint;
}
/**
 * Fixed-point representation with shared exponent
 */
interface FixedPoint {
    neg: boolean;
    exp: number;
    mant: bigint;
}
/**
 * Precision scheme for fixed-point encoding
 */
interface PrecisionScheme {
    expBits: number;
    mantBits: number;
}
/**
 * Predefined precision schemes for reference
 * Higher mantBits = more precision, larger URL
 */
declare const precisionSchemes: PrecisionScheme[];
/**
 * Resolve precision option to a PrecisionScheme
 * Accepts mantissa bits (number) or a full custom scheme
 */
declare function resolvePrecision(precision: number | PrecisionScheme | undefined): PrecisionScheme;
/**
 * Decompose an IEEE 754 double into sign, exponent, and mantissa
 */
declare function toFloat(x: number): Float;
/**
 * Reconstruct a number from decomposed IEEE 754 components
 */
declare function fromFloat({ neg, exp, mant }: Float): number;
/**
 * Convert a decomposed float to fixed-point with specified mantissa bits
 */
declare function toFixedPoint(f: Float, opts: {
    mantBits: number;
    exp?: number;
}): FixedPoint;
/**
 * Convert a fixed-point value back to decomposed float
 */
declare function fromFixedPoint(f: FixedPoint, mantBits: number): Float;
/**
 * Bit-level buffer for packing/unpacking arbitrary bit widths
 *
 * Use this for custom binary encodings. Pack data with encodeInt/encodeBigInt,
 * then convert to base64 for URL-safe strings.
 *
 * @example
 * ```ts
 * // Encoding
 * const buf = new BitBuffer()
 * buf.encodeInt(myEnum, 3)      // 3 bits for enum
 * buf.encodeInt(myCount, 8)     // 8 bits for count
 * buf.encodeBigInt(myId, 48)    // 48 bits for ID
 * const urlParam = buf.toBase64()
 *
 * // Decoding
 * const buf = BitBuffer.fromBase64(urlParam)
 * const myEnum = buf.decodeInt(3)
 * const myCount = buf.decodeInt(8)
 * const myId = buf.decodeBigInt(48)
 * ```
 */
declare class BitBuffer {
    buf: number[];
    byteOffset: number;
    bitOffset: number;
    end: number;
    constructor(numBytes?: number);
    get totalBitOffset(): number;
    seek(totalBitOffset: number): BitBuffer;
    /**
     * Encode an integer with specified bit width
     */
    encodeInt(n: number, numBits: number): BitBuffer;
    /**
     * Decode an integer with specified bit width
     */
    decodeInt(numBits: number): number;
    /**
     * Encode a bigint with specified bit width
     */
    encodeBigInt(n: bigint, numBits: number): BitBuffer;
    /**
     * Decode a bigint with specified bit width
     */
    decodeBigInt(numBits: number): bigint;
    /**
     * Encode an array of floats with shared exponent
     */
    encodeFixedPoints(vals: number[], { expBits, mantBits }: PrecisionScheme): BitBuffer;
    /**
     * Decode an array of floats with shared exponent
     */
    decodeFixedPoints(count: number, { expBits, mantBits }: PrecisionScheme): number[];
    /**
     * Get bytes as Uint8Array
     */
    toBytes(): Uint8Array;
    /**
     * Create from bytes
     */
    static fromBytes(bytes: Uint8Array): BitBuffer;
    /**
     * Convert buffer to URL-safe base64 string
     *
     * Encodes bits directly to base64 (6 bits per character) for maximum compactness.
     * This is more efficient than going through bytes when bit count isn't a multiple of 8.
     *
     * @param options - Base64 options (alphabet)
     */
    toBase64(options?: Base64Options): string;
    /**
     * Create a BitBuffer from a URL-safe base64 string
     *
     * Decodes base64 directly to bits (6 bits per character).
     *
     * @param str - The base64 string to decode
     * @param options - Base64 options (alphabet)
     */
    static fromBase64(str: string, options?: Base64Options): BitBuffer;
}

/**
 * Encoding mode for float params
 */
type FloatEncoding = 'string' | 'base64';
/**
 * Options for floatParam
 */
interface FloatParamOptions {
    /** Default value when param is missing */
    default?: number;
    /** Encoding mode: 'base64' (default) or 'string' */
    encoding?: FloatEncoding;
    /** For string encoding: number of decimal places */
    decimals?: number;
    /** For lossy base64: exponent bits (requires mant) */
    exp?: number;
    /** For lossy base64: mantissa bits (requires exp) */
    mant?: number;
    /** For lossy base64: string shorthand like '5+22' (exp+mant) */
    precision?: string;
    /** For base64: alphabet preset or 64-char string */
    alphabet?: Alphabet;
}
/**
 * Create a float param with configurable encoding
 *
 * @example
 * ```ts
 * // Lossless base64 (default) - 11 chars, exact
 * const f = floatParam(0)
 * const f = floatParam({ default: 0 })
 * const f = floatParam({ default: 0, encoding: 'base64' })
 *
 * // Lossy base64 - fewer chars, approximate
 * const f = floatParam({ default: 0, encoding: 'base64', exp: 5, mant: 22 })
 * const f = floatParam({ default: 0, encoding: 'base64', precision: '5+22' })
 *
 * // String encoding - full precision toString()
 * const f = floatParam({ default: 0, encoding: 'string' })
 *
 * // Truncated string - fixed decimal places
 * const f = floatParam({ default: 0, encoding: 'string', decimals: 6 })
 * ```
 */
declare function floatParam(optsOrDefault?: number | FloatParamOptions): Param<number>;
/**
 * Create an optional float param with configurable encoding
 *
 * Like `floatParam` but absent → `null` instead of a default number.
 * `null` encodes as absent (removed from URL); any number (including 0) encodes normally.
 *
 * @example
 * ```ts
 * // Lossless base64 (default)
 * const f = optFloatParam()
 *
 * // Lossy base64
 * const f = optFloatParam({ encoding: 'base64', exp: 5, mant: 22 })
 *
 * // String encoding with fixed decimals
 * const f = optFloatParam({ encoding: 'string', decimals: 2 })
 *
 * // Full precision string
 * const f = optFloatParam({ encoding: 'string' })
 * ```
 */
declare function optFloatParam(opts?: Omit<FloatParamOptions, 'default'>): Param<number | null>;
/**
 * Convenience wrapper for base64 float encoding
 *
 * @example
 * ```ts
 * base64FloatParam(0)                    // lossless
 * base64FloatParam({ exp: 5, mant: 22 }) // lossy
 * ```
 */
declare function base64FloatParam(optsOrDefault?: number | Omit<FloatParamOptions, 'encoding' | 'decimals'>): Param<number>;
/**
 * 2D point type
 */
interface Point {
    x: number;
    y: number;
}
/**
 * Options for point param
 */
interface PointParamOptions {
    /** Encoding mode */
    encoding?: FloatEncoding;
    /** For string encoding: decimal places */
    decimals?: number;
    /** For binary encoding: mantissa bits (8-52) or custom scheme. Default: 22 bits */
    precision?: number | PrecisionScheme;
    /** Default point when param is missing */
    default?: Point;
    /** For base64: alphabet preset or 64-char string */
    alphabet?: Alphabet;
}
/**
 * Create a param for encoding a 2D point
 *
 * String mode: "x,y" with truncated decimals
 * Binary mode: packed fixed-point with shared exponent
 *
 * @example
 * ```ts
 * // String encoding
 * const posParam = pointParam({ encoding: 'string', decimals: 2 })
 * posParam.encode({ x: 1.234, y: 5.678 }) // "1.23 5.68"
 *
 * // Binary encoding (more compact)
 * const posParam = pointParam({ encoding: 'base64', precision: 22 })
 * posParam.encode({ x: 1.234, y: 5.678 }) // compact base64
 * ```
 */
declare function pointParam(opts?: PointParamOptions): Param<Point | null>;
/**
 * Encode a float to string and base64 representations for comparison
 *
 * Utility for demo/debugging to show encoding modes
 */
declare function encodeFloatAllModes(value: number, opts?: {
    decimals?: number;
    precision?: number | PrecisionScheme;
}): {
    string: string;
    base64: string;
    bits: number;
};
/**
 * Encode a point to string and base64 representations for comparison
 */
declare function encodePointAllModes(point: Point, opts?: {
    decimals?: number;
    precision?: number | PrecisionScheme;
}): {
    string: string;
    base64: string;
    bits: number;
};
/**
 * Lat/lng/zoom (+ optional pitch/bearing) for map views
 */
interface LLZ {
    lat: number;
    lng: number;
    zoom: number;
    pitch?: number;
    bearing?: number;
}
/**
 * Options for llzParam
 */
interface LLZParamOptions {
    /** Default value when param is missing */
    default: LLZ;
    /** Decimal places for lat/lng (default: 4, ≈11m precision) */
    latLngDecimals?: number;
    /** Decimal places for zoom (default: 2) */
    zoomDecimals?: number;
    /** Decimal places for pitch (default: 0) */
    pitchDecimals?: number;
    /** Decimal places for bearing (default: 0) */
    bearingDecimals?: number;
    /** Field delimiter for non-signDelim mode. Default: `'_'` (URL-safe in
     *  both query and hash params). Ignored when `signDelim` is true. */
    delimiter?: string;
    /** "Sign-as-delimiter" mode (default: `true`): `' '` (URL-encodes to `+`)
     *  between non-negative numbers, no delimiter before negative numbers
     *  (the `-` itself separates). Reads naturally for signed coords:
     *  `40.7400 -74.0120 11.80 0 0` (URL: `40.7400+-74.0120+11.80+0+0`). On
     *  decode, any of `[ +\-_,]` (and other non-numeric chars) act as
     *  separators, so URLs in older delimited formats still parse — encode
     *  re-emits in the current format, auto-migrating in-place. */
    signDelim?: boolean;
}
/**
 * Create a param for encoding map view state (lat/lng/zoom, optional
 * pitch/bearing). Pitch/bearing are included in the encoding only when
 * present in the default value.
 *
 * @example
 * ```ts
 * const [view, setView] = useUrlState('ll', llzParam({
 *   default: { lat: 40.74, lng: -74.012, zoom: 11.8 },
 * }))
 * // URL: ?ll=40.7400+-74.0120+11.80   (signDelim default; literal ` `=`+`)
 *
 * // With pitch and bearing
 * const [view, setView] = useUrlState('ll', llzParam({
 *   default: { lat: 40.74, lng: -74.012, zoom: 11.8, pitch: 0, bearing: 0 },
 * }))
 * // URL: ?ll=40.7400+-74.0120+11.80+0+0
 * ```
 */
declare function llzParam(opts: LLZParamOptions): Param<LLZ>;
/**
 * deck.gl / MapLibre ViewState (latitude/longitude field names, full camera).
 *
 * Distinct from `LLZ`: deck.gl convention uses `latitude`/`longitude`
 * (full names, not abbreviations) and treats pitch/bearing as required.
 */
interface ViewState {
    latitude: number;
    longitude: number;
    zoom: number;
    pitch: number;
    bearing: number;
}
interface ViewStateParamOptions {
    /** Default value. When `null`, a missing param decodes as `null` (useful
     *  for "user has not overridden the auto-fit" semantics). When a
     *  `ViewState` is provided, missing/garbage decodes as that value. */
    default: ViewState | null;
    /** Decimal places for lat/lng (default: 4, ≈11m precision) */
    latLngDecimals?: number;
    /** Decimal places for zoom (default: 2) */
    zoomDecimals?: number;
    /** Decimal places for pitch (default: 0) */
    pitchDecimals?: number;
    /** Decimal places for bearing (default: 0) */
    bearingDecimals?: number;
    /** Field delimiter for non-signDelim mode. Default: `'_'`. Ignored when
     *  `signDelim` is true. */
    delimiter?: string;
    /** Sign-as-delimiter mode (default: `true`). See `llzParam` docstring. */
    signDelim?: boolean;
    /** Pitch fallback when decoding a string with only 3 fields (lat/lng/zoom).
     *  Default: 0. Common alternate: 45 (matches the deck.gl 3D-tilt convention
     *  some projects bake in). Only used when `default` is null. */
    pitchFallback?: number;
    /** Bearing fallback when decoding lat/lng/zoom-only strings. Default: 0. */
    bearingFallback?: number;
}
/**
 * Camera-state URL param using deck.gl ViewState field names. Supports a
 * nullable default (returns `null` when the URL param is absent, distinct
 * from "decode to default").
 *
 * @example
 * ```ts
 * const [view, setView] = useUrlState('llz', viewStateParam({
 *   default: null,
 * }))
 * // view is `ViewState | null` — null means "no user override, use auto-fit"
 * ```
 */
declare function viewStateParam(opts: ViewStateParamOptions): Param<ViewState | null>;
/**
 * Bounding box (sw, ne corners as lat/lng pairs).
 */
interface BBox {
    sw: {
        lat: number;
        lng: number;
    };
    ne: {
        lat: number;
        lng: number;
    };
}
interface BBoxParamOptions {
    /** Default value when param is missing */
    default: BBox;
    /** Decimal places for lat/lng (default: 4, ≈11m precision) */
    latLngDecimals?: number;
    /** Field delimiter for non-signDelim mode. Default: `'_'`. Ignored when
     *  `signDelim` is true. */
    delimiter?: string;
    /** Sign-as-delimiter mode (default: `true`). See `llzParam` docstring. */
    signDelim?: boolean;
}
/**
 * Bounding-box URL param (sw.lat, sw.lng, ne.lat, ne.lng).
 *
 * Useful for sharing a region independent of camera state. When the camera
 * (`llzParam`) is what you want, use that; bbox is for "look at this area
 * regardless of how my window is shaped."
 *
 * @example
 * ```ts
 * const [bb, setBB] = useUrlState('bb', bboxParam({
 *   default: { sw: { lat: 40.7, lng: -74.1 }, ne: { lat: 40.8, lng: -74.0 } },
 * }))
 * // URL: ?bb=40.7000-74.1000+40.8000-74.0000   (signDelim default)
 * ```
 */
declare function bboxParam(opts: BBoxParamOptions): Param<BBox>;

/**
 * Generic primitive for URL params that pack a heterogeneous tuple of
 * numbers (each with its own encoding — fixed decimals, significant figures,
 * or integer truncation) into a single delimited string. Subsumes the
 * pattern used by `llzParam`, `bboxParam`, `viewStateParam`, and similar
 * factories.
 */

/**
 * Encoding for a single number field within a tuple. Exactly one of
 * `decimals`, `sigfigs`, or `int` should be set.
 */
type NumberFieldEncoding = {
    decimals: number;
    sigfigs?: undefined;
    int?: undefined;
} | {
    sigfigs: number;
    decimals?: undefined;
    int?: undefined;
} | {
    int: true;
    decimals?: undefined;
    sigfigs?: undefined;
};
/**
 * Recursive type extracting dotted paths to `number`-valued leaves of `T`.
 *
 * @example
 * type P = NumberPath<{ x: number; nested: { lat: number; name: string } }>
 * // P = 'x' | 'nested.lat'  (note: 'nested.name' excluded since string)
 */
type NumberPath<T> = NumberPathRec<T, ''>;
type NumberPathRec<T, P extends string> = NonNullable<T> extends number ? P extends '' ? never : P : NonNullable<T> extends object ? {
    [K in keyof NonNullable<T> & string]: NumberPathRec<NonNullable<T>[K], P extends '' ? K : `${P}.${K}`>;
}[keyof NonNullable<T> & string] : never;
/** A field declaration: where in `T` the number lives, and how to format it. */
type NumberTupleField<T> = NumberFieldEncoding & {
    path: NumberPath<T>;
};
interface NumberTupleParamOptions<T extends object> {
    /** Default value. Returned (cloned) when decoding missing/empty input.
     *  Also used per-field as fallback for any field whose part is missing or
     *  unparseable. */
    default: T;
    /** Field declarations, in tuple order. */
    fields: NumberTupleField<T>[];
    /** Field delimiter for non-signDelim mode. Default: `'_'`. Ignored when
     *  `signDelim` is true. */
    delimiter?: string;
    /** "Sign-as-delimiter" mode (default: `true`): a space (URL-encodes to
     *  `+`) between non-negative parts, no delimiter before negative parts
     *  (the `-` itself separates). Reads more naturally for signed
     *  coordinates: `40.74 -74.01 11.8`. On decode, any of `[ +\-_,]` (and
     *  other non-numeric chars) acts as a separator, so URLs in any prior
     *  delimited format still parse correctly — encode then re-emits in the
     *  current format, effectively auto-migrating in-place. */
    signDelim?: boolean;
    /** When false, `encode` always emits (never returns undefined even if the
     *  value matches `default`). Default: true. Useful for nullable wrappers
     *  where a synthetic default is used only for per-field fallback. */
    omitDefault?: boolean;
}
/**
 * Format a list of numeric parts into a single string, using either a fixed
 * delimiter or the signed-delim convention. Exposed for advanced reuse
 * (e.g. building custom tuple-style encodings on top).
 */
declare function formatSignedParts(parts: string[], delimiter: string, signDelim: boolean): string;
/**
 * Split an encoded string into numeric parts. In `signDelim` mode, matches
 * any signed-decimal substrings (so `[ +\-_]` all act as separators, with
 * `-` retained as part of the next number). Otherwise splits on the literal
 * delimiter.
 */
declare function parseSignedParts(s: string, delimiter: string, signDelim: boolean): string[];
/**
 * Create a `Param<T>` that encodes a tuple of numbers (each at a typed path
 * within `T`) into a single delimited string.
 *
 * @example Flat shape, mixed encodings
 * ```ts
 * const p = numberTupleParam<{ lat: number; lng: number; count: number }>({
 *   default: { lat: 0, lng: 0, count: 0 },
 *   fields: [
 *     { path: 'lat', decimals: 4 },
 *     { path: 'lng', decimals: 4 },
 *     { path: 'count', int: true },
 *   ],
 * })
 * // signDelim defaults to true → e.g. `40.7400 -74.0120 5`
 * ```
 *
 * @example Nested shape (TS validates dotted paths)
 * ```ts
 * type BBox = { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } }
 * const p = numberTupleParam<BBox>({
 *   default: { sw: { lat: 0, lng: 0 }, ne: { lat: 0, lng: 0 } },
 *   fields: [
 *     { path: 'sw.lat', decimals: 4 },
 *     { path: 'sw.lng', decimals: 4 },
 *     { path: 'ne.lat', decimals: 4 },
 *     { path: 'ne.lng', decimals: 4 },
 *   ],
 * })
 * ```
 */
declare function numberTupleParam<T extends object>(opts: NumberTupleParamOptions<T>): Param<T>;

/**
 * `tagFilterParam`: tri-state tag filter (in / out / off) with per-tag
 * defaults. URL encoding uses sign-prefix tokens — `'in'` bare, `'out'`
 * `-`-prefixed, `'off'` `~`-prefixed — joined by spaces (which
 * `URLSearchParams` encodes as `+`). Mirrors the sign-as-delim convention
 * `numberTupleParam` uses for signed numbers.
 *
 * Only *overrides* of per-tag defaults are encoded, so clean URLs stay
 * clean. Decoding is lenient: redundant entries that match the default
 * (or unknown tags) round-trip cleanly through `cleanUrl({ stale:
 * 'normalize' })`, but `decode` itself preserves them so callers can
 * detect/log non-canonical input via the diagnostics layer.
 */

/**
 * Per-tag filter state.
 * - `'in'`: items must have this tag
 * - `'out'`: items must NOT have this tag
 * - `'off'`: no constraint (only ever stored as an *override* of a
 *           non-`off` default — see {@link cycleTagFilter})
 */
type TagState = 'in' | 'out' | 'off';
/**
 * Overrides-only map of tag → state. A tag absent from the Map is
 * implicitly at its per-tag default (see {@link TagDefaults}). Using a
 * `Map` (rather than `Record`) preserves insertion order, which keeps
 * URLs stable across user interactions.
 */
type TagFilters<T extends string = string> = Map<T, TagState>;
/**
 * Per-tag default state. Tags absent here implicitly default to `'off'`.
 */
type TagDefaults<T extends string = string> = Partial<Record<T, TagState>>;
/**
 * Token prefixes used in the URL encoding. Each must be distinct; `out`
 * and `off` must be non-empty (the `in` prefix may be empty so bare tags
 * read as `in`).
 */
interface TagPrefixes {
    /** Default: `''` (bare). */
    in?: string;
    /** Default: `'-'`. */
    out?: string;
    /** Default: `'~'`. */
    off?: string;
}
interface TagFilterParamOptions<T extends string> {
    /** Per-tag defaults. Tags not listed default to `'off'`. */
    defaults?: TagDefaults<T>;
    /** Override the default URL prefixes. */
    prefixes?: TagPrefixes;
}
/** Default cycle order used by {@link cycleTagFilter} when no explicit
 *  `cycle` is provided: `in → out → off → in`. */
declare const DEFAULT_TAG_CYCLE: readonly TagState[];
/**
 * Effective state for `tag`: the override if present in `filters`,
 * otherwise the per-tag default.
 */
declare function effectiveTagState<T extends string>(filters: TagFilters<T>, tag: T, defaults?: TagDefaults<T>): TagState;
/**
 * Apply the (overrides + defaults) tag filter to an item's tags.
 * Returns true iff every constrained tag's `in`/`out` rule is satisfied
 * (`off` tags impose no constraint). Iterates the union of `filters`
 * keys and `defaults` keys — both can carry constraints.
 */
declare function runPassesTagFilters<T extends string>(itemTags: readonly T[], filters: TagFilters<T>, defaults?: TagDefaults<T>): boolean;
/**
 * Advance `tag` one step around `cycle` (default `in → out → off → in`).
 * If the resulting state matches the tag's default, the entry is
 * *removed* from the Map (so the URL stays minimal). Returns a fresh
 * `Map`; never mutates the input.
 */
declare function cycleTagFilter<T extends string>(filters: TagFilters<T>, tag: T, defaults?: TagDefaults<T>, cycle?: readonly TagState[]): TagFilters<T>;
/**
 * Create a {@link Param} for tri-state tag filters. See module docs.
 *
 * @example
 * ```ts
 * type RunTag = 'CE' | 'EMD' | 'bunk'
 * const [filters, setFilters] = useUrlState(
 *   'tags',
 *   tagFilterParam<RunTag>({ defaults: { bunk: 'out' } }),
 * )
 * // ?tags=CE+~bunk → Map([['CE', 'in'], ['bunk', 'off']])
 * ```
 */
declare function tagFilterParam<T extends string>(options?: TagFilterParamOptions<T>): Param<TagFilters<T>>;

/**
 * A list's order in the URL: the permutation's index among all orders of a
 * canonical list, in base 64 (`?o=1C` for 5 items; 20 items take at most 11
 * characters), or its leading items' one-character codes (`?o=qb`).
 */

/**
 * `order`'s index among the orders of `canonical` (completed as `permutationParam` does: unknown items dropped,
 * missing ones appended in canonical order). The canonical order is 0.
 *
 * Numbered so that appending to `canonical` keeps every index's meaning, with the new items last: the order is
 * built by inserting `canonical`'s items one by one, item `j` going `qⱼ ∈ [0, j]` slots from the end, and the index
 * is `Σ qⱼ·j!`.
 */
declare function permutationIndex<T>(order: readonly T[], canonical: readonly T[]): bigint;
/** The order of `canonical` at `index` (`permutationIndex`'s inverse); `null` past the last (`index ≥ n!`). */
declare function permutationAt<T>(index: bigint, canonical: readonly T[]): T[] | null;
interface PermutationParamOptions<T> {
    /** The order the param omits from the URL (and decodes absence to). */
    default?: readonly T[];
    /** Digits of the index (default: base 64, digits first, so indexes under 10 read as numbers). */
    alphabet?: Alphabet;
    /**
     * Write the order as its items' codes instead of its index: one character each, from `0-9A-Za-z-_`,
     * as `[item, code]` pairs or (for string items) a record. Only the leading items are written; the rest
     * follow in canonical order (`?o=qb` is Queens, Brooklyn, then the others).
     */
    codes?: [T, string][] | (T extends string ? Record<T, string> : never);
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
declare function permutationParam<T>(canonical: readonly T[]): Param<T[] | null>;
declare function permutationParam<T>(canonical: readonly T[], options: PermutationParamOptions<T> & {
    default: readonly T[];
}): Param<T[]>;
declare function permutationParam<T>(canonical: readonly T[], options?: PermutationParamOptions<T>): Param<T[] | null>;

/**
 * Structured reporting on the state of the URL relative to a declared param
 * spec, plus an imperative cleanup helper. Decoupled by design: `inspectUrl`
 * is pure (no side effects); `cleanUrl` mutates the URL but never on its own
 * — callers opt in via policy. Together they let apps observe and (separately)
 * normalize URL state without conflating the two concerns.
 */

/**
 * Per-key diagnostic for a declared parameter.
 *
 * - `absent`: key not present in URL
 * - `canonical`: URL value round-trips identically (encode(decode(raw)) === raw)
 * - `stale`: URL parses cleanly but is in a non-canonical format — re-emitting would change the URL. With
 *   `canonical: undefined`, the value is the default written out (normalizing removes it).
 * - `malformed`: the param can't parse the URL value — decode fell back to the default (see `classifyParam`)
 */
type ParamDiagnostic = {
    state: 'absent';
} | {
    state: 'canonical';
    raw: string;
} | {
    state: 'stale';
    raw: string;
    canonical: string | undefined;
} | {
    state: 'malformed';
    raw: string;
    canonical: string | undefined;
};
/** A keyed pointer to a non-canonical URL value plus its canonical form. */
interface KeyedDiagnostic {
    key: string;
    raw: string;
    /** What encode(decode(raw)) produced — the form the URL would take after normalization. `undefined` means the key would be stripped. */
    canonical: string | undefined;
}
/**
 * Structured report on the URL's relationship to a declared param spec.
 */
interface UrlDiagnostics {
    /** Keys present in the URL but not declared (and not declared-deprecated). */
    unrecognized: string[];
    /** Subset of declared-deprecated keys present in the URL. */
    deprecated: string[];
    /** Declared keys whose URL value is garbage. */
    malformed: KeyedDiagnostic[];
    /** Declared keys whose URL value parses but is non-canonical. */
    stale: KeyedDiagnostic[];
}
/** Record of declared params. */
type Params = Record<string, Param<any>>;
/** Map a params record `P` to the corresponding decoded-value record. */
type ParamValues<P extends Params> = {
    [K in keyof P]: P[K] extends Param<infer T> ? T : never;
};
/**
 * Function form of a deprecated entry: receives the old raw URL value,
 * returns a partial record from declared param keys to the new typed values.
 * `cleanUrl` encodes each via `params[k].encode(v)`.
 */
type DeprecatedMigration<P extends Params = Params> = (raw: string) => Partial<ParamValues<P>>;
/**
 * Declaration of which URL keys are deprecated:
 * - `string[]`: drop these keys.
 * - `Record<string, null | DeprecatedMigration<P>>`: `null` drops; a function
 *   migrates the old value to new typed param values, then drops the old key.
 */
type DeprecatedSpec<P extends Params = Params> = readonly string[] | {
    [key: string]: null | DeprecatedMigration<P>;
};
/** Info fired to `onDeprecated` for each deprecated key found in the URL. */
interface DeprecatedInfo {
    key: string;
    raw: string;
    /** Present only if a migration function ran for this key. */
    migrated?: Partial<ParamValues<Params>>;
}
/** Options accepted by `inspectUrl`. */
interface InspectUrlOptions<P extends Params = Params> {
    deprecated?: DeprecatedSpec<P>;
}
/**
 * Round-trip classify a single param's URL value. Pure helper; usable
 * outside React.
 *
 * A value that doesn't round-trip is `malformed` when the param can't parse
 * it (`decode` fell back to the default), else `stale`. A param with
 * `accepts` says which; without it, a value that decodes to the default
 * counts as malformed. So `?c=0` for `intParam(0)`, the default written out,
 * is stale with `canonical: undefined` (normalizing drops it), where a param
 * without `accepts` reports it malformed (resetting drops it too).
 */
declare function classifyParam<T>(param: Param<T>, raw: string | undefined): ParamDiagnostic;
/**
 * Inspect the current URL relative to a declared param spec. Pure — does
 * not mutate the URL.
 */
declare function inspectUrl<P extends Params>(params: P, options?: InspectUrlOptions<P>, strategy?: LocationStrategy): UrlDiagnostics;
/**
 * Policy for `cleanUrl`. Each axis is independent; defaults are conservative
 * (`'keep'` everywhere — `cleanUrl` is a no-op until the caller opts in).
 */
interface CleanUrlPolicy<P extends Params = Params> {
    /** What to do with unrecognized keys. Default: `'keep'`. */
    unrecognized?: 'keep' | 'strip';
    /** What to do with malformed values. `'reset'` re-emits canonical (stripping the key when canonical is `undefined`). Default: `'keep'`. */
    malformed?: 'keep' | 'reset';
    /** What to do with stale values. `'normalize'` re-emits canonical. Default: `'keep'`. */
    stale?: 'keep' | 'normalize';
    /**
     * Named keys to strip (optionally migrating first). See `DeprecatedSpec`.
     * Independent of `unrecognized`.
     */
    deprecated?: DeprecatedSpec<P>;
    /**
     * Fires once per deprecated key actually present in the URL. Default:
     * `console.warn` with a structured message. Pass `null` to silence.
     */
    onDeprecated?: ((info: DeprecatedInfo) => void) | null;
}
/**
 * Apply a cleanup policy to the current URL in-place (via
 * `history.replaceState`). Returns the diagnostics observed (so the caller
 * can log/notify based on what was acted on).
 *
 * Calling with the default policy (`{}`) returns diagnostics without
 * touching the URL — equivalent to `inspectUrl`.
 */
declare function cleanUrl<P extends Params>(params: P, policy?: CleanUrlPolicy<P>, strategy?: LocationStrategy): UrlDiagnostics;

/**
 * Reflection, the pure read side of the {@link registry}: what each
 * registered param means and how the current URL maps onto it. The React
 * hook over it is `useParamReflection` (`reflection.ts`).
 *
 * Loading this module also publishes {@link ReflectionHandle} at
 * `globalThis[Symbol.for('use-prms.reflection')]`, so a toolkit (e.g. use-kbd)
 * can surface an app's params without importing use-prms.
 */

/** A URL key more than one owner registers: they all read and write its one value. */
interface ParamConflict {
    key: string;
    /** Every owner registering `key`; `null` is the app (a registration with no `owner`). */
    owners: ParamOwner[];
}
/** A registered param plus its live classification against the current URL. */
interface ParamReflection extends ParamRegistration {
    /** For an alias entry, which of `keys` the URL currently carries. */
    liveKey?: string;
    /** Classification of the URL value (as `classifyParam` / `UrlDiagnostics`). */
    state: 'absent' | 'canonical' | 'stale' | 'malformed';
    /** What the URL has (joined, for multi-value). */
    raw?: string;
    /** What it would normalize to, when `stale`/`malformed` (none: the key would be removed). */
    canonical?: string;
    /** The decoded value. */
    value: unknown;
    /**
     * Whether `value` is the param's default: absent, fallen back to (`malformed`), or written out explicitly
     * (`stale` with no `canonical`: a redundant default, which normalizing removes).
     */
    atDefault: boolean;
    /** `values[raw]`: the label of the URL's value, when the param has one. */
    valueLabel?: string;
    /** For a multi param with `values`: each URL value's label (`undefined` where it has none). */
    valueLabels?: (string | undefined)[];
    /**
     * The default's URL form, to show what an absent param means: `defaultEncoded`, else
     * `param.encodeExplicit(default)` (`'0'` for `intParam(0)`). Single-value params only.
     */
    defaultRaw?: string;
    /** `values[defaultRaw]`: the default's label, when the param has one. */
    defaultLabel?: string;
    /**
     * The param's URL keys that another owner also registers (live, or via `describeParams`).
     * Absent when there are none.
     */
    conflicts?: ParamConflict[];
}
/** A URL key nothing registered, with its raw value. */
interface UnknownParam {
    key: string;
    raw: string;
}
interface ReflectOptions {
    /** Which strategy's params to reflect. Defaults to the active default. */
    strategy?: StrategyName;
}
/**
 * Every registered param for a strategy, each with its live classification.
 * A live hook and a `describeParams` catalogue entry for the same key merge
 * (the live entry wins; the catalogue fills in metadata it lacks).
 */
declare function reflectParams(opts?: ReflectOptions): ParamReflection[];
/** The URL's keys nothing registered (query or catalogue), with raw values. */
declare function reflectUnknown(opts?: ReflectOptions): UnknownParam[];
/** Subscribe to registry mutations and URL navigations. */
declare function onReflectionChange(cb: () => void): () => void;
/**
 * What `globalThis[Symbol.for('use-prms.reflection')]` holds. The first copy
 * of use-prms to load publishes it and later copies leave it be; all copies
 * share one registry, so any copy's handle sees every param.
 *
 * A reader should pass `strategy` (`'query'` and/or `'hash'`): the default is
 * the publishing copy's default strategy, which may not be the app's.
 */
interface ReflectionHandle {
    version: 1;
    reflectParams: typeof reflectParams;
    reflectUnknown: typeof reflectUnknown;
    onReflectionChange: typeof onReflectionChange;
}
/** The `globalThis` key of the {@link ReflectionHandle}. */
declare const REFLECTION_HANDLE_KEY: symbol;

/**
 * `use-prms/core` — the framework-free surface.
 *
 * Everything here is pure (no React, no Vue): the value ↔ URL codecs, the
 * location strategies, multi-value parsing, the reflection registry, URL
 * diagnostics, and the `UrlStateStore` that the React and Vue bindings are
 * both built on. A Cloudflare Worker (or any non-DOM consumer) can import
 * from here to parse / canonicalize a URL's params without pulling in a UI
 * framework.
 *
 * The React entry (`use-prms`) and `use-prms/vue` both re-export this.
 */

/**
 * Serialize single-value query parameters to a URL query string.
 * Uses URLSearchParams for proper form-urlencoded format (space → +), but
 * writes `,` `:` `/` `@` as is.
 * Handles valueless params (empty string → ?key without =) manually.
 *
 * @deprecated For multi-value support, use serializeMultiParams instead
 */
declare function serializeParams(params: Record<string, string | undefined>): string;
/**
 * Parse query parameters from a URL string or URLSearchParams.
 * Note: URLSearchParams treats ?z and ?z= identically (both as empty string).
 * Note: For repeated params, only the first value is returned.
 *
 * @deprecated For multi-value support, use parseMultiParams instead
 */
declare function parseParams(source: string | URLSearchParams): Record<string, string | undefined>;
/**
 * Get current URL query parameters (browser only).
 */
declare function getCurrentParams(): Record<string, string | undefined>;
/**
 * Update the URL without reloading (browser only).
 * @param params - New query parameters
 * @param push - Use pushState (true) or replaceState (false)
 */
declare function updateUrl(params: Record<string, string | undefined>, push?: boolean): void;

export { ALPHABETS, type Alphabet, type AlphabetName, BASE64_CHARS, type BBox, type BBoxParamOptions, type Base64Options, type BinaryParamOptions, BitBuffer, type CleanUrlPolicy, type CodeMap, type CodesParamOptions, DEFAULT_TAG_CYCLE, type DateOrGetter, type DatesParamOptions, type DeprecatedInfo, type DeprecatedMigration, type DeprecatedSpec, type FixedPoint, type FlagPackSpec, type FlagPackValues, type Float, type FloatEncoding, type FloatParamOptions, type InspectUrlOptions, type KeyedDiagnostic, type LLZ, type LLZParamOptions, LocationStrategy, type MultiCodec, MultiEncoded, MultiParam, type NumberFieldEncoding, type NumberPath, type NumberTupleField, type NumberTupleParamOptions, precisionSchemes as PRECISION_SCHEMES, type Pagination, Param, type ParamConflict, type ParamDiagnostic, ParamOwner, type ParamReflection, ParamRegistration, type ParamValues, type Params, type PermutationParamOptions, type Point, type PointParamOptions, type PrecisionScheme, REFLECTION_HANDLE_KEY, type ReflectOptions, type ReflectionHandle, StrategyName, type TagDefaults, type TagFilterParamOptions, type TagFilters, type TagPrefixes, type TagState, type UnknownParam, UrlBinding, type UrlDiagnostics, type ViewState, type ViewStateParamOptions, type WriteOptions, base64Decode, base64Encode, base64FloatParam, base64Param, bboxParam, binaryParam, boolParam, bytesToFloat, classifyParam, cleanUrl, codeParam, codesParam, createLookupMap, cycleTagFilter, datesParam, decodeDates, defStringParam, effectiveTagState, encodeDates, encodeFloatAllModes, encodePointAllModes, enumParam, flagPackParam, floatParam, floatToBytes, formatSignedParts, fromFixedPoint, fromFloat, getCurrentParams, getServerSnapshot, getUrlSnapshot, inspectUrl, intParam, llzParam, multiCodec, multiToSingle, numberArrayParam, numberTupleParam, onReflectionChange, optFloatParam, optIntParam, paginationParam, parseParams, parseSignedParts, permutationAt, permutationIndex, permutationParam, pointParam, precisionSchemes, reflectParams, reflectUnknown, resolveAlphabet, resolvePrecision, runPassesTagFilters, serializeParams, singleToMulti, stringParam, stringsParam, tagFilterParam, toFixedPoint, toFloat, toMultiCodec, updateUrl, validateAlphabet, viewStateParam, writeParams };
