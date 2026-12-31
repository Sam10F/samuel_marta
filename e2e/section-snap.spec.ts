import { expect, test, type Locator, type Page } from '@playwright/test'
import { TINY_SWIPE_PX } from '../shared/section-snap'

const PHONE_WIDTH = 390
const WIDE_WIDTH = 1280
const VIEW_HEIGHT = 844
const SECTION_IDS = ['inicio', 'informacion-util', 'ubicacion', 'contacto', 'musica']

test.use({ hasTouch: true, viewport: { width: PHONE_WIDTH, height: VIEW_HEIGHT } })

interface SnapSection {
  id: string
  top: number
}

interface Point {
  x: number
  y: number
}

// locator.tap() waits for a click that never arrives while touch-action is pan-x.
async function dispatchTouch(page: Page, points: Point[]) {
  const first = points[0]
  if (!first) throw new Error('Falta el punto de toque.')
  const client = await page.context().newCDPSession(page)
  const touchPoints = (point: Point) => [{ x: Math.round(point.x), y: Math.round(point.y), id: 1 }]
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      modifiers: 0,
      touchPoints: touchPoints(first),
    })
    for (const point of points.slice(1)) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        modifiers: 0,
        touchPoints: touchPoints(point),
      })
    }
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      modifiers: 0,
      touchPoints: [],
    })
  } finally {
    await client.detach()
  }
}

async function tapAt(page: Page, point: Point) {
  const client = await page.context().newCDPSession(page)
  const touchPoints = [{ x: Math.round(point.x), y: Math.round(point.y), id: 1 }]
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      modifiers: 0,
      touchPoints,
    })
    await page.waitForTimeout(40)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      modifiers: 0,
      touchPoints: [],
    })
  } finally {
    await client.detach()
  }
}

async function centerOf(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox()
  if (!box) throw new Error(`No se ve ${await locator.evaluate((el) => el.tagName)}.`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function clearPoint(page: Page, preferred: Point): Promise<Point> {
  return page.evaluate(({ x, y }) => {
    function blocked(px: number, py: number) {
      const el = document.elementFromPoint(px, py)
      return Boolean(el?.closest('a, button, input, textarea, select, label'))
    }
    if (!blocked(x, y)) return { x, y }
    for (let dy = 16; dy < 240; dy += 16) {
      for (const sign of [-1, 1]) {
        const py = y + sign * dy
        if (py < 72 || py > window.innerHeight - 24) continue
        if (!blocked(x, py)) return { x, y: py }
      }
    }
    return { x, y }
  }, preferred)
}

function track(height: number, deltaY: number) {
  const margin = 80
  if (Math.abs(deltaY) < 80) {
    const startY = Math.round(height * 0.42)
    return { startY, endY: startY + deltaY }
  }
  if (deltaY < 0) {
    const endY = margin
    return { startY: Math.min(height - margin, endY - deltaY), endY }
  }
  const endY = height - margin
  return { startY: Math.max(margin, endY - deltaY), endY }
}

async function swipeVertical(
  page: Page,
  deltaY: number,
  options?: { steps?: number; pauseMs?: number; sampleAt?: number; onSample?: () => Promise<void> },
) {
  const height = page.viewportSize()?.height ?? VIEW_HEIGHT
  const width = page.viewportSize()?.width ?? PHONE_WIDTH
  const path = track(height, deltaY)
  const from = await clearPoint(page, { x: Math.round(width / 2), y: path.startY })
  const to = { x: from.x, y: from.y + (path.endY - path.startY) }
  const steps = options?.steps ?? 8
  const points: Point[] = [from]
  for (let step = 1; step <= steps; step += 1) {
    points.push({
      x: from.x,
      y: from.y + ((to.y - from.y) * step) / steps,
    })
  }
  const client = await page.context().newCDPSession(page)
  const touchPoints = (point: Point) => [{ x: Math.round(point.x), y: Math.round(point.y), id: 1 }]
  try {
    const first = points[0]
    if (!first) throw new Error('Falta el punto de toque.')
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      modifiers: 0,
      touchPoints: touchPoints(first),
    })
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index]
      if (!point) continue
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        modifiers: 0,
        touchPoints: touchPoints(point),
      })
      if (options?.sampleAt === index && options.onSample) await options.onSample()
      if ((options?.pauseMs ?? 16) > 0) await page.waitForTimeout(options?.pauseMs ?? 16)
    }
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      modifiers: 0,
      touchPoints: [],
    })
  } finally {
    await client.detach()
  }
}

async function openHome(page: Page, width: number) {
  await page.setViewportSize({ width, height: VIEW_HEIGHT })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana & Luis')
  await expect(page.locator('#contenido .page-section').first()).toBeVisible()
}

async function snapSections(page: Page): Promise<SnapSection[]> {
  return page.evaluate(() => {
    return [...document.querySelectorAll<HTMLElement>('#contenido .page-section')]
      .filter((el) => el.id && el.getClientRects().length > 0)
      .map((el) => {
        const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0
        return {
          id: el.id,
          top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - margin),
        }
      })
  })
}

function indexAt(scroll: number, sections: SnapSection[]) {
  let index = 0
  for (let i = 0; i < sections.length; i += 1) {
    if ((sections[i]?.top ?? 0) <= scroll + 1) index = i
  }
  return index
}

async function scrollY(page: Page) {
  return page.evaluate(() => window.scrollY)
}

async function touchAction(page: Page) {
  return page.evaluate(() => ({
    inline: document.documentElement.style.touchAction,
    computed: getComputedStyle(document.documentElement).touchAction,
  }))
}

async function expectTouchAction(page: Page, enabled: boolean) {
  await expect
    .poll(async () => (await touchAction(page)).inline, { timeout: 5_000 })
    .toBe(enabled ? 'pan-x pinch-zoom' : '')
  const action = await touchAction(page)
  if (enabled) expect(action.computed).toContain('pinch-zoom')
  else expect(action.computed === 'auto' || action.computed === '').toBeTruthy()
}

async function aligned(page: Page, id: string) {
  return page.evaluate((sectionId) => {
    const el = document.getElementById(sectionId)
    const bar = document.querySelector('.topbar')
    if (!el || !bar) return false
    const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - margin)
    if (Math.abs(window.scrollY - top) > 2) return false
    if (top <= 1) return true
    const gap = el.getBoundingClientRect().top - bar.getBoundingClientRect().bottom
    return Math.abs(gap) <= 2
  }, id)
}

async function expectSection(page: Page, id: string) {
  await expect.poll(async () => aligned(page, id), { timeout: 5_000 }).toBe(true)
}

async function expectSameSection(page: Page, id: string, top: number) {
  await expect.poll(async () => Math.abs((await scrollY(page)) - top) <= 2).toBe(true)
  expect(await aligned(page, id)).toBe(true)
}

test('a phone swipe moves one section and lands under the header', async ({ page }) => {
  await openHome(page, PHONE_WIDTH)
  const sections = await snapSections(page)
  expect(sections.map((section) => section.id)).toEqual(SECTION_IDS)
  await expectTouchAction(page, true)

  const margin = await page.evaluate(() => {
    const el = document.querySelector('#contenido .page-section')
    const bar = document.querySelector('.topbar')
    if (!el || !bar) return null
    return {
      margin: Number.parseFloat(getComputedStyle(el).scrollMarginTop),
      height: bar.getBoundingClientRect().height,
    }
  })
  expect(margin).toBeTruthy()
  expect(Math.abs((margin?.margin || 0) - (margin?.height || 0))).toBeLessThanOrEqual(1)

  const start = await scrollY(page)
  let mid = start
  await swipeVertical(page, -180, {
    sampleAt: 4,
    onSample: async () => {
      mid = await scrollY(page)
    },
  })
  expect(mid - start).toBeGreaterThan(40)
  const next = sections[1]
  if (!next) throw new Error('Falta la sección siguiente.')
  expect(mid).toBeLessThan(next.top - 40)
  await expectSection(page, next.id)
  await expect(
    page
      .getByRole('navigation', { name: 'Secciones' })
      .getByRole('link', { name: 'Información útil', exact: true }),
  ).toHaveAttribute('aria-current', 'location')

  const afterFirst = await snapSections(page)
  const second = afterFirst[indexAt(await scrollY(page), afterFirst) + 1]
  if (!second) throw new Error('Falta otra sección.')
  await swipeVertical(page, -180)
  await expectSection(page, second.id)

  const parked = await snapSections(page)
  const previous = parked[indexAt(await scrollY(page), parked) - 1]
  if (!previous) throw new Error('Falta la sección anterior.')
  await swipeVertical(page, 180)
  await expectSection(page, previous.id)
})

test('a long flick moves one section, and a tiny or sideways move stays', async ({ page }) => {
  await openHome(page, PHONE_WIDTH)
  const sections = await snapSections(page)
  const next = sections[1]
  const skipped = sections[2]
  if (!next || !skipped) throw new Error('Faltan secciones para el gesto.')

  await swipeVertical(page, -620, { steps: 4, pauseMs: 0 })
  await expectSection(page, next.id)
  expect(await aligned(page, skipped.id)).toBe(false)

  await swipeVertical(page, 180)
  await expectSection(page, sections[0]?.id || 'inicio')

  const home = await scrollY(page)
  await swipeVertical(page, -(TINY_SWIPE_PX - 6), { steps: 3, pauseMs: 16 })
  await expectSameSection(page, sections[0]?.id || 'inicio', home)

  const width = page.viewportSize()?.width ?? PHONE_WIDTH
  const height = page.viewportSize()?.height ?? VIEW_HEIGHT
  const from = await clearPoint(page, { x: Math.round(width / 2), y: Math.round(height * 0.42) })
  await dispatchTouch(page, [
    from,
    { x: from.x + 40, y: from.y - 4 },
    { x: from.x + 150, y: from.y - 12 },
  ])
  await page.waitForTimeout(500)
  await expectSameSection(page, sections[0]?.id || 'inicio', home)
})

test('reduced motion still changes section without a long animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openHome(page, PHONE_WIDTH)
  const sections = await snapSections(page)
  const next = sections[1]
  if (!next) throw new Error('Falta la sección siguiente.')
  await page.evaluate((nextId) => {
    const watch = { alignedAt: -1, moved: 0 }
    ;(window as unknown as { __snapWatch: typeof watch }).__snapWatch = watch
    window.addEventListener(
      'touchend',
      () => {
        const released = performance.now()
        const yAtRelease = window.scrollY
        const tick = () => {
          const bar = document.querySelector('.topbar')
          const el = document.getElementById(nextId)
          if (!bar || !el) return
          const moved = Math.abs(window.scrollY - yAtRelease)
          const gap = Math.abs(el.getBoundingClientRect().top - bar.getBoundingClientRect().bottom)
          if (moved > 24 && gap <= 2) {
            watch.alignedAt = performance.now() - released
            watch.moved = moved
            return
          }
          if (performance.now() - released < 1_200) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      },
      { capture: true, once: true },
    )
  }, next.id)

  await swipeVertical(page, -160)
  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const watch = (window as unknown as { __snapWatch?: { alignedAt: number } }).__snapWatch
        return watch?.alignedAt ?? -1
      })
    })
    .toBeGreaterThanOrEqual(0)
  const watch = await page.evaluate(() => {
    return (window as unknown as { __snapWatch: { alignedAt: number; moved: number } }).__snapWatch
  })
  expect(watch.moved).toBeGreaterThan(24)
  expect(watch.alignedAt, `la sección tardó ${watch.alignedAt}ms`).toBeLessThan(250)
  await expectSection(page, next.id)
})

test('a wide window scrolls freely and a phone touch-action needs two sections', async ({
  page,
}) => {
  await openHome(page, WIDE_WIDTH)
  await expectTouchAction(page, false)
  const sections = await snapSections(page)
  const first = sections[0]
  const next = sections[1]
  if (!first || !next) throw new Error('Faltan secciones.')
  const mid = (first.top + next.top) / 2
  await page.evaluate((top) => window.scrollTo({ top, left: 0, behavior: 'auto' }), mid)
  await page.waitForTimeout(800)
  expect(Math.abs((await scrollY(page)) - mid)).toBeLessThanOrEqual(2)

  await page.evaluate((top) => window.scrollTo({ top, left: 0, behavior: 'auto' }), first.top)
  const before = await scrollY(page)
  await swipeVertical(page, -200, { steps: 10, pauseMs: 24 })
  await page.waitForTimeout(800)
  const after = await scrollY(page)
  expect(after - before).toBeLessThan((next.top - first.top) / 2)
  expect(Math.abs(after - next.top)).toBeGreaterThan(80)

  await page.setViewportSize({ width: 800, height: VIEW_HEIGHT })
  await expectTouchAction(page, true)
  await page.setViewportSize({ width: 801, height: VIEW_HEIGHT })
  await expectTouchAction(page, false)

  await page.setViewportSize({ width: PHONE_WIDTH, height: VIEW_HEIGHT })
  await expectTouchAction(page, true)
  await page.evaluate(() => {
    const visible = [...document.querySelectorAll<HTMLElement>('#contenido .page-section')].filter(
      (el) => el.getClientRects().length > 0,
    )
    visible.slice(1).forEach((el) => {
      el.style.setProperty('display', 'none')
    })
    window.dispatchEvent(new Event('resize'))
  })
  await expectTouchAction(page, false)
})

test('a tap activates links and photo controls, and a swipe does not press them', async ({
  page,
}) => {
  await openHome(page, PHONE_WIDTH)
  const status = page.locator('.hero p.sr-only')
  const nextPhoto = page.getByRole('button', { name: 'Foto siguiente' })
  const previousPhoto = page.getByRole('button', { name: 'Foto anterior' })
  await expect(status).toHaveText('Foto 1 de 3. Foto 1')

  await tapAt(page, await centerOf(nextPhoto))
  await expect(status).toHaveText('Foto 2 de 3. Foto 2')
  await tapAt(page, await centerOf(previousPhoto))
  await expect(status).toHaveText('Foto 1 de 3. Foto 1')

  const from = await centerOf(nextPhoto)
  await dispatchTouch(page, [
    from,
    { x: from.x, y: from.y - 80 },
    { x: from.x, y: Math.max(96, from.y - 200) },
  ])
  await page.waitForTimeout(500)
  await expect(status).toHaveText('Foto 1 de 3. Foto 1')
  const sections = await snapSections(page)
  const landed = sections[1]
  if (!landed) throw new Error('Falta la sección siguiente.')
  await expectSection(page, landed.id)

  const menu = page
    .getByRole('navigation', { name: 'Secciones' })
    .getByRole('link', { name: 'Música', exact: true })
  await tapAt(page, await centerOf(menu))
  await expectSection(page, 'musica')
  await expect(menu).toHaveAttribute('aria-current', 'location')

  await page.route('https://maps.google.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>mapa</title>',
    })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana & Luis')
  const place = page.getByRole('link', { name: 'Finca El Roble, Burgos', exact: true })
  await tapAt(page, await centerOf(place))
  await expect(page).toHaveURL(/maps\.google\.com/)
})

test('keyboard and script scrolling can stop between sections', async ({ page }) => {
  await openHome(page, PHONE_WIDTH)
  await expectTouchAction(page, true)
  const sections = await snapSections(page)
  const first = sections[0]
  const next = sections[1]
  if (!first || !next) throw new Error('Faltan secciones.')
  const mid = (first.top + next.top) / 2
  await page.evaluate((top) => window.scrollTo({ top, left: 0, behavior: 'auto' }), mid)
  await page.waitForTimeout(800)
  expect(Math.abs((await scrollY(page)) - mid)).toBeLessThanOrEqual(2)
  expect(await aligned(page, first.id)).toBe(false)
  expect(await aligned(page, next.id)).toBe(false)

  await page.evaluate((top) => window.scrollTo({ top, left: 0, behavior: 'auto' }), 0)
  await page.evaluate(() => {
    document.body.tabIndex = -1
    document.body.focus()
  })
  const before = await scrollY(page)
  await page.keyboard.press('PageDown')
  await expect.poll(async () => scrollY(page)).toBeGreaterThan(before + 40)
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const timer = window.setTimeout(resolve, 1_200)
        window.addEventListener(
          'scrollend',
          () => {
            window.clearTimeout(timer)
            resolve(null)
          },
          { once: true },
        )
      }),
  )
  const afterKey = await scrollY(page)
  await page.waitForTimeout(700)
  expect(Math.abs((await scrollY(page)) - afterKey)).toBeLessThanOrEqual(2)
  const action = await touchAction(page)
  expect(action.inline).toBe('pan-x pinch-zoom')
})
