import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectNoOverflow } from './layout'

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const LEAD = 'Nos vemos en la celebración.'
const LINK = 'Escribid a la organización'
const HREF = 'https://example.com/notas'
const PARAGRAPH = `${LEAD} ${LINK}.`
const ORNAMENT = ['M2 8h46', 'M84 8h46', 'M66 2.5 72.5 8 66 13.5 59.5 8Z']
const INK = 'rgb(33, 33, 33)'
const BAND = 'rgb(247, 245, 242)'
const MUTED = 'rgb(66, 66, 66)'
const SNAP = ['inicio', 'informacion-util', 'musica']

function windowSize(width: number) {
  return `${width}×844`
}

async function expectNoAxeViolations(page: Page, route: string, width: number) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  const hits = results.violations.flatMap((violation) => {
    const impact = violation.impact ?? 'unknown'
    const targets = violation.nodes.map((node) => node.target.join(' '))
    return (targets.length ? targets : ['']).map((target) =>
      [violation.id, impact, route, windowSize(width), target].join('\t'),
    )
  })
  expect(hits, hits.join('\n')).toEqual([])
}

async function expectFooter(page: Page, width: number, home: boolean) {
  const footer = page.locator('footer.site-footer')
  await expect(footer).toHaveCount(1)
  await expect(footer).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Footer', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Footer', exact: true })).toHaveCount(0)

  const paragraph = footer.locator('p')
  await expect(paragraph).toHaveCount(1)
  await expect(paragraph).toHaveText(PARAGRAPH)
  const link = paragraph.getByRole('link', { name: LINK, exact: true })
  await expect(link).toHaveAttribute('href', HREF)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(link).not.toHaveAttribute('tabindex', '-1')

  const look = await paragraph.evaluate((el) => {
    const style = getComputedStyle(el)
    const body = getComputedStyle(document.body)
    const foot = el.closest('footer')
    return {
      family: style.fontFamily,
      size: Number.parseFloat(style.fontSize),
      bodySize: Number.parseFloat(body.fontSize),
      weight: style.fontWeight,
      color: style.color,
      band: foot ? getComputedStyle(foot).backgroundColor : '',
    }
  })
  expect(look.family).toContain('Lato')
  expect(look.size).toBeLessThan(look.bodySize)
  expect(look.weight === '400' || Number(look.weight) === 400).toBeTruthy()
  expect(look.color).toBe(INK)
  expect(look.band).toBe(BAND)

  const linkPaint = await link.evaluate((el) => {
    const style = getComputedStyle(el)
    return { color: style.color, decoration: style.textDecorationLine }
  })
  expect(linkPaint.color).toBe(INK)
  expect(linkPaint.decoration).toContain('underline')

  const ornament = await footer.locator('.flourish').evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      paths: [...el.querySelectorAll('path')].map((path) => path.getAttribute('d')),
      color: style.color,
      display: style.display,
      hidden: el.getAttribute('aria-hidden'),
    }
  })
  expect(ornament.paths).toEqual(ORNAMENT)
  expect(ornament.color).toBe(MUTED)
  expect(ornament.display).not.toBe('none')
  expect(ornament.hidden).toBe('true')

  const insideSection = await footer.evaluate((el) => el.closest('.page-section') !== null)
  expect(insideSection).toBe(false)
  if (home) {
    const ids = await page
      .locator('#contenido .page-section')
      .evaluateAll((nodes) => nodes.map((node) => node.id))
    expect(ids).toEqual(SNAP)
    const nav = page.getByRole('navigation', { name: 'Secciones' })
    await expect(nav.getByRole('link')).toHaveText(['Información útil', 'Música'])
  } else {
    await expect(page.locator('.page-section')).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0)
  }

  await footer.scrollIntoViewIfNeeded()
  const outline = await link.evaluate((el) => {
    if (!(el instanceof HTMLElement)) return null
    el.focus({ focusVisible: true })
    const style = getComputedStyle(el)
    return {
      tag: el.tagName,
      style: style.outlineStyle,
      width: Number.parseFloat(style.outlineWidth),
    }
  })
  expect(outline?.tag).toBe('A')
  expect(outline?.style).not.toBe('none')
  expect(outline?.width ?? 0).toBeGreaterThanOrEqual(3)

  const box = await footer.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(width * 0.9)
  expect(box!.width).toBeLessThanOrEqual(width + 1)
  expect(box!.height).toBeGreaterThan(16)
  expect(box!.height).toBeLessThan(280)
  await expectNoOverflow(page)
}

test('the invitation and the thanks page show the Notion footer paragraph', async ({ page }) => {
  test.setTimeout(120_000)
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectFooter(page, width, true)
    await expectNoAxeViolations(page, '/', width)

    await page.goto('/gracias')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gracias')
    await expectFooter(page, width, false)
    await expectNoAxeViolations(page, '/gracias', width)
  }

  await page.setViewportSize({ width: 320, height: 844 })
  for (const route of ['/', '/gracias']) {
    await page.goto(route)
    await expectFooter(page, 320, route === '/')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    const footer = page.locator('footer.site-footer')
    await expect(footer).toBeVisible()
    await expect(footer.getByRole('link', { name: LINK, exact: true })).toBeVisible()
    const inside = await footer.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const width = document.documentElement.clientWidth
      return box.width > 0 && box.left >= -1 && box.right <= width + 1
    })
    expect(inside).toBe(true)
  }
})
