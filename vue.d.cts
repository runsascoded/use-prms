import { Ref } from 'vue';
import { P as Param, M as MultiParam } from './registry-CmjfrhNl.cjs';
export { E as Encoded, L as LocationStrategy, a as MultiEncoded, i as ParamDescribe, l as ParamOwner, j as ParamRegistration, R as RegisterInput, k as RegistryState, S as StrategyName, _ as __resetRegistry, w as catalogueRegistrations, c as clearParams, u as describeParams, g as getDefaultStrategy, h as hashStrategy, v as liveRegistrations, e as multiFloatParam, d as multiIntParam, m as multiStringParam, n as notifyLocationChange, r as onRegistryChange, o as ownersOf, p as parseMultiParams, q as queryStrategy, t as registerParam, s as serializeMultiParams, b as setDefaultStrategy, f as strategyName } from './registry-CmjfrhNl.cjs';
export { ALPHABETS, Alphabet, AlphabetName, BASE64_CHARS, BBox, BBoxParamOptions, Base64Options, BinaryParamOptions, BitBuffer, CleanUrlPolicy, CodeMap, CodesParamOptions, DEFAULT_TAG_CYCLE, DateOrGetter, DatesParamOptions, DeprecatedInfo, DeprecatedMigration, DeprecatedSpec, FixedPoint, FlagPackSpec, FlagPackValues, Float, FloatEncoding, FloatParamOptions, InspectUrlOptions, KeyedDiagnostic, LLZ, LLZParamOptions, MultiCodec, NumberFieldEncoding, NumberPath, NumberTupleField, NumberTupleParamOptions, PRECISION_SCHEMES, Pagination, ParamConflict, ParamDiagnostic, ParamReflection, ParamValues, Params, PermutationParamOptions, Point, PointParamOptions, PrecisionScheme, REFLECTION_HANDLE_KEY, ReflectOptions, ReflectionHandle, TagDefaults, TagFilterParamOptions, TagFilters, TagPrefixes, TagState, UnknownParam, UrlBinding, UrlDiagnostics, ViewState, ViewStateParamOptions, WriteOptions, base64Decode, base64Encode, base64FloatParam, base64Param, bboxParam, binaryParam, boolParam, bytesToFloat, classifyParam, cleanUrl, codeParam, codesParam, createLookupMap, cycleTagFilter, datesParam, decodeDates, defStringParam, effectiveTagState, encodeDates, encodeFloatAllModes, encodePointAllModes, enumParam, flagPackParam, floatParam, floatToBytes, formatSignedParts, fromFixedPoint, fromFloat, getCurrentParams, getServerSnapshot, getUrlSnapshot, inspectUrl, intParam, llzParam, multiCodec, multiToSingle, numberArrayParam, numberTupleParam, onReflectionChange, optFloatParam, optIntParam, paginationParam, parseParams, parseSignedParts, permutationAt, permutationIndex, permutationParam, pointParam, PRECISION_SCHEMES as precisionSchemes, reflectParams, reflectUnknown, resolveAlphabet, resolvePrecision, runPassesTagFilters, serializeParams, singleToMulti, stringParam, stringsParam, tagFilterParam, toFixedPoint, toFloat, toMultiCodec, updateUrl, validateAlphabet, viewStateParam, writeParams } from './core.cjs';

/**
 * `use-prms/vue` — Vue 3 bindings for URL-parameter state.
 *
 * Thin adapters over the same framework-free `UrlBinding` the React hooks use
 * (see `store.ts`), so a React app and a Vue app produce byte-identical query
 * strings for identical state. Each composable owns a binding for the calling
 * component's lifetime, subscribes to URL changes, and tears both down via
 * `onScopeDispose`.
 *
 * - `useUrlState` / `useMultiUrlState` return a writable `Ref` (v-model-able).
 * - `useUrlStates` / `useMultiUrlStates` return `{ values, setValues }`, where
 *   `values` is a `reactive` object (so `v-model="values.zoom"` works) and
 *   `setValues` writes several keys in one history entry.
 */

/** Options shared by all Vue URL-state composables. */
interface UseUrlStateOptions {
    /** Debounce URL writes in milliseconds (state updates immediately). */
    debounce?: number;
    /** Use `pushState` (true) or `replaceState` (false, default). */
    push?: boolean;
}
/**
 * Manage a single URL query parameter as a writable `Ref`.
 *
 * @example
 * ```vue
 * <script setup>
 * import { useUrlState, boolParam } from 'use-prms/vue'
 * const zoom = useUrlState('z', boolParam)
 * </script>
 * <template><input type="checkbox" v-model="zoom" /></template>
 * ```
 */
declare function useUrlState<T>(key: string, param: Param<T>, options?: UseUrlStateOptions | boolean): Ref<T>;
/**
 * Manage a single multi-value URL parameter (repeated `?tag=a&tag=b`) as a
 * writable `Ref`.
 */
declare function useMultiUrlState<T>(key: string, param: MultiParam<T>, options?: UseUrlStateOptions | boolean): Ref<T>;
/**
 * Manage several single-value URL parameters together. Returns `values` (a
 * `reactive` object, two-way per key) and `setValues` (batched into one
 * history entry).
 */
declare function useUrlStates<P extends Record<string, Param<any>>>(params: P, options?: UseUrlStateOptions | boolean): {
    values: {
        [K in keyof P]: P[K] extends Param<infer T> ? T : never;
    };
    setValues: (updates: Partial<{
        [K in keyof P]: P[K] extends Param<infer T> ? T : never;
    }>) => void;
};
/**
 * Manage several multi-value URL parameters together. Returns `values` (a
 * `reactive` object, two-way per key) and `setValues` (batched).
 */
declare function useMultiUrlStates<P extends Record<string, MultiParam<any>>>(params: P, options?: UseUrlStateOptions | boolean): {
    values: {
        [K in keyof P]: P[K] extends MultiParam<infer T> ? T : never;
    };
    setValues: (updates: Partial<{
        [K in keyof P]: P[K] extends MultiParam<infer T> ? T : never;
    }>) => void;
};

export { MultiParam, Param, type UseUrlStateOptions, useMultiUrlState, useMultiUrlStates, useUrlState, useUrlStates };
