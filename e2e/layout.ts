import { expect, type Locator, type Page } from '@playwright/test'
import { countdownParts, type CountdownParts } from '../shared/countdown'
import { monogramParts, scriptNames } from '../shared/names'
import { mapUrl } from '../shared/presentation'

const MENU = ['Información útil', 'Música'] as const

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

async function expectRadius(locator: Locator, pixels: number) {
  const value = await locator.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
  const size = Number.parseFloat(value)
  expect(Math.abs(size - pixels), value).toBeLessThanOrEqual(0.5)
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

export async function expectMenu(page: Page, current: (typeof MENU)[number] | null) {
  const nav = page.getByRole('navigation', { name: 'Secciones' })
  await expect(nav.getByRole('link')).toHaveText([...MENU])
  await expect(nav.getByText('Inicio', { exact: true })).toHaveCount(0)
  for (const label of MENU) {
    const link = nav.getByRole('link', { name: label, exact: true })
    await expect(link).toHaveAttribute('href', MENU_HREFS[label])
    await expect(link).toBeVisible()
    if (label !== current) await expect(link).not.toHaveAttribute('aria-current')
  }
  if (current) {
    const currentLink = nav.getByRole('link', { name: current, exact: true })
    await expect(currentLink).toHaveAttribute('aria-current', 'location')
    const style = await paint(currentLink)
    expect(style.color).toBe('rgb(139, 92, 68)')
    expect(style.weight === 'bold' || Number(style.weight) >= 700).toBeTruthy()
    expect(style.decoration).toContain('underline')
  } else {
    await expect(nav.locator('[aria-current]')).toHaveCount(0)
  }
  const seps = nav.locator('.sep')
  await expect(seps).toHaveCount(1)
  const dot = await seps.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(dot).toBe('rgb(157, 156, 154)')
  const box = await seps.boundingBox()
  expect(box && Math.abs(box.width - 9) <= 1 && Math.abs(box.height - 9) <= 1).toBeTruthy()
  await expectOneLineMast(page)
}

export async function expectMonogram(page: Page, names: string[]) {
  const parts = monogramParts(names)
  const letters = parts.map((letter) => letter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const link = page.locator('a.monogram')
  await expect(link).toHaveAttribute('href', '/#inicio')
  await expect(link).toHaveText(new RegExp(`^\\s*${letters.join('\\s*&\\s*')}\\s*$`))
  await expect(link).toHaveAccessibleName(`${parts.join('&')}. Ir al principio`)
}

async function expectOneLineMast(page: Page) {
  const viewport = page.viewportSize()
  const layout = await page.evaluate(() => {
    const mastEl = document.querySelector('.mast')
    const monoEl = document.querySelector('a.monogram')
    const menuEl = document.querySelector('nav.menu')
    const bar = document.querySelector('.topbar')
    const link = document.querySelector('.menu a')
    const sep = document.querySelector('.menu .sep')
    if (!mastEl || !monoEl || !menuEl || !bar || !link || !sep) return null
    const rules: string[] = []
    function walk(list: CSSRuleList, media: string) {
      for (const rule of list) {
        if (rule instanceof CSSMediaRule) walk(rule.cssRules, `${media} ${rule.conditionText}`)
        else if (rule instanceof CSSStyleRule) {
          const value = rule.style.getPropertyValue('--menu-height').trim()
          if (value) rules.push(`${media.trim()} ${rule.selectorText} ${value}`.trim())
        }
      }
    }
    for (const sheet of document.styleSheets) {
      try {
        walk(sheet.cssRules, '')
      } catch {
        // A cross-origin sheet has no readable rules.
      }
    }
    const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
    const mastStyle = getComputedStyle(mastEl)
    const linkStyle = getComputedStyle(link)
    const sepStyle = getComputedStyle(sep)
    const measured = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--menu-height'),
    )
    return {
      wrap: mastStyle.flexWrap,
      direction: mastStyle.flexDirection,
      root,
      font: Number.parseFloat(linkStyle.fontSize),
      marginLeft: Number.parseFloat(sepStyle.marginLeft),
      marginRight: Number.parseFloat(sepStyle.marginRight),
      barHeight: bar.getBoundingClientRect().height,
      measured,
      mono: monoEl.getBoundingClientRect().toJSON(),
      menu: menuEl.getBoundingClientRect().toJSON(),
      rules,
    }
  })
  expect(layout, 'one-line mast').toBeTruthy()
  if (!layout || !viewport) return
  expect(layout.wrap).toBe('nowrap')
  expect(layout.direction).toBe('row')
  expect(layout.menu.x).toBeGreaterThanOrEqual(layout.mono.x + layout.mono.width - 8)
  expect(layout.menu.y).toBeLessThan(layout.mono.y + layout.mono.height)
  expect(layout.mono.y).toBeLessThan(layout.menu.y + layout.menu.height)
  expect(Math.abs(layout.barHeight - layout.measured)).toBeLessThanOrEqual(1)
  const phoneFallback = layout.rules.some(
    (rule) => /(?:max-width:\s*800px|width\s*<=\s*800px)/.test(rule) && /\b2\.85rem\b/.test(rule),
  )
  expect(phoneFallback, layout.rules.join('\n')).toBeTruthy()
  const links = page.getByRole('navigation', { name: 'Secciones' }).getByRole('link')
  for (let index = 0; index < (await links.count()); index += 1) {
    const linkBox = await links.nth(index).boundingBox()
    expect(linkBox).toBeTruthy()
    expect(linkBox!.x).toBeGreaterThanOrEqual(-1)
    expect(linkBox!.x + linkBox!.width).toBeLessThanOrEqual(viewport.width + 1)
  }
  if (viewport.width <= 800) {
    expect(Math.abs(layout.font - 0.75 * layout.root)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(layout.marginLeft - 0.35 * layout.root)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(layout.marginRight - 0.35 * layout.root)).toBeLessThanOrEqual(0.5)
    expect(layout.barHeight).toBeLessThanOrEqual(layout.root * 4)
  } else {
    expect(Math.abs(layout.font - 0.875 * layout.root)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(layout.marginLeft - 1.1 * layout.root)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(layout.marginRight - 1.1 * layout.root)).toBeLessThanOrEqual(0.5)
  }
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
  await expectMenu(page, null)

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

  await expectNoConfirmation(page)
  await expectNoOverflow(page)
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

const EMPTY_FIELDS = ['Web:', 'Fecha:', 'Hora:', 'Teléfono:'] as const

export async function expectUsefulInfo(page: Page, place: string) {
  await expectMenu(page, 'Información útil')
  const band = await page.locator('.topbar').evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(band).toBe('rgb(247, 245, 242)')
  await expect(page.getByRole('navigation', { name: 'Información útil' })).toHaveCount(0)
  await expect(page.locator('#ceremonia, #banquete, #hoteles')).toHaveCount(0)
  for (const name of ['Ceremonia', 'Banquete', 'Hoteles']) {
    await expect(page.getByRole('heading', { name, exact: true })).toHaveCount(0)
  }

  const title = page.getByRole('heading', { level: 2, name: 'Información útil', exact: true })
  await expect(title).toBeVisible()
  const titleBox = await title.boundingBox()
  expect(titleBox && titleBox.height >= 24).toBeTruthy()

  await expect(page.getByRole('heading', { name: 'Ubicación', level: 3 })).toHaveCount(1)
  const placeCard = page.locator('#ubicacion')
  await expect(placeCard.locator('strong')).toHaveText(place)
  const directions = page.getByRole('link', { name: 'Cómo llegar' })
  await expect(directions).toHaveCount(1)
  await expect(directions).toHaveAttribute('href', mapUrl(place))
  for (const field of EMPTY_FIELDS) {
    await expect(
      page.locator('.info-text p', { hasText: new RegExp(`^\\s*${field}`) }),
    ).toHaveCount(0)
  }
  await expect(page.getByText('Wedding Plaza')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Contacto', level: 3 })).toHaveCount(1)

  await expectRadius(page.locator('.info-layout'), 32)
  const cards = page.locator('.info-card')
  expect(await cards.count()).toBeGreaterThan(0)
  for (let index = 0; index < (await cards.count()); index += 1) {
    await expectRadius(cards.nth(index), 24)
  }
  const actions = page.locator('.info-content .action')
  expect(await actions.count()).toBeGreaterThan(0)
  for (let index = 0; index < (await actions.count()); index += 1) {
    await expectRadius(actions.nth(index), 999)
  }
}
