/**
 * Multi-value parsing/serialization and location strategies (query vs hash).
 *
 * Framework-free: no React import. Part of the `use-prms/core` surface.
 */

/**
 * Multi-value encoded representation
 * An array of strings representing multiple values for a single URL parameter key
 */
export type MultiEncoded = string[]

/**
 * Location strategy interface for abstracting URL storage location
 * (query string vs hash fragment)
 */
export interface LocationStrategy {
  /** Get raw string from location (for caching comparison) */
  getRaw(): string
  /** Parse current location to multi-value params */
  parse(): Record<string, MultiEncoded>
  /** Build URL string with updated params */
  buildUrl(base: URL, params: Record<string, MultiEncoded>): string
  /** Subscribe to location changes, returns unsubscribe function */
  subscribe(callback: () => void): () => void
}

/**
 * Parse URL string to multi-value params
 * Each key maps to an array of all values for that key
 */
export function parseMultiParams(source: string | URLSearchParams): Record<string, MultiEncoded> {
  const searchParams = typeof source === 'string'
    ? new URLSearchParams(source)
    : source

  const result: Record<string, MultiEncoded> = {}
  const keys = new Set(searchParams.keys())

  for (const key of keys) {
    result[key] = searchParams.getAll(key)
  }

  return result
}

const LITERALS: Record<string, string> = { '%2C': ',', '%3A': ':', '%2F': '/', '%40': '@' }

/**
 * `URLSearchParams` escapes `,` `:` `/` `@` (the form-urlencoded set), but
 * they're legal in a query or fragment (RFC 3986), and lists read better with
 * literal commas. A plain replace is safe: an input `%` is written `%25`, so
 * `%2C` in the output only ever comes from a `,`.
 */
export function unescapeLiterals(query: string): string {
  return query.replace(/%(?:2C|3A|2F|40)/g, esc => LITERALS[esc])
}

/**
 * Serialize multi-value params to URL string format
 * Repeated keys are serialized as separate entries: key=a&key=b
 * `,` `:` `/` `@` are written as is (see {@link unescapeLiterals}).
 */
export function serializeMultiParams(params: Record<string, MultiEncoded>): string {
  const searchParams = new URLSearchParams()

  for (const [key, values] of Object.entries(params)) {
    for (const value of values) {
      if (value === '') {
        // Valueless params handled separately
        continue
      }
      searchParams.append(key, value)
    }
  }

  let result = searchParams.toString()

  // Handle valueless params (empty string values) manually
  const valuelessKeys = Object.entries(params)
    .filter(([_, values]) => values.includes(''))
    .map(([key, _]) => encodeURIComponent(key))

  if (valuelessKeys.length > 0) {
    const valuelessPart = valuelessKeys.join('&')
    result = result ? `${result}&${valuelessPart}` : valuelessPart
  }

  return unescapeLiterals(result)
}

/**
 * Custom event name for location changes triggered by History API
 */
const LOCATION_CHANGE_EVENT = 'use-prms:locationchange'

/**
 * Patch History API to dispatch events on pushState/replaceState
 * This enables automatic reactivity to all programmatic URL changes
 */
let historyPatched = false
// The unpatched History methods, captured before patching: writing through
// these does NOT dispatch LOCATION_CHANGE_EVENT, so a caller can update the URL
// without re-rendering every useUrlState consumer. The section spy
// (`use-prms/sections`) uses them for its per-scroll-frame writes.
let unpatchedPushState: History['pushState'] | null = null
let unpatchedReplaceState: History['replaceState'] | null = null

function patchHistoryApi(): void {
  if (typeof window === 'undefined' || historyPatched) return
  historyPatched = true

  const originalPushState = history.pushState.bind(history)
  const originalReplaceState = history.replaceState.bind(history)
  unpatchedPushState = originalPushState
  unpatchedReplaceState = originalReplaceState

  history.pushState = function(state, title, url) {
    originalPushState(state, title, url)
    window.dispatchEvent(new CustomEvent(LOCATION_CHANGE_EVENT))
  }

  history.replaceState = function(state, title, url) {
    originalReplaceState(state, title, url)
    window.dispatchEvent(new CustomEvent(LOCATION_CHANGE_EVENT))
  }
}

/**
 * `history.replaceState` as captured before use-prms patched it: updates the
 * URL WITHOUT dispatching `use-prms:locationchange`, so no useUrlState consumer
 * re-renders. For the section spy's per-frame writes; a normal write should use
 * `history.replaceState` (patched) so consumers stay in sync.
 */
export function silentReplaceState(data: unknown, unused: string, url?: string | URL | null): void {
  if (unpatchedReplaceState) unpatchedReplaceState(data, unused, url)
  else if (typeof window !== 'undefined') window.history.replaceState(data, unused, url)
}

/** `history.pushState` captured before patching — see {@link silentReplaceState}. */
export function silentPushState(data: unknown, unused: string, url?: string | URL | null): void {
  if (unpatchedPushState) unpatchedPushState(data, unused, url)
  else if (typeof window !== 'undefined') window.history.pushState(data, unused, url)
}

// Patch on module load
patchHistoryApi()

/**
 * Query string location strategy
 * Reads/writes to window.location.search
 */
export const queryStrategy: LocationStrategy = {
  getRaw(): string {
    if (typeof window === 'undefined') return ''
    return window.location.search
  },

  parse(): Record<string, MultiEncoded> {
    if (typeof window === 'undefined') return {}
    return parseMultiParams(window.location.search)
  },

  buildUrl(base: URL, params: Record<string, MultiEncoded>): string {
    base.search = serializeMultiParams(params)
    return base.toString()
  },

  subscribe(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {}
    window.addEventListener('popstate', callback)
    window.addEventListener(LOCATION_CHANGE_EVENT, callback)
    return () => {
      window.removeEventListener('popstate', callback)
      window.removeEventListener(LOCATION_CHANGE_EVENT, callback)
    }
  },
}

/**
 * Hash fragment location strategy
 * Reads/writes to window.location.hash
 * Hash is parsed as URLSearchParams format: #key=value&key2=value2
 */
export const hashStrategy: LocationStrategy = {
  getRaw(): string {
    if (typeof window === 'undefined') return ''
    return window.location.hash
  },

  parse(): Record<string, MultiEncoded> {
    if (typeof window === 'undefined') return {}
    const hash = window.location.hash
    // Remove leading # if present
    const hashString = hash.startsWith('#') ? hash.slice(1) : hash
    return parseMultiParams(hashString)
  },

  buildUrl(base: URL, params: Record<string, MultiEncoded>): string {
    base.hash = serializeMultiParams(params)
    return base.toString()
  },

  subscribe(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {}
    // Listen to hashchange, popstate, and our custom event for all navigation types
    window.addEventListener('hashchange', callback)
    window.addEventListener('popstate', callback)
    window.addEventListener(LOCATION_CHANGE_EVENT, callback)
    return () => {
      window.removeEventListener('hashchange', callback)
      window.removeEventListener('popstate', callback)
      window.removeEventListener(LOCATION_CHANGE_EVENT, callback)
    }
  },
}

/**
 * Notify all use-prms hooks that the URL has changed.
 * Note: With the History API patch, this is rarely needed since pushState/replaceState
 * automatically trigger notifications. Use this for edge cases like direct location assignment.
 */
export function notifyLocationChange(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(LOCATION_CHANGE_EVENT))
}

/**
 * Clear all URL params.
 * @param strategy - Which location to clear (query or hash), defaults to query
 */
export function clearParams(strategy: 'query' | 'hash' = 'query'): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (strategy === 'hash') {
    url.hash = ''
  } else {
    url.search = ''
  }
  // replaceState triggers our custom event automatically via the patch
  window.history.replaceState({ ...window.history.state }, '', url.toString())

  // Notify React Router and other libraries that listen to popstate
  window.dispatchEvent(new PopStateEvent('popstate'))
}

// Default strategy (can be changed by entry points like hash.ts)
let defaultStrategy: LocationStrategy = queryStrategy

/**
 * Get the current default location strategy
 */
export function getDefaultStrategy(): LocationStrategy {
  return defaultStrategy
}

/**
 * Set the default location strategy
 * Called by entry points (e.g., hash.ts sets this to hashStrategy)
 */
export function setDefaultStrategy(strategy: LocationStrategy): void {
  defaultStrategy = strategy
}
