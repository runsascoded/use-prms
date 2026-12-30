/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { memo } from 'react'
import { act, renderHook, render } from '@testing-library/react'
import {
  useSectionSpy,
  useSectionInView,
  jumpToSection,
  sectionHref,
  withoutSection,
  type NavSource,
  type NavType,
  type SectionMode,
} from './index.js'
import { useUrlState, stringParam, setDefaultStrategy, queryStrategy, hashStrategy, reflectParams, reflectUnknown, __resetRegistry } from '../index.js'
import { resetScrollAttribution } from './userScroll.js'

const navAt = (
  { search = '', hash = '', pathname = '/', key = 'default', navType = 'POP' as NavType } = {},
): NavSource => ({ location: { pathname, search, hash, key }, navType })

// Section id ↔ param value: `sec-a` ↔ `a`.
const prefixed: SectionMode = {
  kind: 'param',
  key: 's',
  encode: id => id.replace(/^sec-/, ''),
  decode: v => `sec-${v}`,
}

function addSections(ids: string[]): void {
  for (const id of ids) {
    const el = document.createElement('section')
    el.id = id
    document.body.appendChild(el)
  }
}

beforeEach(() => {
  resetScrollAttribution()
  window.history.replaceState({}, '', '/')
  document.body.innerHTML = ''
  // happy-dom lacks these scroll APIs.
  Element.prototype.scrollIntoView = () => {}
  window.scrollTo = (() => {}) as typeof window.scrollTo
})

afterEach(() => {
  setDefaultStrategy(queryStrategy)
  vi.restoreAllMocks()
})

describe('mode resolution', () => {
  it('under use-prms/hash, no default mode: inert + dev warning', () => {
    setDefaultStrategy(hashStrategy)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    window.history.replaceState({}, '', '/#e&c=5')
    renderHook(() => useSectionSpy({ sections: ['sec-a'], nav: navAt({ hash: '#e&c=5' }) }))
    expect(warn.mock.calls).toEqual([
      ['useSectionSpy: no default mode under use-prms/hash (the fragment holds params). Pass mode: { kind: "param" }. Spy inert.'],
    ])
    // Inert: the hash is untouched.
    expect(window.location.hash).toBe('#e&c=5')
  })

  it('under use-prms (query), the default mode is fragment', () => {
    addSections(['sec-a'])
    renderHook(() => useSectionSpy({ sections: ['sec-a'], nav: navAt() }))
    // fragment mode → jumpToSection writes a bare `#id`.
    jumpToSection('sec-a')
    expect(window.location.hash).toBe('#sec-a')
    expect(window.location.search).toBe('')
  })
})

describe('sectionHref / withoutSection', () => {
  it('param mode (query): href sets `?s=`, withoutSection strips it, both preserve other params', () => {
    window.history.replaceState({}, '', '/?x=1')
    renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: prefixed, nav: navAt({ search: '?x=1' }) }))
    expect(sectionHref('sec-a')).toBe('/?x=1&s=a')
    expect(withoutSection('?x=1&s=a')).toBe('?x=1')
    expect(withoutSection('?x=1')).toBe('?x=1')
  })

  it('fragment mode: href is a bare `#id`; withoutSection is a no-op', () => {
    window.history.replaceState({}, '', '/?x=1')
    renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: { kind: 'fragment' }, nav: navAt({ search: '?x=1' }) }))
    expect(sectionHref('sec-a')).toBe('/?x=1#sec-a')
    expect(withoutSection('?x=1#sec-a')).toBe('?x=1#sec-a')
  })

  it('param mode (hash location): href writes the section into the hash alongside app params', () => {
    window.history.replaceState({}, '', '/?e&c=5')
    const hashParam: SectionMode = { kind: 'param', key: 's', location: 'hash' }
    renderHook(() => useSectionSpy({ sections: ['boolean'], mode: hashParam, nav: navAt({ search: '?e&c=5' }) }))
    // Preserves `?e&c=5` in the search and adds `#s=boolean`.
    expect(sectionHref('boolean')).toBe('/?e&c=5#s=boolean')
  })
})

describe('silent writes', () => {
  it('a jump does not re-render a useUrlState consumer, and the URL is exact', () => {
    window.history.replaceState({}, '', '/?x=1')
    addSections(['sec-a'])
    let renders = 0
    function App() {
      renders++
      useUrlState('x', stringParam())
      useSectionSpy({ sections: ['sec-a'], mode: prefixed, nav: navAt({ search: '?x=1' }) })
      return null
    }
    render(<App />)
    const before = renders
    jumpToSection('sec-a')
    // Silent write: no use-prms:locationchange dispatched → no re-render.
    expect(renders).toBe(before)
    expect(window.location.search).toBe('?x=1&s=a')
  })
})

describe('fragment adoption (param mode)', () => {
  it('adopts a `#sec-a` fragment naming a known section into `?s=a`, dropping the fragment', () => {
    window.history.replaceState({}, '', '/#sec-a')
    addSections(['sec-a'])
    renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: prefixed, nav: navAt({ hash: '#sec-a' }) }))
    expect(window.location.hash).toBe('')
    expect(window.location.search).toBe('?s=a')
  })

  it('does not adopt a fragment that names no known section', () => {
    window.history.replaceState({}, '', '/#unknown')
    addSections(['sec-a'])
    renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: prefixed, nav: navAt({ hash: '#unknown' }) }))
    expect(window.location.hash).toBe('#unknown')
    expect(window.location.search).toBe('')
  })
})

describe('same-path navigation from stale router state', () => {
  const ids = ['sec-a', 'sec-b', 'sec-c']
  // Load at `?s=b`, then the reader moves the live section to `c` without the
  // router seeing (a jump writes silently, as a reader scroll does).
  function loadThenMoveToC(write: 'replace' | 'off') {
    window.history.replaceState({}, '', '/?s=b')
    addSections(ids)
    const hook = renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, write, nav }); return useSectionInView() },
      { initialProps: { nav: navAt({ search: '?s=b' }) } },
    )
    act(() => jumpToSection('sec-c'))
    expect(window.location.search).toBe('?s=c')
    return hook
  }

  it('a navigation carrying the stale section rewrites the URL back to the live one', () => {
    const { result, rerender } = loadThenMoveToC('replace')
    // e.g. `navigate({ search })` built from the router's (stale) `?s=b`.
    window.history.replaceState(window.history.state, '', '/?s=b')
    rerender({ nav: navAt({ search: '?s=b', key: 'k1', navType: 'PUSH' }) })
    expect(window.location.search).toBe('?s=c')
    expect(result.current).toBe('sec-c')
  })

  it('with write: "off", the router\'s section is adopted (the URL is not the spy\'s)', () => {
    const { result, rerender } = loadThenMoveToC('off')
    window.history.replaceState(window.history.state, '', '/?s=b')
    rerender({ nav: navAt({ search: '?s=b', key: 'k1', navType: 'PUSH' }) })
    expect(window.location.search).toBe('?s=b')
    expect(result.current).toBe('sec-b')
  })
})

describe('useSectionInView subscribers', () => {
  it('are notified when a navigation changes the section', () => {
    window.history.replaceState({}, '', '/?s=a')
    addSections(['sec-a', 'sec-b'])
    const seen: string[] = []
    // Memoized with no props: it re-renders only via its store subscription.
    const Reader = memo(function Reader() { seen.push(useSectionInView()); return null })
    function Host({ nav }: { nav: NavSource }) {
      useSectionSpy({ sections: ['sec-a', 'sec-b'], mode: prefixed, nav })
      return <Reader />
    }
    const { rerender } = render(<Host nav={navAt({ search: '?s=a' })} />)
    window.history.replaceState(window.history.state, '', '/?s=b')
    rerender(<Host nav={navAt({ search: '?s=b', key: 'k1', navType: 'PUSH' })} />)
    expect(seen[seen.length - 1]).toBe('sec-b')
  })
})

describe('mode identity', () => {
  it('an inline mode literal binds the scroll listener once across re-renders', () => {
    addSections(['sec-a'])
    const add = vi.spyOn(window, 'addEventListener')
    const { rerender } = renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: { kind: 'param', key: 's' }, nav: navAt() }))
    rerender()
    rerender()
    expect(add.mock.calls.filter(([type]) => type === 'scroll').length).toBe(1)
  })
})

describe('scroll attribution', () => {
  // vh 900, page 3000 (maxY 2100), header line at 150. Document tops a 200,
  // b 1000, c 1800, so the in-view section is a from scrollY 50, b from 850,
  // c from 1650 (no bottom slide: each reaches the line).
  const ids = ['sec-a', 'sec-b', 'sec-c']
  const tops: Record<string, number> = { 'sec-a': 200, 'sec-b': 1000, 'sec-c': 1800 }
  let y = 0
  let height = 3000
  const saved: [object, string, PropertyDescriptor | undefined][] = []
  const stub = (obj: object, prop: string, desc: PropertyDescriptor) => {
    saved.push([obj, prop, Object.getOwnPropertyDescriptor(obj, prop)])
    Object.defineProperty(obj, prop, { configurable: true, ...desc })
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    y = 0
    height = 3000
    stub(window, 'innerHeight', { value: 900 })
    stub(window, 'scrollY', { get: () => y })
    stub(document.documentElement, 'scrollHeight', { get: () => height })
    addSections(ids)
    for (const id of ids) {
      document.getElementById(id)!.getBoundingClientRect = () => ({ top: tops[id] - y }) as DOMRect
    }
  })

  afterEach(() => {
    vi.useRealTimers()
    for (const [obj, prop, desc] of saved.splice(0).reverse()) {
      if (desc) Object.defineProperty(obj, prop, desc)
      else delete (obj as Record<string, unknown>)[prop]
    }
  })

  /** Move the page and fire `scroll` (no input event, as with Vimium or find-in-page), then let a frame run. */
  const scrollTo = (to: number) => {
    act(() => {
      y = to
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(20)
    })
  }
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
  const mount = (search = '') => {
    window.history.replaceState({}, '', `/${search}`)
    return renderHook(() => {
      useSectionSpy({ sections: ids, mode: prefixed, nav: navAt({ search }) })
      return useSectionInView()
    })
  }

  it('a scroll with no reader input names the in-view section; at the top, none', () => {
    const { result } = mount()
    scrollTo(900)
    wait(200)
    expect([window.location.search, result.current]).toEqual(['?s=b', 'sec-b'])
    scrollTo(0)
    wait(200)
    expect([window.location.search, result.current]).toEqual(['', ''])
  })

  it('a burst ending inside the write throttle still names the final section', () => {
    mount()
    wait(1000)  // past the page's first 100ms, where the old `lastWrite = 0` throttled every write
    // Reader input, so the old input-whitelist rule also counts these as the reader's.
    window.dispatchEvent(new Event('wheel'))
    scrollTo(900)
    expect(window.location.search).toBe('?s=b')
    scrollTo(1700)  // within 100ms of the write above: throttled
    wait(200)
    expect(window.location.search).toBe('?s=c')
  })

  it('scrolls during a pursuit (deep link) name nothing', () => {
    // scrollIntoView is a no-op here, so the pursuit of `c` never settles.
    const { result } = mount('?s=c')
    scrollTo(900)
    wait(200)
    expect([window.location.search, result.current]).toEqual(['?s=c', 'sec-c'])
  })

  it("a jump's smooth scroll names nothing; once it settles, scrolls name sections again", () => {
    const { result } = mount()
    act(() => jumpToSection('sec-c'))
    for (const to of [300, 900, 1500, 1700]) { scrollTo(to); wait(16) }
    wait(300)
    expect([window.location.search, result.current]).toEqual(['?s=c', 'sec-c'])
    scrollTo(900)
    wait(200)
    expect([window.location.search, result.current]).toEqual(['?s=b', 'sec-b'])
  })

  it('Back from an adopted `#id` anchor restores the pre-click position, not the anchor target', () => {
    const { result, rerender } = renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, nav }); return useSectionInView() },
      { initialProps: { nav: navAt() } },
    )
    const preClick = window.history.state as object
    // The browser's fragment navigation: a new entry (no state) and `popstate`,
    // then its native scroll, all before the router (a transition) re-renders.
    act(() => {
      window.history.pushState(null, '', '/#sec-b')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    scrollTo(1000)
    rerender({ nav: navAt({ hash: '#sec-b' }) })
    wait(300)
    const scrolls = vi.fn()
    window.scrollTo = scrolls as unknown as typeof window.scrollTo
    // Back: the pre-click entry is current again.
    act(() => {
      window.history.replaceState(preClick, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    rerender({ nav: navAt() })
    expect([window.location.search, result.current, scrolls.mock.calls[0]]).toEqual(['', '', [{ top: 0, behavior: 'instant' }]])
  })

  it("a param write's popstate the router commits after the reader moved on doesn't scroll back", () => {
    const { result, rerender } = renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, nav }); return useSectionInView() },
      { initialProps: { nav: navAt() } },
    )
    scrollTo(900)
    wait(200)
    expect(window.location.search).toBe('?s=b')
    const scrolled: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id) }
    // `writeParams`: the same entry (state copied, so the same key), then a
    // synthetic `popstate` carrying `?s=b`.
    act(() => {
      window.history.replaceState({ ...window.history.state }, '', '/?s=b&x=1')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    // The reader reaches `c` before a slow render commits the router's change.
    scrollTo(1700)
    wait(200)
    expect(window.location.search).toBe('?s=c&x=1')
    rerender({ nav: navAt({ search: '?s=b&x=1' }) })
    wait(500)
    expect([scrolled, window.location.search, result.current]).toEqual([[], '?s=c&x=1', 'sec-c'])
  })

  describe('focus when a pursuit settles', () => {
    // A pursuit settles once its section stays parked (top 0) with the page height unchanged.
    let growing = false
    beforeEach(() => {
      growing = false
      stub(document.documentElement, 'scrollHeight', { get: () => (growing ? (height += 10) : height) })
      Element.prototype.scrollIntoView = function (this: Element) { y = tops[this.id] }
    })
    const sectionC = () => document.getElementById('sec-c')!

    it('with focus untouched, the section is focused and marked', () => {
      mount('?s=c')
      wait(1000)
      expect([document.activeElement?.id, sectionC().hasAttribute('data-section-target')]).toEqual(['sec-c', true])
    })

    it('a control the reader focuses meanwhile keeps focus, through a re-arm; the section is still marked', () => {
      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.id = 'week'
      sectionC().appendChild(radio)
      growing = true
      window.history.replaceState({}, '', '/?s=c')
      const { rerender } = renderHook(
        ({ deps }) => useSectionSpy({ sections: ids, mode: prefixed, nav: navAt({ search: '?s=c' }), deps }),
        { initialProps: { deps: [0] } },
      )
      wait(500)
      expect(sectionC().hasAttribute('data-section-target')).toBe(false)
      // A key in an `<input>` isn't the reader scrolling, so the pursuit goes on.
      act(() => {
        radio.focus()
        radio.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      })
      // The key's write redraws content: the pursuit re-arms, then the layout settles.
      rerender({ deps: [1] })
      growing = false
      wait(1000)
      expect([document.activeElement?.id, sectionC().hasAttribute('data-section-target')]).toEqual(['week', true])
    })
  })

  describe("a scroll the spy didn't make, during a pursuit", () => {
    // The page grows on every read while `growing`, so the pursuit of `?s=c`
    // stays open; `scrollIntoView` parks a section at the top, as far as the page allows.
    const tops0 = { ...tops }
    let growing = true
    let scrolled: string[] = []
    beforeEach(() => {
      growing = true
      scrolled = []
      stub(document.documentElement, 'scrollHeight', { get: () => (growing ? (height += 10) : height) })
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id)
        y = Math.min(tops[this.id], height - 900)
      }
    })
    afterEach(() => { Object.assign(tops, tops0) })

    const positions = () => JSON.parse(sessionStorage.getItem('use-prms:sections:pos') ?? '{}') as Record<string, number>
    const entryKey = () => (window.history.state as { upKey: string }).upKey
    const marked = () => document.getElementById('sec-c')!.hasAttribute('data-section-target')
    /** Move the page with no input event the spy counts (an app's `scrollBy`, find-in-page, Vimium). */
    const moveTo = (to: number) => act(() => { y = to; window.dispatchEvent(new Event('scroll')) })
    /** Stop the page growing, and give an open pursuit time to settle. */
    const settle = () => { growing = false; wait(1500) }

    it('ends the pursuit, names the section in view and saves the position, even if content re-arms it first', () => {
      window.history.replaceState({}, '', '/?s=c')
      const { result, rerender } = renderHook(
        ({ deps }) => { useSectionSpy({ sections: ids, mode: prefixed, nav: navAt({ search: '?s=c' }), deps }); return useSectionInView() },
        { initialProps: { deps: [0] } },
      )
      wait(600)
      expect([y, marked()]).toEqual([1800, false])
      scrolled = []
      moveTo(900)
      rerender({ deps: [1] })
      settle()
      expect([y, scrolled, window.location.search, result.current, positions()[entryKey()], marked()])
        .toEqual([900, [], '?s=b', 'sec-b', 900, false])
    })

    it('an outside scroll while content above the section is still landing ends the pursuit too', () => {
      const { result } = mount('?s=c')
      wait(600)
      scrolled = []
      // Between two nudges: the section moves down 100px, and an app scrolls the page up.
      act(() => { tops['sec-c'] += 100 })
      moveTo(900)
      settle()
      expect([y, scrolled, window.location.search, result.current, marked()]).toEqual([900, [], '?s=b', 'sec-b', false])
    })

    it('a re-arm after the pursuit settled and the reader scrolled away leaves the page there', () => {
      window.history.replaceState({}, '', '/?s=c')
      const { result, rerender } = renderHook(
        ({ deps }) => { useSectionSpy({ sections: ids, mode: prefixed, nav: navAt({ search: '?s=c' }), deps }); return useSectionInView() },
        { initialProps: { deps: [0] } },
      )
      settle()
      expect([y, marked()]).toEqual([1800, true])
      window.dispatchEvent(new Event('wheel'))
      scrollTo(900)
      wait(200)
      scrolled = []
      // Late content changes `deps`, re-arming the (settled) pursuit.
      rerender({ deps: [1] })
      wait(1000)
      expect([y, scrolled, window.location.search, result.current]).toEqual([900, [], '?s=b', 'sec-b'])
    })

    it('Tab to a control far from the section: the page stays where focus took it', () => {
      const far = document.createElement('button')
      far.id = 'far'
      document.getElementById('sec-b')!.appendChild(far)
      const { result } = mount('?s=c')
      wait(600)
      scrolled = []
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
        far.focus()
        // The browser scrolls the focused control into view.
        y = 1000
        window.dispatchEvent(new Event('scroll'))
      })
      settle()
      expect([y, scrolled, window.location.search, result.current, document.activeElement?.id, marked()])
        .toEqual([1000, [], '?s=b', 'sec-b', 'far', false])
    })

    it('content above the section grows: the pursuit re-parks it, then settles (guard)', () => {
      const { result } = mount('?s=c')
      wait(600)
      act(() => { tops['sec-c'] += 300 })
      settle()
      expect([y, window.location.search, result.current, marked()]).toEqual([2100, '?s=c', 'sec-c', true])
    })

    it('scroll anchoring moves the page with the section: the pursuit goes on (guard)', () => {
      const { result } = mount('?s=c')
      wait(600)
      act(() => { tops['sec-c'] += 300 })
      moveTo(2100)
      settle()
      expect([y, window.location.search, result.current, marked()]).toEqual([2100, '?s=c', 'sec-c', true])
    })

    it('the page shrinks and clamps scrollY to its new bottom: the pursuit goes on (guard)', () => {
      const { result } = mount('?s=c')
      wait(600)
      growing = false
      height = 2500
      moveTo(1600)
      wait(300)
      // Content lands again, and the section can park.
      height = 3000
      settle()
      expect([y, window.location.search, result.current, marked()]).toEqual([1800, '?s=c', 'sec-c', true])
    })
  })

  it('a shrinking page clamping scrollY neither names a section nor saves the position', () => {
    mount()
    scrollTo(1700)
    wait(200)
    const key = (window.history.state as { upKey: string }).upKey
    const positions = () => JSON.parse(sessionStorage.getItem('use-prms:sections:pos') ?? '{}') as Record<string, number>
    expect([window.location.search, positions()[key]]).toEqual(['?s=c', 1700])
    height = 1000
    scrollTo(100)
    wait(200)
    expect([window.location.search, positions()[key]]).toEqual(['?s=c', 1700])
  })

  it('a reader scroll after the page shrank (not a clamp) names the section and saves the position', () => {
    mount()
    scrollTo(1700)
    wait(200)
    const key = (window.history.state as { upKey: string }).upKey
    const positions = () => JSON.parse(sessionStorage.getItem('use-prms:sections:pos') ?? '{}') as Record<string, number>
    // Content resizes between scrolls (e.g. text rewrapping after a URL write), with no scroll of its own.
    height = 2900
    scrollTo(900)
    wait(200)
    expect([window.location.search, positions()[key]]).toEqual(['?s=b', 900])
    // Down to the new bottom (maxY 1900): the reader's, not a clamp.
    height = 2800
    scrollTo(1900)
    wait(200)
    expect([window.location.search, positions()[key]]).toEqual(['?s=c', 1900])
  })
})

describe('fragment adoption after first render (param mode)', () => {
  const ids = ['sec-a', 'sec-b']
  const mount = (opts: { aliases?: Record<string, string> } = {}) => {
    addSections(ids)
    return renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, aliases: opts.aliases, nav }); return useSectionInView() },
      { initialProps: { nav: navAt() } },
    )
  }
  // The browser's fragment navigation: a new entry, then `popstate` (a POP to the router).
  const followFragment = (rerender: (p: { nav: NavSource }) => void, hash: string) => {
    window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`)
    rerender({ nav: navAt({ search: window.location.search, hash, navType: 'POP' }) })
  }

  it('a plain `#sec-b` link is adopted into `?s=b` (hash dropped) and jumped to', () => {
    const jumps = vi.fn()
    Element.prototype.scrollIntoView = jumps
    const { result, rerender } = mount()
    followFragment(rerender, '#sec-b')
    expect([window.location.search, window.location.hash, result.current, jumps.mock.calls.length > 0])
      .toEqual(['?s=b', '', 'sec-b', true])
  })

  it('an alias fragment canonicalizes', () => {
    const { result, rerender } = mount({ aliases: { 'sec-old': 'sec-b' } })
    followFragment(rerender, '#sec-old')
    expect([window.location.search, window.location.hash, result.current]).toEqual(['?s=b', '', 'sec-b'])
  })

  it('a fragment naming no section is left alone', () => {
    const { result, rerender } = mount()
    followFragment(rerender, '#note')
    expect([window.location.search, window.location.hash, result.current]).toEqual(['', '#note', ''])
  })

  it('a fragment naming no section keeps the browser\'s scroll, though the new entry carries `?s=`', () => {
    window.history.replaceState({}, '', '/?s=a')
    addSections(ids)
    const { result, rerender } = renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, nav }); return useSectionInView() },
      { initialProps: { nav: navAt({ search: '?s=a' }) } },
    )
    const jumps = vi.fn()
    Element.prototype.scrollIntoView = jumps
    followFragment(rerender, '#note')
    expect([window.location.search, window.location.hash, result.current, jumps.mock.calls.length])
      .toEqual(['?s=a', '#note', 'sec-a', 0])
  })

  it('a router navigation carrying the adopted (stale) hash strips it without jumping', () => {
    const { result, rerender } = mount()
    followFragment(rerender, '#sec-b')
    const jumps = vi.fn()
    Element.prototype.scrollIntoView = jumps
    // e.g. `navigate({ ...location, search: '?x=1' })`: the router's location still holds `#sec-b`.
    window.history.pushState(null, '', '/?x=1#sec-b')
    rerender({ nav: navAt({ search: '?x=1', hash: '#sec-b', key: 'k2', navType: 'PUSH' }) })
    expect([window.location.search, window.location.hash, result.current, jumps.mock.calls.length])
      .toEqual(['?x=1&s=b', '', 'sec-b', 0])
  })
})

describe('a redirect carrying a section fragment', () => {
  it('lands on the section: e.g. `/c/x#sec-b` redirecting (`<Navigate replace>`) to `/x#sec-b`', () => {
    const ids = ['sec-a', 'sec-b']
    window.history.replaceState({}, '', '/c/x#sec-b')
    addSections(ids)
    const { result, rerender } = renderHook(
      ({ nav }) => { useSectionSpy({ sections: ids, mode: prefixed, nav }); return useSectionInView() },
      { initialProps: { nav: navAt({ pathname: '/c/x', hash: '#sec-b' }) } },
    )
    const jumps = vi.fn()
    Element.prototype.scrollIntoView = jumps
    // The router never saw the first render's silent adoption, so it redirects with the original hash.
    window.history.replaceState(null, '', '/x#sec-b')
    rerender({ nav: navAt({ pathname: '/x', hash: '#sec-b', key: 'k2', navType: 'REPLACE' }) })
    const { pathname, search, hash } = window.location
    expect([pathname, search, hash, result.current, jumps.mock.calls.length > 0])
      .toEqual(['/x', '?s=b', '', 'sec-b', true])
  })
})

describe('spy writes drop a section-id hash', () => {
  it('sectionHref drops a section or alias hash and keeps any other', () => {
    addSections(['sec-a', 'sec-b'])
    renderHook(() => useSectionSpy({ sections: ['sec-a', 'sec-b'], mode: prefixed, aliases: { 'sec-old': 'sec-b' }, nav: navAt({ search: '?x=1' }) }))
    const hrefs = ['#sec-b', '#sec-old', '#note'].map(hash => {
      window.history.replaceState(window.history.state, '', `/?x=1${hash}`)
      return sectionHref('sec-a')
    })
    expect(hrefs).toEqual(['/?x=1&s=a', '/?x=1&s=a', '/?x=1&s=a#note'])
  })
})

describe('reflection', () => {
  beforeEach(() => __resetRegistry())

  const sectionRow = () => {
    const row = reflectParams().find(p => p.key === 's')
    if (!row) return undefined
    const { label, values, state, raw, canonical, value, valueLabel } = row
    return { label, values, state, raw, canonical, value, valueLabel }
  }

  it("param mode registers the section key, labeling each section's value with its title, else its id", () => {
    window.history.replaceState({}, '', '/?s=b')
    addSections(['sec-a', 'sec-b'])
    renderHook(() => useSectionSpy({
      sections: ['sec-a', 'sec-b'],
      mode: prefixed,
      titles: { 'sec-a': 'Alpha' },
      nav: navAt({ search: '?s=b' }),
    }))
    expect(sectionRow()).toEqual({
      label: 'Section',
      values: { a: 'Alpha', b: 'sec-b' },
      state: 'canonical',
      raw: 'b',
      canonical: undefined,
      value: 'sec-b',
      valueLabel: 'sec-b',
    })
    expect(reflectUnknown()).toEqual([])

    window.history.replaceState({}, '', '/?s=a')
    expect(sectionRow()?.valueLabel).toBe('Alpha')
  })

  it('an alias is stale (canonicalizing to its section), an unknown value malformed', () => {
    addSections(['sec-a'])
    renderHook(() => useSectionSpy({ sections: ['sec-a'], mode: prefixed, aliases: { 'sec-old': 'sec-a' }, nav: navAt() }))
    const classify = (search: string) => {
      window.history.replaceState({}, '', `/${search}`)
      const row = sectionRow()!
      return [row.state, row.canonical, row.value]
    }
    expect([classify('?s=old'), classify('?s=zzz'), classify('')]).toEqual([
      ['stale', 'a', 'sec-a'],
      ['malformed', undefined, ''],
      ['absent', undefined, ''],
    ])
  })

  it('`describe` sets its copy; unmounting unregisters it', () => {
    window.history.replaceState({}, '', '/?s=a')
    addSections(['sec-a'])
    const { unmount } = renderHook(() => useSectionSpy({
      sections: ['sec-a'],
      mode: prefixed,
      describe: { label: 'Chart', description: 'The chart in view' },
      nav: navAt({ search: '?s=a' }),
    }))
    const row = reflectParams().find(p => p.key === 's')!
    expect([row.label, row.description]).toEqual(['Chart', 'The chart in view'])
    unmount()
    expect([sectionRow(), reflectUnknown()]).toEqual([undefined, [{ key: 's', raw: 'a' }]])
  })

  it('fragment mode registers nothing', () => {
    addSections(['sec-a'])
    renderHook(() => useSectionSpy({ sections: ['sec-a'], nav: navAt() }))
    expect(reflectParams()).toEqual([])
  })
})
