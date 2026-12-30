/**
 * The section spy: a page's in-view section (named in the URL fragment, or in
 * a URL param so a dOGI can see it) and its scroll position across navigation.
 * Ported from disky's `hashSpy`, generalized to fragment OR param mode.
 *
 * One spy per page (module-level state, as in `hashSpy`); a second concurrent
 * mount warns in dev. The spy writes the URL with the *unpatched* History API
 * (`silentReplaceState`), so a per-frame write never re-renders a `useUrlState`
 * consumer; the section it names is published through {@link useSectionInView}.
 */
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useSyncExternalStore } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { getDefaultStrategy, hashStrategy, silentPushState, silentReplaceState } from '../strategies.js'
import { parseMultiParams, serializeMultiParams } from '../strategies.js'
import { registerParam, type ParamDescribe } from '../registry.js'
// Publishes the reflection handle, so an app using only `use-prms/sections` has one.
import '../reflect.js'
import type { Param } from '../types.js'
import { navScroll, scrolledOutside, sectionInView, defaultReference, type NavScroll, type NavSection, type NavType, type Parked, type ReferenceLine } from './nav.js'
import { INPUT_EVENTS, beginJump, beginPursuit, extendJump, isSpyScroll, lastInputAt, markOwnScroll, onInput } from './userScroll.js'

export type { NavType, NavScroll, NavSection, ReferenceLine } from './nav.js'
export { navScroll, sectionInView, referenceLine } from './nav.js'

/** A location reduced to what the spy reads: the full URL parts + the history key. */
export interface NavLocation {
  pathname: string
  search: string
  hash: string
  /**
   * The router's history-entry key (react-router's `location.key`), so a
   * navigation that keeps the URL still re-runs the spy. Entry identity
   * (positions, back / forward) uses the spy's own key in `history.state`.
   */
  key: string
}

/** The navigation source: a location + how it was reached. */
export interface NavSource {
  location: NavLocation
  navType: NavType
}

/** Where the section lives in the URL and how its id maps to the stored value. */
export type SectionMode =
  | { kind: 'fragment' }
  | {
      kind: 'param'
      /** URL key holding the section. Default `'s'`. */
      key?: string
      /** Where the param lives. Default `'query'`, even under `use-prms/hash` (dOGI visibility). */
      location?: 'query' | 'hash'
      /** Section id ↔ param value, e.g. strip a `section-` prefix: `?s=boolean` ↔ `section-boolean`. */
      encode?: (id: string) => string
      decode?: (value: string) => string
      /** Adopt an incoming `#id` fragment that names a known section into the param, then drop it. Default true. */
      adoptFragment?: boolean
    }

export interface SectionSpyOptions {
  /** Section ids in page order, OR a selector to discover them (document order; id from `data-section`, else `id`). */
  sections?: readonly string[] | { selector: string }
  /** Default `{ kind: 'fragment' }` under `use-prms`; refused under `use-prms/hash` (see resolution). */
  mode?: SectionMode
  /** What reader scrolling does to the URL. `'replace'` (default) names the in-view section; `'off'` only saves/restores positions. */
  write?: 'replace' | 'off'
  /** History op for an explicit jump. Default `'replace'`; `'push'` makes Back return to the pre-jump position. */
  jumpWrite?: 'replace' | 'push'
  reference?: ReferenceLine
  /** Scroll-position persistence per history entry. `false` disables restore. */
  positions?: { storage?: 'session' | 'local'; key?: string; max?: number } | false
  /** How long a deep link / restore keeps pursuing its target (ms). Default 20_000. */
  pursuitMs?: number
  /** Retired ids → current ids. Applied to incoming fragments and params; the URL is rewritten to the current id. */
  aliases?: Record<string, string>
  /** Re-arms a still-pending deep link / restore as content lands. */
  deps?: readonly unknown[]
  /** Router adapter. Default {@link useWindowNav}. */
  nav?: NavSource
  /**
   * Section titles by id. In param mode the spy registers its key with the
   * reflection registry, labeling each section's value with its title (else its
   * id), so a reflection panel can say what `?s=f` names.
   */
  titles?: Record<string, string>
  /** The section param's reflection copy (param mode). `label` defaults to "Section". */
  describe?: Omit<ParamDescribe, 'values'>
}

const NUDGE_MS = 250
const WRITE_THROTTLE_MS = 100
const DEFAULT_POS = { storage: 'session' as const, key: 'use-prms:sections:pos', max: 200 }

// ----- The in-view section store (also the spy's "live" URL section) -----

let liveSection = ''
const sectionListeners = new Set<() => void>()

function publishSection(s: string): void {
  if (s === liveSection) return
  liveSection = s
  for (const cb of sectionListeners) cb()
}

/** The section currently named in the URL (or `''`), as a store: re-renders only when it changes, never per scroll frame. */
export function useSectionInView(): string {
  return useSyncExternalStore(
    cb => { sectionListeners.add(cb); return () => { sectionListeners.delete(cb) } },
    () => liveSection,
    () => '',
  )
}

// ----- Active-spy config, for the standalone jump / href helpers -----

let currentMode: SectionMode = { kind: 'fragment' }
let currentJumpWrite: 'replace' | 'push' = 'replace'
let currentAliases: Record<string, string> = {}
let currentIds: () => string[] = () => []

// ----- Mode: decode the section from a location, build a URL that names one -----

const stripLead = (s: string): string => s.replace(/^[?#]/, '')

function decodeSection(mode: SectionMode, loc: NavLocation): string {
  if (mode.kind === 'fragment') {
    const id = loc.hash ? stripLead(loc.hash) : ''
    return currentAliases[id] ?? id
  }
  const raw = (mode.location ?? 'query') === 'hash' ? loc.hash : loc.search
  const v = parseMultiParams(stripLead(raw))[mode.key ?? 's']?.[0]
  if (!v) return ''
  const id = mode.decode ? mode.decode(v) : v
  return currentAliases[id] ?? id
}

/**
 * The section a URL fragment names (a known id, or an alias of one, made
 * canonical), else `''`. A param-shaped fragment names none, and neither
 * does any fragment under `use-prms/hash` (it holds the app's params).
 */
function sectionFragment(hash: string): string {
  const frag = stripLead(hash)
  if (!frag || /[=&]/.test(frag) || getDefaultStrategy() === hashStrategy) return ''
  const id = currentAliases[frag] ?? frag
  return currentIds().includes(id) ? id : ''
}

/** Mutate `url` so it names section `id` (mode-aware), or clears it when `id` is `''`. */
function applySection(url: URL, mode: SectionMode, id: string): void {
  if (mode.kind === 'fragment') {
    url.hash = id ? `#${id}` : ''
    return
  }
  const key = mode.key ?? 's'
  const value = id ? (mode.encode ? mode.encode(id) : id) : ''
  const inHash = (mode.location ?? 'query') === 'hash'
  const params = parseMultiParams(stripLead(inHash ? url.hash : url.search))
  if (value) params[key] = [value]
  else delete params[key]
  const serialized = serializeMultiParams(params)
  if (inHash) url.hash = serialized ? `#${serialized}` : ''
  else url.search = serialized ? `?${serialized}` : ''
}

/** The current URL (relative) with the section set to `id` (mode-aware), or cleared when `id` is `''`. */
function sectionUrl(mode: SectionMode, id: string, pathname?: string): string {
  const url = new URL(window.location.href)
  if (pathname !== undefined) url.pathname = pathname
  // In param mode the section lives in the param; a fragment naming one (an
  // in-page anchor not yet adopted) would contradict it, so it goes.
  if (mode.kind === 'param' && sectionFragment(url.hash)) url.hash = ''
  applySection(url, mode, id)
  return url.pathname + url.search + url.hash
}

/** The adoption URL: the section in its param form, with the adopted fragment dropped. */
function adoptedUrl(mode: SectionMode, id: string): string {
  const url = new URL(window.location.href)
  url.hash = ''
  applySection(url, mode, id)
  return url.pathname + url.search + url.hash
}

function writeSection(mode: SectionMode, id: string, op: 'replace' | 'push'): void {
  publishSection(id)
  const url = sectionUrl(mode, id)
  ;(op === 'push' ? silentPushState : silentReplaceState)(history.state, '', url)
}

// ----- Standalone helpers (use the active spy's mode) -----

const parkedAt = (el: Element): number => parseFloat(getComputedStyle(el).scrollMarginTop) || 0

/** Mark `el` the section target and, unless `focus` is false, focus it (without scrolling). */
function focusSection(el: HTMLElement, focus = true): void {
  if (focus) {
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
    try { el.focus({ preventScroll: true }) } catch { /* focus best-effort */ }
  }
  el.setAttribute('data-section-target', '')
}

/** Smooth-scroll to `id`'s parked position, focus it, and name it in the URL (mode-aware). */
export function jumpToSection(id: string): void {
  const el = document.getElementById(id)
  if (!el) return
  beginJump()
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  focusSection(el)
  writeSection(currentMode, id, currentJumpWrite)
}

/** The current URL with the section set to `id` (mode-aware), for `href`s, copy-link buttons, share sheets. */
export function sectionHref(id: string, opts?: { pathname?: string }): string {
  return sectionUrl(currentMode, id, opts?.pathname)
}

/** `search` (or a `URLSearchParams`-ish string) minus the section param (param mode only; fragment mode returns it unchanged). */
export function withoutSection(search: string): string {
  if (currentMode.kind !== 'param' || (currentMode.location ?? 'query') === 'hash') return search
  const params = parseMultiParams(stripLead(search))
  delete params[currentMode.key ?? 's']
  const s = serializeMultiParams(params)
  return s ? `?${s}` : ''
}

/** Heading link: plain click → {@link jumpToSection}; modified / middle click → native, via {@link sectionHref}. */
export function SectionLink({ id, className, children }: { id: string; className?: string; children: ReactNode }): ReactElement {
  return (
    <a
      className={className}
      href={sectionHref(id)}
      onClick={e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        jumpToSection(id)
      }}
    >{children}</a>
  )
}

// ----- Positions -----

type PosConfig = { storage: 'session' | 'local'; key: string; max: number } | null

function store(cfg: PosConfig): Storage | null {
  if (!cfg || typeof window === 'undefined') return null
  try { return cfg.storage === 'local' ? window.localStorage : window.sessionStorage } catch { return null }
}
function loadPositions(cfg: PosConfig): Record<string, number> {
  const s = store(cfg)
  if (!s || !cfg) return {}
  try { return JSON.parse(s.getItem(cfg.key) ?? '{}') as Record<string, number> } catch { return {} }
}
function savePosition(cfg: PosConfig, key: string, y: number): void {
  const s = store(cfg)
  if (!s || !cfg) return
  try {
    const all = loadPositions(cfg)
    all[key] = Math.round(y)
    const keys = Object.keys(all)
    if (keys.length > cfg.max) for (const k of keys.slice(0, keys.length - cfg.max)) delete all[k]
    s.setItem(cfg.key, JSON.stringify(all))
  } catch { /* storage off: back/forward falls back to the URL's section */ }
}
function savedPosition(cfg: PosConfig, key: string): number | undefined {
  return loadPositions(cfg)[key]
}

// ----- Entry keys -----

/**
 * Each history entry the spy sees gets its own key, stamped into
 * `history.state` (`upKey`). Not the router's key: the browser creates entries
 * for `<a href="#id">` clicks (react-router's key is `'default'` for all of
 * them), and a scroll can land before the router catches up with a navigation,
 * so the key must be readable from the entry itself.
 */
function liveEntryKey(): string | undefined {
  return (history.state as { upKey?: string } | null)?.upKey
}

function entryKey(): string {
  const st = (history.state ?? {}) as { upKey?: string }
  if (st.upKey) return st.upKey
  const upKey = `up-${Math.random().toString(36).slice(2, 10)}`
  silentReplaceState({ ...st, upKey }, '', window.location.href)
  return upKey
}

// ----- Mode resolution -----

function resolveMode(mode: SectionMode | undefined): { mode: SectionMode | null; warn?: string } {
  const hashEntry = getDefaultStrategy() === hashStrategy
  if (!mode) {
    if (hashEntry) return { mode: null, warn: 'useSectionSpy: no default mode under use-prms/hash (the fragment holds params). Pass mode: { kind: "param" }. Spy inert.' }
    return { mode: { kind: 'fragment' } }
  }
  if (mode.kind === 'fragment' && hashEntry) {
    return { mode: null, warn: 'useSectionSpy: fragment mode refused under use-prms/hash (the fragment holds params). Spy inert.' }
  }
  return { mode }
}

/**
 * The section param as a codec, for the reflection registry: a value decodes to
 * its section's id (aliases resolved), or `''` when it names no known section.
 * So `?s=<alias>` classifies as stale, and `?s=<unknown>` as malformed.
 */
function sectionParam(mode: Extract<SectionMode, { kind: 'param' }>, ids: readonly string[], aliases: Record<string, string>): Param<string> {
  const known = new Set(ids)
  return {
    encode: id => (id ? (mode.encode ? mode.encode(id) : id) : undefined),
    decode: v => {
      if (!v) return ''
      const decoded = mode.decode ? mode.decode(v) : v
      const id = aliases[decoded] ?? decoded
      return known.size === 0 || known.has(id) ? id : ''
    },
  }
}

function resolveIds(sections: SectionSpyOptions['sections']): string[] {
  if (!sections) sections = { selector: '[data-section]' }
  if (Array.isArray(sections)) return [...sections]
  const sel = (sections as { selector: string }).selector
  return [...document.querySelectorAll(sel)].map(el => el.getAttribute('data-section') || el.id).filter(Boolean)
}

// ----- useWindowNav: the default adapter when no router is passed -----

/** `window.location` + `popstate`, with entry keys stamped into `history.state`. Best-effort `navType` (POP for popstate). */
export function useWindowNav(): NavSource {
  const [, force] = useReducer((c: number) => c + 1, 0)
  const navTypeRef = useRef<NavType>('POP')
  useEffect(() => {
    const onPop = () => { navTypeRef.current = 'POP'; force() }
    const onChange = () => { navTypeRef.current = 'REPLACE'; force() }
    window.addEventListener('popstate', onPop)
    window.addEventListener('use-prms:locationchange', onChange)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('use-prms:locationchange', onChange)
    }
  }, [])
  const { pathname, search, hash } = typeof window !== 'undefined'
    ? window.location
    : { pathname: '/', search: '', hash: '' }
  const location = useMemo<NavLocation>(
    () => ({ pathname, search, hash, key: 'default' }),
    [pathname, search, hash],
  )
  return { location, navType: navTypeRef.current }
}

let mountedSpies = 0

export function useSectionSpy(opts: SectionSpyOptions = {}): void {
  const windowNav = useWindowNav()
  const nav = opts.nav ?? windowNav
  const { location, navType } = nav

  // Keyed on the mode's fields, not its identity: an inline `mode: { kind: 'param' }`
  // must not re-bind the scroll listeners every render.
  const m = opts.mode
  const p = m?.kind === 'param' ? m : undefined
  const resolved = useMemo(
    () => resolveMode(m),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m?.kind, p?.key, p?.location, p?.adoptFragment, p?.encode, p?.decode],
  )
  const mode = resolved.mode
  const write = opts.write ?? 'replace'
  const jumpWrite = opts.jumpWrite ?? 'replace'
  const aliases = opts.aliases ?? {}
  const pursuitMs = opts.pursuitMs ?? 20_000
  const posCfg: PosConfig = opts.positions === false
    ? null
    : { ...DEFAULT_POS, ...opts.positions }
  const reference: Required<ReferenceLine> = { ...defaultReference, ...opts.reference }
  const deps = opts.deps ?? []

  // Publish active config for the standalone helpers.
  currentMode = mode ?? { kind: 'fragment' }
  currentJumpWrite = jumpWrite
  currentAliases = aliases

  const prev = useRef<NavSection | null>(null)
  const prevHash = useRef('')
  const keyRef = useRef('')
  const target = useRef<NavScroll>({ kind: 'none' })
  /** What had focus when the navigation set `target`: a pursuit focuses its section only if focus is still there. */
  const targetFocus = useRef<Element | null>(null)
  /** Where the last nudge left the page; kept across re-arms, reset by each navigation. */
  const parked = useRef<Parked | null>(null)
  /** The scroll spy's save-and-name, for a pursuit that yields to a scroll it didn't make. */
  const syncScroll = useRef<() => void>(() => {})
  const stopPursuit = useRef<() => void>(() => {})

  // Warn when the mode could not be resolved (e.g. fragment mode under
  // use-prms/hash): the spy is inert, so say why.
  useEffect(() => {
    if (resolved.warn) console.warn(resolved.warn)
  }, [resolved.warn])

  // Dev warning for a second concurrent spy.
  useEffect(() => {
    mountedSpies += 1
    if (mountedSpies > 1) {
      console.warn('useSectionSpy: more than one spy mounted; only one per page is supported.')
    }
    return () => { mountedSpies -= 1 }
  }, [])

  const idsFor = (): string[] => resolveIds(opts.sections)
  currentIds = idsFor

  const pursue = (): void => {
    stopPursuit.current()
    const t = target.current
    if (t.kind !== 'section' && t.kind !== 'restore') return
    const id = t.kind === 'section' ? (aliases[t.id] ?? t.id) : ''
    let last = NaN
    let lastH = NaN
    let tries = 0
    const step = (): boolean => {
      const h = document.documentElement.scrollHeight
      if (t.kind === 'restore') {
        if (Math.abs(window.scrollY - t.y) < 2 && h === lastH) return true
        lastH = h
        window.scrollTo({ top: t.y, behavior: 'instant' })
        return false
      }
      const el = document.getElementById(id)
      if (!el) return false
      const top = el.getBoundingClientRect().top
      // Something else scrolled the page since the last nudge (Tab to a far
      // control, an app's `scrollIntoView`, find-in-page, Vimium): leave the
      // page there, as reader input would, and name what's in view.
      if (parked.current && scrolledOutside(parked.current, { y: window.scrollY, d: top + window.scrollY, h }, window.innerHeight)) {
        target.current = { kind: 'none' }
        parked.current = null
        stop()
        syncScroll.current()
        return true
      }
      if (Math.abs(top - parkedAt(el)) < 4 && top === last && h === lastH) {
        // Don't take focus from a control the reader has focused since (a
        // radio, a text field: input the pursuit doesn't count as taking over).
        const a = document.activeElement
        focusSection(el, !a || a === document.body || a === targetFocus.current)
        return true
      }
      last = top
      lastH = h
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
      parked.current = { y: window.scrollY, d: el.getBoundingClientRect().top + window.scrollY, h: document.documentElement.scrollHeight }
      return false
    }
    const endPursuit = beginPursuit()
    const stop = (): void => {
      clearInterval(iv)
      for (const ev of INPUT_EVENTS) window.removeEventListener(ev, cancel)
      endPursuit()
      stopPursuit.current = () => {}
    }
    const cancel = (e: Event): void => {
      onInput(e)
      if (performance.now() - lastInputAt() > 50) return
      target.current = { kind: 'none' }
      stop()
    }
    const iv = setInterval(() => { if (++tries > pursuitMs / NUDGE_MS || step()) stop() }, NUDGE_MS)
    for (const ev of INPUT_EVENTS) window.addEventListener(ev, cancel, { passive: true })
    stopPursuit.current = stop
    step()
  }

  // Each location change: decide, before paint, where the page should be.
  useLayoutEffect(() => {
    if (!mode) return
    const from = prev.current
    const fresh = !liveEntryKey()
    const k = entryKey()
    let next: NavSection = { pathname: location.pathname, section: decodeSection(mode, location), key: k }

    // Param mode: a `#id` fragment naming a known section (or alias) moves
    // into the param, and the fragment is dropped. A fresh one (first render,
    // a native anchor's POP, a fragment the router hadn't seen, or any fragment
    // on a new path, e.g. a `<Navigate replace>` redirect passing the original
    // URL's hash along) is a jump to that section. One carried over on the same
    // path from stale router state (the router never saw the silent adoption)
    // is only dropped.
    const frag = mode.kind === 'param' && (mode.adoptFragment ?? true) ? sectionFragment(location.hash) : ''
    const adopted = !!frag && (
      !from || navType === 'POP' || location.hash !== prevHash.current || location.pathname !== from.pathname
    )
    if (adopted) next = { ...next, section: frag }
    // The browser's own navigation to an `#anchor` naming no section (a fresh
    // entry, same path, new hash): its native scroll stands. Not a traversal
    // to the `?s=` it carried over, and the old entry's pursuit is over.
    const nativeAnchor = mode.kind === 'param' && !!from && navType === 'POP' && fresh && !frag
      && location.pathname === from.pathname && !!location.hash && location.hash !== prevHash.current
    if (frag) {
      const url = new URL(window.location.href)
      url.hash = ''
      silentReplaceState(history.state, '', adopted ? adoptedUrl(mode, frag) : url.pathname + url.search)
    }
    prevHash.current = location.hash

    const curLive = from ? liveSection : next.section
    const saved = savedPosition(posCfg, k)
    const act: NavScroll = nativeAnchor ? { kind: 'none' } : adopted && from
      ? navType === 'POP' && saved !== undefined ? { kind: 'restore', y: saved } : { kind: 'section', id: frag }
      : navScroll(from, next, navType, curLive, saved)
    prev.current = next
    keyRef.current = k
    if (act.kind === 'none') {
      if (nativeAnchor) {
        stopPursuit.current()
        target.current = act
      }
      // The page doesn't move. A router navigation built from stale state (its
      // own section, from before the reader scrolled) mustn't make the URL lie:
      // rewrite it back to the live section. With `write: 'off'` the URL isn't
      // the spy's to keep, so adopt the router's section instead.
      if (write === 'off' || next.section === curLive) publishSection(next.section)
      else silentReplaceState(history.state, '', sectionUrl(mode, curLive))
      return
    }
    publishSection(next.section)
    target.current = act
    targetFocus.current = document.activeElement
    parked.current = null
    if (act.kind === 'top') {
      stopPursuit.current()
      markOwnScroll()
      window.scrollTo({ top: 0, behavior: 'instant' })
      publishSection('')
      if (next.section) silentReplaceState(history.state, '', sectionUrl(mode, ''))
      savePosition(posCfg, k, 0)
      return
    }
    pursue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, location.pathname, location.search, location.hash])

  // Late content re-arms a still-pending target.
  useEffect(() => {
    if (target.current.kind === 'section' || target.current.kind === 'restore') pursue()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => () => stopPursuit.current(), [])

  // Param mode: register the section param, so a reflection panel names it and
  // labels each section's value. Re-registers when the sections change; `deps`
  // re-reads sections a selector finds only once content lands.
  const reflectRef = useRef({ titles: opts.titles, describe: opts.describe })
  reflectRef.current = { titles: opts.titles, describe: opts.describe }
  const secs = opts.sections
  const sectionsSig = Array.isArray(secs) ? secs.join('\0') : (secs as { selector: string } | undefined)?.selector ?? ''
  useEffect(() => {
    if (mode?.kind !== 'param') return
    const { titles, describe } = reflectRef.current
    const ids = resolveIds(secs)
    return registerParam({
      key: mode.key ?? 's',
      strategy: mode.location ?? 'query',
      param: sectionParam(mode, ids, aliases) as Param<unknown>,
      label: describe?.label ?? 'Section',
      description: describe?.description,
      examples: describe?.examples,
      values: Object.fromEntries(ids.map(id => [mode.encode ? mode.encode(id) : id, titles?.[id] ?? id])),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, sectionsSig, ...deps])

  // Scroll spy: save the position and name the in-view section after every
  // scroll that isn't the spy's own (see `userScroll.ts`).
  useEffect(() => {
    if (!mode) return
    const prevRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'
    let raf = 0
    let trail: ReturnType<typeof setTimeout> | undefined
    let lastWrite = -Infinity
    let lastH = document.documentElement.scrollHeight
    let lastY = window.scrollY
    const sync = (): void => {
      // A shrinking page clamps scrollY up to its new bottom (route teardown, a
      // collapsing panel); that scroll isn't the reader's, so don't save or name
      // a section from it. A shrink alone doesn't mean a clamp: content can
      // resize between the reader's scrolls (text rewrapping after a write).
      const h = document.documentElement.scrollHeight
      const y = window.scrollY
      const clamped = h < lastH && y < lastY && y >= Math.max(0, h - window.innerHeight) - 1
      lastH = h
      lastY = y
      if (clamped) return
      // The entry's own key: a fresh one (the browser's, for an `#id` click)
      // has none until the spy sees it, and this scroll isn't the old entry's.
      const key = liveEntryKey()
      if (key) savePosition(posCfg, key, window.scrollY)
      if (write === 'off') return
      const id = sectionInView(idsFor(), reference)
      if (id === liveSection) return
      // Throttled: a skipped write is retried when the window ends, so the URL
      // always ends on the section actually in view after a fast scroll.
      const wait = lastWrite + WRITE_THROTTLE_MS - performance.now()
      if (wait > 0) {
        if (!trail) trail = setTimeout(() => { trail = undefined; if (!isSpyScroll(performance.now())) sync() }, wait)
        return
      }
      lastWrite = performance.now()
      writeSection(mode, id, 'replace')
    }
    syncScroll.current = sync
    const onScroll = (): void => {
      extendJump()
      if (raf || isSpyScroll(performance.now())) return
      raf = requestAnimationFrame(() => { raf = 0; sync() })
    }
    // Leaving an entry by `popstate` (back / forward, an `#id` click): save
    // where the reader left it, even if they never scrolled there. It fires
    // before a fragment navigation's own scroll, and before the router updates.
    const onPop = (): void => {
      if (keyRef.current && !isSpyScroll(performance.now())) savePosition(posCfg, keyRef.current, window.scrollY)
    }
    for (const ev of INPUT_EVENTS) window.addEventListener(ev, onInput, { passive: true, capture: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('popstate', onPop, { capture: true })
    return () => {
      for (const ev of INPUT_EVENTS) window.removeEventListener(ev, onInput, { capture: true })
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('popstate', onPop, { capture: true })
      if (raf) cancelAnimationFrame(raf)
      clearTimeout(trail)
      syncScroll.current = () => {}
      history.scrollRestoration = prevRestoration
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, write])
}
