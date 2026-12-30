import { test, expect, type Page } from '@playwright/test'

// The section spy writes the URL silently (it bypasses the router), so these
// tests read `page.url()` / `window.location`, not react-router state.

// How far a section's top sits from where it parks (its `scroll-margin-top`).
const parkOffset = (page: Page, id: string) => page.evaluate((id: string) => {
  const el = document.getElementById(id)!
  const smt = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  return Math.round(el.getBoundingClientRect().top - smt)
}, id)

// The map's remote style lands ~1s after load and MapLibre builds it on the
// main thread (software GL in headless Chromium: a ~3s stall), racing the
// scroll assertions. These tests don't need the map, so leave it inert, as on CI.
test.beforeEach(async ({ page }) => {
  await page.route('**//basemaps.cartocdn.com/**', route => route.abort())
})

test.describe('Section spy (/ route, param mode)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('any scroll names the in-view section, with or without reader input; the top names none', async ({ page }) => {
    // No input event precedes these scrolls, as with Vimium, find-in-page or an app's `scrollTo`.
    await page.evaluate(() => {
      const el = document.getElementById('section-codes')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60)
    })
    await expect.poll(() => new URL(page.url()).search).toBe('?s=codes')
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => new URL(page.url()).search).toBe('')

    // Reader scroll to the bottom: the last section (map) is named.
    // From the right gutter: over the map, MapLibre would take the wheel as a zoom (writing `ll`).
    await page.mouse.move(1260, 450)
    await page.mouse.wheel(0, 40000)
    await expect.poll(() => new URL(page.url()).search).toBe('?s=map')
  })

  test('a scroll after the page shrinks (not a clamp) still names the section', async ({ page }) => {
    // Content resizing between scrolls, as when the demo's text rewraps after a URL write (on Linux CI).
    // A spacer grows the page, a scroll records that height, then the spacer goes
    // (below the viewport, so no scroll of its own): the reader's next scroll follows a shrink.
    await page.evaluate(() => {
      const spacer = document.createElement('div')
      spacer.id = 'spacer'
      spacer.style.height = '500px'
      document.body.append(spacer)
    })
    await page.evaluate(() => window.scrollTo(0, 1))
    await page.waitForTimeout(200)
    await page.evaluate(() => document.getElementById('spacer')!.remove())
    await page.mouse.move(1260, 450)
    await page.mouse.wheel(0, 40000)
    await expect.poll(() => new URL(page.url()).search).toBe('?s=map')
  })

  test('End from the top names the last section, not one passed on the way', async ({ page }) => {
    // `End` targets the page height at keypress; late-loading header badges
    // growing the page mid-scroll would leave it short of the bottom.
    await page.waitForFunction(() => [...document.images].every(img => img.complete))
    await page.keyboard.press('End')
    await expect.poll(() => new URL(page.url()).search).toBe('?s=map')
    // Settled: no later write moves it.
    await page.waitForTimeout(500)
    expect(new URL(page.url()).search).toBe('?s=map')
  })

  test('a TOC click jumps and names the section', async ({ page }) => {
    await page.getByRole('link', { name: 'Alias' }).click()
    await expect.poll(() => new URL(page.url()).search).toBe('?s=alias')
    // The clicked section jumps to the top of the viewport (one-shot smooth
    // scroll; exact parking is covered by the deep-link test).
    await expect.poll(() => parkOffset(page, 'section-alias'), { timeout: 5000 }).toBeLessThan(120)
  })

  test('a deep link lands its section parked under the header', async ({ page }) => {
    await page.goto('/?s=dates')
    await expect.poll(() => parkOffset(page, 'section-dates'), { timeout: 5000 }).toBeLessThan(4)
  })

  test('back / forward restores scroll position', async ({ page }) => {
    // Reader-scroll down so a position is saved for this entry.
    await page.mouse.move(650, 450)
    await page.mouse.wheel(0, 2500)
    await expect.poll(() => new URL(page.url()).search).not.toBe('')
    const y = await page.evaluate(() => Math.round(window.scrollY))
    expect(y).toBeGreaterThan(1000)

    // Navigate to /hash (a new history entry), then back.
    // Dispatch the click rather than `click()`: Playwright first scrolls the
    // (near-top) link into view, and within a second of the wheel the spy
    // reads that as the reader scrolling up to it — saving ~89 as the position.
    await page.getByRole('link', { name: 'Hash params are also supported.' }).dispatchEvent('click')
    await expect(page).toHaveURL(/\/hash/)
    await page.goBack()

    await expect.poll(
      () => page.evaluate(() => Math.round(window.scrollY)),
      { timeout: 5000 },
    ).toBeGreaterThan(y - 10)
  })
})

test.describe('In-page `#id` anchors (param mode)', () => {
  // Plain `<a href="#…">` links in the spy panel, not `SectionLink`s. Clicks are
  // dispatched so Playwright doesn't first scroll the link into view (which
  // would name a section and change the entry Back returns to).
  const search = (page: Page) => page.evaluate(() => location.search + location.hash)
  const anchor = (page: Page, href: string) => page.locator(`#spy-anchors a[href="${href}"]`)

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('a plain section anchor is adopted into `?s=` (no hash), lands its section, and Back returns', async ({ page }) => {
    await anchor(page, '#section-dates').dispatchEvent('click')
    await expect.poll(() => search(page)).toBe('?s=dates')
    await expect.poll(() => parkOffset(page, 'section-dates'), { timeout: 5000 }).toBeLessThan(4)
    await page.goBack()
    await expect.poll(() => search(page)).toBe('')
  })

  test('after an anchor, scrolling elsewhere leaves no stale hash; a reload lands on the live section', async ({ page }) => {
    await anchor(page, '#section-dates').dispatchEvent('click')
    await expect.poll(() => search(page)).toBe('?s=dates')
    // The reader takes over (a wheel tick ends the anchor's pursuit), then scrolls to codes.
    await page.mouse.move(1260, 450)
    await page.mouse.wheel(0, 10)
    await page.evaluate(() => {
      const el = document.getElementById('section-codes')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60)
    })
    await expect.poll(() => search(page)).toBe('?s=codes')
    await page.reload()
    await expect.poll(() => parkOffset(page, 'section-codes'), { timeout: 5000 }).toBeLessThan(4)
    expect(await search(page)).toBe('?s=codes')
  })

  test('an alias anchor canonicalizes', async ({ page }) => {
    await anchor(page, '#section-date-set').dispatchEvent('click')
    await expect.poll(() => search(page)).toBe('?s=dates')
    await expect.poll(() => parkOffset(page, 'section-dates'), { timeout: 5000 }).toBeLessThan(4)
  })

  test('a fragment naming no section keeps the browser\'s scroll, and spy writes keep the fragment', async ({ page }) => {
    // Start with a section named: the browser's new entry carries `?s=codes` along.
    await page.evaluate(() => {
      const el = document.getElementById('section-codes')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60)
    })
    await expect.poll(() => search(page)).toBe('?s=codes')
    await anchor(page, '#spy-anchors').dispatchEvent('click')
    // The browser scrolls to it, and the spy names the section that's now in view.
    await expect.poll(() => search(page)).toBe('?s=sections#spy-anchors')
    await page.waitForTimeout(600)
    // `+ 0`: a fractional top just above 0 rounds to -0, which `toEqual` tells from 0.
    const anchorTop = await page.evaluate(() => Math.round(document.getElementById('spy-anchors')!.getBoundingClientRect().top) + 0)
    expect([await search(page), anchorTop]).toEqual(['?s=sections#spy-anchors', 0])
  })
})

test.describe('Section spy (/hash route)', () => {
  test('the section is written to the query, leaving hash params untouched', async ({ page }) => {
    await page.goto('/hash')
    // Set a hash param so there's something to protect. (Dispatched: `click()`
    // would first scroll the button into view, and that scroll names its section.)
    await page.getByRole('button', { name: 'Disabled' }).dispatchEvent('click')
    await expect(page).toHaveURL('/hash#e')

    // Reader scroll to the bottom → ?s=map added, #e preserved.
    // From the right gutter: over the map, MapLibre would take the wheel as a zoom (writing `ll`).
    await page.mouse.move(1260, 450)
    await page.mouse.wheel(0, 40000)
    await expect.poll(() => {
      const u = new URL(page.url())
      return u.search + u.hash
    }).toBe('?s=map#e')
  })

  test('fragment mode is disabled under /hash', async ({ page }) => {
    await page.goto('/hash')
    await expect(page.getByRole('button', { name: '#id' })).toBeDisabled()
  })
})

test.describe('A deep link pursued while content lands above it (param mode)', () => {
  // Content above the app grows for 3s after load, as on a page whose plots
  // land late, so the pursuit of `?s=codes` is still re-parking when these act.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const late = document.createElement('div')
        document.body.prepend(late)
        const start = performance.now()
        const iv = setInterval(() => {
          late.style.height = `${late.offsetHeight + 40}px`
          if (performance.now() - start > 3000) clearInterval(iv)
        }, 100)
      })
    })
    await page.goto('/?s=codes')
    await expect.poll(() => codesOffset(page)).toBe(0)
  })
  // `+ 0`: `Math.round` can give `-0`, which `toBe(0)` rejects.
  const codesOffset = async (page: Page) => (await parkOffset(page, 'section-codes')) + 0
  const marked = (page: Page) => page.evaluate(() => document.getElementById('section-codes')!.hasAttribute('data-section-target'))
  const focusedInView = (page: Page) => page.evaluate(() => {
    const r = document.activeElement!.getBoundingClientRect()
    return r.top >= 0 && r.bottom <= window.innerHeight
  })

  test('with nothing else scrolling, the section ends parked and marked (guard)', async ({ page }) => {
    await expect(page.locator('#section-codes[data-section-target]')).toHaveCount(1, { timeout: 10_000 })
    expect([await codesOffset(page), new URL(page.url()).search]).toEqual([0, '?s=codes'])
  })

  test("an app's `scrollBy` ends the pursuit: the page stays, and the URL names what's in view", async ({ page }) => {
    expect(await marked(page)).toBe(false)
    await page.evaluate(() => window.scrollBy(0, 900))
    await page.waitForTimeout(1500)
    expect([await codesOffset(page), await marked(page)]).toEqual([-900, false])
    expect(new URL(page.url()).search).not.toBe('?s=codes')
  })

  test('focusing a control far below ends the pursuit: the control stays in view', async ({ page }) => {
    expect(await marked(page)).toBe(false)
    // `focus()` without `preventScroll`: the browser scrolls the control into view, as for Tab.
    await page.locator('#section-flagpack button').first().focus()
    await page.waitForTimeout(1500)
    expect([await focusedInView(page), await marked(page)]).toEqual([true, false])
  })
})
