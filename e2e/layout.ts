import { expect, type Locator, type Page } from '@playwright/test'
import { countdownParts, type CountdownParts } from '../shared/countdown'
import { monogramParts, scriptNames } from '../shared/names'
import { mapUrl } from '../shared/presentation'

const MENU = ['Inicio', 'Información útil', 'Música'] as const

export interface HomeExpect {
  width: number
  names: string[]
  title: string
  date: string
  place: string
  dateText: string
}

function remaining(parts: CountdownParts) {
  return parts.days * 86400 + parts.hours * 3600 + parts.minutes * 60 + parts.seconds
}

const MENU_HREFS = {
  Inicio: '/#inicio',
  'Información útil': '/#informacion-util',
  Música: '/#musica',
} as const

async function paint(locator: Locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      color: style.color,
      background: style.backgroundColor,
      weight: style.fontWeight,
      decoration: style.textDecorationLine,
    }
  })
}

export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return Math.max(
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      document.body.scrollWidth - document.body.clientWidth,
    )
  })
  expect(overflow).toBeLessThanOrEqual(1)
}

export async function expectGround(page: Page) {
  const ground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(ground).toBe('rgb(221, 221, 221)')
}

export async function expectNoConfirmation(page: Page) {
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Enviar confirmación' })).toHaveCount(0)
  await expect(page.getByLabel('Nombre')).toHaveCount(0)
  await expect(page.getByRole('link', { name: /confirmar asistencia/i })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /nuestra historia/i })).toHaveCount(0)
  await expect(page.getByText('Historia', { exact: true })).toHaveCount(0)
  await expect(page.getByText('<script>alert(1)</script>')).toHaveCount(0)
}

export async function expectMenu(page: Page, current: (typeof MENU)[number]) {
  const nav = page.getByRole('navigation', { name: 'Secciones' })
  await expect(nav.getByRole('link')).toHaveText([...MENU])
  for (const label of MENU) {
    const link = nav.getByRole('link', { name: label, exact: true })
    await expect(link).toHaveAttribute('href', MENU_HREFS[label])
    if (label !== current) await expect(link).not.toHaveAttribute('aria-current')
  }
  const currentLink = nav.getByRole('link', { name: current, exact: true })
  await expect(currentLink).toHaveAttribute('aria-current', 'location')
  const style = await paint(currentLink)
  expect(style.color).toBe('rgb(139, 92, 68)')
  expect(style.weight === 'bold' || Number(style.weight) >= 700).toBeTruthy()
  expect(style.decoration).toContain('underline')
  const seps = nav.locator('.sep')
  await expect(seps).toHaveCount(MENU.length - 1)
  const dot = await seps.first().evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(dot).toBe('rgb(157, 156, 154)')
  const box = await seps.first().boundingBox()
  expect(box && Math.abs(box.width - 9) <= 1 && Math.abs(box.height - 9) <= 1).toBeTruthy()
}

export async function expectMonogram(page: Page, names: string[]) {
  const letters = monogramParts(names).map((letter) =>
    letter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  )
  const link = page.locator('a.monogram')
  await expect(link).toHaveAttribute('href', '/#inicio')
  await expect(link).toHaveText(new RegExp(`^\\s*${letters.join('\\s*&\\s*')}\\s*$`))
}

export async function expectFavicon(page: Page) {
  const icon = page.locator('link[rel="icon"]')
  await expect(icon).toHaveAttribute('href', '/favicon.svg')
  await expect(icon).toHaveAttribute('type', 'image/svg+xml')
  const response = await page.request.get('/favicon.svg')
  expect(response.ok()).toBeTruthy()
  const body = await response.text()
  expect(body).toContain('<title>SM</title>')
  expect(body).toContain('fill="#f7f5f2"')
  expect(body).toContain('fill="#212121"')
  expect(body).not.toContain('&')
  expect(body).not.toContain('#e7b15a')
  expect(body).not.toContain('#c4533a')
  expect(body).not.toContain('<circle')
}

export async function expectCountdown(page: Page, dateText: string) {
  const clock = page.getByRole('timer')
  await expect(clock).toBeVisible()
  for (const label of ['Días', 'Horas', 'Minutos', 'Segundos']) {
    await expect(clock.getByText(label, { exact: true })).toBeVisible()
  }
  const variant = await clock
    .locator('.clock-label')
    .first()
    .evaluate((el) => getComputedStyle(el).fontVariant)
  expect(variant.toLowerCase()).toContain('small-caps')
  const texts = (await clock.locator('.clock-num').allTextContents()).map((item) => item.trim())
  const expected = countdownParts(dateText, Date.now())
  expect(expected).toBeTruthy()
  const [days, hours, minutes, seconds] = texts.map(Number)
  const shown = (days || 0) * 86400 + (hours || 0) * 3600 + (minutes || 0) * 60 + (seconds || 0)
  expect(Math.abs(shown - remaining(expected as CountdownParts))).toBeLessThanOrEqual(5)
}

export async function expectHome(page: Page, options: HomeExpect) {
  await page.setViewportSize({ width: options.width, height: 844 })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page).toHaveTitle(options.title)
  const heading = scriptNames(options.names)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
  if (heading !== options.title) {
    await expect(
      page.getByRole('heading', { level: 1, name: options.title, exact: true }),
    ).toHaveCount(0)
  }
  await expectGround(page)
  await expectMonogram(page, options.names)
  await expectFavicon(page)
  await expectMenu(page, 'Inicio')

  const frame = await page.evaluate(() => {
    const frameEl = document.querySelector('.frame')
    const hero = document.querySelector('.hero')
    const bar = document.querySelector('.topbar')
    if (!frameEl || !hero || !bar) return null
    const frameBox = frameEl.getBoundingClientRect()
    const heroBox = hero.getBoundingClientRect()
    const barBox = bar.getBoundingClientRect()
    return {
      frame: frameBox.width,
      hero: heroBox.width,
      left: Math.abs(frameBox.left - heroBox.left),
      barTop: Math.abs(barBox.top - heroBox.top),
      barPosition: getComputedStyle(bar).position,
      barBackground: getComputedStyle(bar).backgroundColor,
    }
  })
  expect(frame).toBeTruthy()
  expect(Math.abs((frame?.hero || 0) - (frame?.frame || 0))).toBeLessThanOrEqual(1)
  expect(frame?.left || 1).toBeLessThanOrEqual(1)
  expect(frame?.barTop || 1).toBeLessThanOrEqual(1)
  expect(frame?.barPosition).toBe('fixed')
  expect(frame?.barBackground).toBe('rgb(247, 245, 242)')

  const when = page.locator('.when')
  await expect(when.locator('.when-date')).toHaveText(options.date)
  const place = when.getByRole('link', { name: options.place, exact: true })
  await expect(place).toBeVisible()
  await expect(place).toHaveAttribute('href', mapUrl(options.place))
  await expect(page.locator('.hero').getByRole('link', { name: 'Cómo llegar' })).toHaveCount(0)
  if (options.width >= 800) {
    await expect(when.locator('.flourish')).toHaveCount(2)
    const dateBox = await when.locator('.when-date').boundingBox()
    const placeBox = await place.boundingBox()
    expect(dateBox && placeBox && Math.abs(dateBox.y - placeBox.y) < 8).toBeTruthy()
  }
  const whenBox = await when.boundingBox()
  await expectCountdown(page, options.dateText)
  const clockBox = await page.getByRole('timer').boundingBox()
  expect(whenBox && clockBox && clockBox.y > whenBox.y).toBeTruthy()

  const mono = await page.locator('a.monogram').boundingBox()
  const menu = await page.getByRole('navigation', { name: 'Secciones' }).boundingBox()
  if (options.width < 800) {
    expect(mono && menu && menu.y >= mono.y + mono.height - 8).toBeTruthy()
  } else {
    expect(mono && menu && menu.x >= mono.x + mono.width - 8).toBeTruthy()
  }
  await expectNoConfirmation(page)
  await expectNoOverflow(page)
}

export async function expectInfoChrome(page: Page, current: string, width: number) {
  await expectMenu(page, 'Información útil')
  const band = await page.locator('.topbar').evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(band).toBe('rgb(247, 245, 242)')
  const side = page.getByRole('navigation', { name: 'Información útil' })
  await expect(side.getByRole('link')).toHaveText(['Ceremonia', 'Banquete', 'Hoteles'])
  const sideHrefs = [
    ['Ceremonia', '/#ceremonia'],
    ['Banquete', '/#banquete'],
    ['Hoteles', '/#hoteles'],
  ] as const
  for (const [label, href] of sideHrefs) {
    const link = side.getByRole('link', { name: label, exact: true })
    await expect(link).toHaveAttribute('href', href)
    if (label !== current) await expect(link).not.toHaveAttribute('aria-current')
  }
  const currentLink = side.getByRole('link', { name: current, exact: true })
  await expect(currentLink).toHaveAttribute('aria-current', 'location')
  const currentStyle = await paint(currentLink)
  expect(currentStyle.background).toBe('rgb(32, 176, 222)')
  expect(currentStyle.color).toBe('rgb(33, 33, 33)')
  expect(currentStyle.decoration).toContain('underline')
  const otherName = current === 'Ceremonia' ? 'Banquete' : 'Ceremonia'
  const other = side.getByRole('link', { name: otherName, exact: true })
  await other.hover()
  const hoverStyle = await paint(other)
  expect(hoverStyle.background).toBe('rgb(32, 176, 222)')
  expect(hoverStyle.color).toBe('rgb(33, 33, 33)')

  const sideBox = await side.boundingBox()
  const contentBox = await page.locator('.info-content').boundingBox()
  const layout = await page.locator('.info-layout').boundingBox()
  if (width < 800) {
    expect(sideBox && contentBox && sideBox.y + sideBox.height <= contentBox.y + 2).toBeTruthy()
  } else {
    const ratio = (sideBox?.width || 0) / (layout?.width || 1)
    expect(
      sideBox && contentBox && sideBox.x + sideBox.width <= contentBox.x + 2,
      `side column ratio ${ratio}`,
    ).toBeTruthy()
    expect(ratio > 0.2 && ratio < 0.34, `side column ratio ${ratio}`).toBeTruthy()
  }
}

export async function expectSectionAt(page: Page, hash: string) {
  const id = hash.slice(1)
  await expect
    .poll(async () => {
      const url = new URL(page.url())
      if (url.pathname !== '/' || url.hash !== hash) return false
      return page.evaluate((sectionId) => {
        const el = document.getElementById(sectionId)
        const bar = document.querySelector('.topbar')
        if (!el || !bar) return false
        const gap = el.getBoundingClientRect().top - bar.getBoundingClientRect().bottom
        return Math.abs(gap) <= 2
      }, id)
    })
    .toBe(true)
}
