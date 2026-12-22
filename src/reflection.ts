/**
 * `useParamReflection`: the React hook over the pure reflection functions in
 * `reflect.ts` (exported from `use-prms/core`).
 */

import { useMemo, useSyncExternalStore } from 'react'
import {
  onReflectionChange,
  reflectParams,
  reflectUnknown,
  type ParamReflection,
  type ReflectOptions,
  type UnknownParam,
} from './reflect.js'

// A monotonic version bumped on every reflection change, so
// `useSyncExternalStore` gets a stable snapshot between changes. The
// listener is a module-level singleton (SSR-safe: strategy.subscribe no-ops
// without a window).
let reflectionVersion = 0
onReflectionChange(() => { reflectionVersion += 1 })

/**
 * React hook: the reflection of registered params + unknown keys,
 * re-rendering on hook mount/unmount and on URL navigation. Reads the
 * registry only — it never registers a param itself.
 */
export function useParamReflection(opts: ReflectOptions = {}): {
  params: ParamReflection[]
  unknown: UnknownParam[]
} {
  const version = useSyncExternalStore(onReflectionChange, () => reflectionVersion, () => 0)
  const strategy = opts.strategy
  return useMemo(
    () => ({ params: reflectParams({ strategy }), unknown: reflectUnknown({ strategy }) }),
    [version, strategy],
  )
}
