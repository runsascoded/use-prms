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
type Encoded = string | undefined;
/**
 * A bidirectional converter between a typed value and its URL representation.
 */
type Param<T> = {
    encode: (value: T) => Encoded;
    decode: (encoded: Encoded) => T;
    /**
     * Whether `decode` takes its value from this URL value, rather than falling back to the default because it can't
     * parse it. Optional; diagnostics and reflection use it to tell a malformed value (not accepted) from a stale one,
     * including the default written out explicitly (`?c=0` for `intParam(0)`). Without it, a value that decodes to
     * the default counts as malformed.
     */
    accepts?: (encoded: string) => boolean;
    /**
     * `encode` without omitting the default: the URL form of any value, the default included (`'0'` for
     * `intParam(0)`'s 0). `undefined` for a value whose only form is absence (`boolParam`'s false). Optional;
     * reflection uses it to show an absent param's default as a URL value (`defaultRaw`). Round-trips through
     * `decode`, and `accepts` it.
     */
    encodeExplicit?: (value: T) => Encoded;
};

/**
 * Multi-value parsing/serialization and location strategies (query vs hash).
 *
 * Framework-free: no React import. Part of the `use-prms/core` surface.
 */
/**
 * Multi-value encoded representation
 * An array of strings representing multiple values for a single URL parameter key
 */
type MultiEncoded = string[];
/**
 * Location strategy interface for abstracting URL storage location
 * (query string vs hash fragment)
 */
interface LocationStrategy {
    /** Get raw string from location (for caching comparison) */
    getRaw(): string;
    /** Parse current location to multi-value params */
    parse(): Record<string, MultiEncoded>;
    /** Build URL string with updated params */
    buildUrl(base: URL, params: Record<string, MultiEncoded>): string;
    /** Subscribe to location changes, returns unsubscribe function */
    subscribe(callback: () => void): () => void;
}
/**
 * Parse URL string to multi-value params
 * Each key maps to an array of all values for that key
 */
declare function parseMultiParams(source: string | URLSearchParams): Record<string, MultiEncoded>;
/**
 * Serialize multi-value params to URL string format
 * Repeated keys are serialized as separate entries: key=a&key=b
 * `,` `:` `/` `@` are written as is (see {@link unescapeLiterals}).
 */
declare function serializeMultiParams(params: Record<string, MultiEncoded>): string;
/**
 * Query string location strategy
 * Reads/writes to window.location.search
 */
declare const queryStrategy: LocationStrategy;
/**
 * Hash fragment location strategy
 * Reads/writes to window.location.hash
 * Hash is parsed as URLSearchParams format: #key=value&key2=value2
 */
declare const hashStrategy: LocationStrategy;
/**
 * Notify all use-prms hooks that the URL has changed.
 * Note: With the History API patch, this is rarely needed since pushState/replaceState
 * automatically trigger notifications. Use this for edge cases like direct location assignment.
 */
declare function notifyLocationChange(): void;
/**
 * Clear all URL params.
 * @param strategy - Which location to clear (query or hash), defaults to query
 */
declare function clearParams(strategy?: 'query' | 'hash'): void;
/**
 * Get the current default location strategy
 */
declare function getDefaultStrategy(): LocationStrategy;
/**
 * Set the default location strategy
 * Called by entry points (e.g., hash.ts sets this to hashStrategy)
 */
declare function setDefaultStrategy(strategy: LocationStrategy): void;

/**
 * Multi-value parameter types for handling repeated URL params
 * e.g., ?tag=a&tag=b&tag=c
 */

/**
 * A bidirectional converter between a typed value and its multi-value URL representation.
 * Similar to Param<T> but works with string[] instead of string | undefined.
 */
type MultiParam<T> = {
    encode: (value: T) => MultiEncoded;
    decode: (encoded: MultiEncoded) => T;
};
/**
 * Multi-value string array parameter.
 * Each string becomes a separate URL param with the same key.
 *
 * @example
 * // ?tag=a&tag=b&tag=c → ['a', 'b', 'c']
 * const [tags, setTags] = useMultiUrlState('tag', multiStringParam())
 */
declare function multiStringParam(init?: string[]): MultiParam<string[]>;
/**
 * Multi-value integer array parameter.
 * Each number becomes a separate URL param with the same key.
 *
 * @example
 * // ?id=1&id=2&id=3 → [1, 2, 3]
 * const [ids, setIds] = useMultiUrlState('id', multiIntParam())
 */
declare function multiIntParam(init?: number[]): MultiParam<number[]>;
/**
 * Multi-value float array parameter.
 * Each number becomes a separate URL param with the same key.
 *
 * @example
 * // ?val=1.5&val=2.7 → [1.5, 2.7]
 * const [vals, setVals] = useMultiUrlState('val', multiFloatParam())
 */
declare function multiFloatParam(init?: number[]): MultiParam<number[]>;

/**
 * A registry of the params a running app has mounted, so a host can
 * reflect on its own URL — what each key means, which keys it would
 * honour, why a stale link decodes differently — without the library
 * dictating any UI. See `reflect.ts` for the read side.
 *
 * The registry is deliberately framework-agnostic (a `Map` plus a
 * listener set): the React hooks call `registerParam` on mount and the
 * returned disposer on unmount, but nothing here imports React.
 *
 * Its state lives on `globalThis` (see {@link RegistryState}), so every copy
 * of this module in a page shares it: each entry point bundles its own copy
 * (`use-prms` and `use-prms/sections` are separate bundles), and an app can
 * end up with two versions of use-prms.
 */

type StrategyName = 'query' | 'hash';
/** Map a live `LocationStrategy` to its reflection name. */
declare function strategyName(strategy: LocationStrategy): StrategyName;
/** Human copy a caller attaches to a param via the `describe` hook option. */
interface ParamDescribe {
    /** Short label, e.g. "Diff window". Falls back to the key when absent. */
    label?: string;
    /** Longer copy. `string` in the pure layer; a host may pass a ReactNode. */
    description?: unknown;
    /** Example encodings a host can show, e.g. `['260916-2001-1d']`. */
    examples?: string[];
    /**
     * Labels for encoded values, e.g. `{ f: 'NYC-wide CBD flows', h: 'Persons
     * entering by hour' }`, for params whose values are short codes. Reflection
     * reports the current value's as `valueLabel` (`valueLabels` for a multi param).
     */
    values?: Record<string, string>;
}
/** What a mounted hook (or a `describeParams` catalogue entry) registers. */
interface ParamRegistration extends ParamDescribe {
    /** Primary URL key (the canonical key, for an alias). */
    key: string;
    /** Every URL key this entry claims — one, except aliases claim all. */
    keys: string[];
    strategy: StrategyName;
    /** Encoder/decoder for canonical forms and classification. */
    param: Param<unknown>;
    /** Per-key decoders for an alias entry (canonical + alias keys). */
    aliasParams?: Record<string, Param<unknown>>;
    /** True for `useMultiUrlState` (repeated-key) params. */
    multi: boolean;
    /** `param.encode(param.decode(undefined))` — the "currently default" form. */
    defaultEncoded: Encoded;
    /** Mount count — the same key may be read by several components. */
    refs: number;
    /**
     * The library this param belongs to (the hooks' `owner` option), e.g. `'file-tree'`;
     * absent for the app's own params. The first registration's, like the metadata.
     */
    owner?: string;
}
/** Arguments to {@link registerParam}. */
interface RegisterInput extends ParamDescribe {
    key: string;
    keys?: string[];
    strategy: StrategyName;
    param: Param<unknown>;
    aliasParams?: Record<string, Param<unknown>>;
    multi?: boolean;
    /** The library registering this param; leave unset for the app's own. */
    owner?: string;
}
/** The registry's state, at `globalThis[Symbol.for('use-prms.registry')]`. */
interface RegistryState {
    version: 1;
    live: Map<string, ParamRegistration>;
    catalogue: Map<string, ParamRegistration>;
    listeners: Set<() => void>;
}
/** Who registered a param: a library's `owner`, or `null` for the app (no `owner`). */
type ParamOwner = string | null;
/**
 * Every owner registering URL key `key` (as a param's key or one of its alias keys), live hooks
 * first, then `describeParams` entries; more than one is a conflict (they read and write one value).
 */
declare function ownersOf(strategy: StrategyName, key: string): ParamOwner[];
/** Subscribe to registry mutations (register / unregister / describeParams). */
declare function onRegistryChange(cb: () => void): () => void;
/**
 * Register a mounted param. Returns a disposer to call on unmount.
 *
 * The same `(strategy, key)` registered by several components ref-counts:
 * the first registration's `param` and metadata are kept (a stable
 * identity for the key), and later registrations only bump `refs`. The
 * disposer is idempotent and drops the entry when `refs` hits zero.
 */
declare function registerParam(input: RegisterInput): () => void;
/**
 * Register descriptive metadata for keys with no mounted hook — a
 * whole-app catalogue. Entries reflect with `refs: 0` and are merged
 * under any live registration of the same key (the live entry wins;
 * catalogue fills in metadata the hook didn't supply). Pass a `param`
 * for a dormant entry to still classify against the URL (a `MultiParam`
 * with `multi: true`). A library passes its `owner` to declare every key it
 * may use, so a conflict with the app shows before both are mounted.
 *
 * The same key described twice (e.g. by two owners) ref-counts like
 * {@link registerParam}: the first call's metadata is kept.
 *
 * Returns a disposer that removes the entries it added.
 */
declare function describeParams(entries: Record<string, ParamDescribe & {
    param?: Param<any> | MultiParam<any>;
    multi?: boolean;
}>, opts?: {
    strategy?: StrategyName;
    owner?: string;
}): () => void;
/** Snapshot of all live registrations for a strategy (or all strategies). */
declare function liveRegistrations(strategy?: StrategyName): ParamRegistration[];
/** Snapshot of all catalogue entries for a strategy (or all strategies). */
declare function catalogueRegistrations(strategy?: StrategyName): ParamRegistration[];
/** Test-only: drop every live and catalogue registration. */
declare function __resetRegistry(): void;

export { type Encoded as E, type LocationStrategy as L, type MultiParam as M, type Param as P, type RegisterInput as R, type StrategyName as S, __resetRegistry as _, type MultiEncoded as a, setDefaultStrategy as b, clearParams as c, multiIntParam as d, multiFloatParam as e, strategyName as f, getDefaultStrategy as g, hashStrategy as h, type ParamDescribe as i, type ParamRegistration as j, type RegistryState as k, type ParamOwner as l, multiStringParam as m, notifyLocationChange as n, ownersOf as o, parseMultiParams as p, queryStrategy as q, onRegistryChange as r, serializeMultiParams as s, registerParam as t, describeParams as u, liveRegistrations as v, catalogueRegistrations as w };
