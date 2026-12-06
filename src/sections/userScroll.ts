/**
 * Scroll attribution: which scrolls are the spy's own. Every other scroll is
 * the reader's and names a section, whatever moved the page: wheel, touch,
 * keys and the scrollbar, but also Vimium, find-in-page, caret browsing, a
 * screen reader or an app's `scrollTo`. The spy's own: a pursuit in progress
 * (deep link / restore), a navigation's instant `scrollTo`, and a jump's
 * smooth scroll until it settles.
 *
 * Reader input ({@link INPUT_EVENTS}) is still tracked, so the reader can
 * always take over: it cancels a pursuit (via {@link lastInputAt}) and ends a
 * jump. Module-level state: one spy per page, and `jumpToSection` is
 * standalone.
 */

let lastInput = -Infinity
let pursuits = 0
let ownUntil = -Infinity
let jumpTimer: ReturnType<typeof setTimeout> | undefined

/** How long the scroll event of the spy's instant `scrollTo` can take to land. */
const OWN_MS = 100
/** A jump's smooth scroll has settled once no scroll event arrives for this long. */
const SETTLE_MS = 150

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

export const INPUT_EVENTS = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const

/** Whether the scroll happening now is the spy's own (not the reader's). */
export function isSpyScroll(now: number): boolean {
  return pursuits > 0 || jumpTimer !== undefined || now < ownUntil
}

/** A pursuit started; returns its (idempotent) end. */
export function beginPursuit(): () => void {
  pursuits += 1
  let done = false
  return () => {
    if (done) return
    done = true
    pursuits -= 1
  }
}

/** The spy is about to `scrollTo` instantly: its scroll event isn't the reader's. */
export function markOwnScroll(): void {
  ownUntil = performance.now() + OWN_MS
}

/** A jump's smooth scroll starts: its scroll events are the spy's until they stop for {@link SETTLE_MS}. */
export function beginJump(): void {
  clearTimeout(jumpTimer)
  jumpTimer = setTimeout(() => { jumpTimer = undefined }, SETTLE_MS)
}

/** A scroll event: a jump still scrolling isn't settled yet. */
export function extendJump(): void {
  if (jumpTimer !== undefined) beginJump()
}

function release(): void {
  clearTimeout(jumpTimer)
  jumpTimer = undefined
  ownUntil = -Infinity
}

/** Forget all attribution state (tests: module state outlives a test's fake timers). */
export function resetScrollAttribution(): void {
  release()
  pursuits = 0
  lastInput = -Infinity
}

/** When the reader last gave scroll input, for the pursuit-cancel check. */
export function lastInputAt(): number {
  return lastInput
}

function editable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ''))
}

/** Capture-phase handler for {@link INPUT_EVENTS}: on reader scroll intent, stamps `lastInput` and ends a jump. */
export function onInput(e: Event): void {
  if (e.type === 'keydown') {
    const k = e as KeyboardEvent
    if (!SCROLL_KEYS.has(k.key) || editable(k.target)) return
  } else if (e.type === 'pointerdown') {
    // Only a press on the page's own scrollbar (the root element, or past the content width).
    const p = e as PointerEvent
    if (p.target !== document.documentElement && p.clientX < document.documentElement.clientWidth) return
  }
  lastInput = performance.now()
  release()
}
