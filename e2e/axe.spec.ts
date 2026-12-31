import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const routes = [
  '/',
  '/informacion-util',
  '/informacion-util/banquete',
  '/informacion-util/hoteles',
  '/musica',
  '/gracias',
  '/no-existe',
] as const

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

function windowSize(width: number) {
  return `${width}×844`
}

test('public pages have no axe violations at the phone and wide windows', async ({ page }) => {
  const hits: string[] = []
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    for (const route of routes) {
      await page.goto(route)
      await expect(page.locator('h1').first()).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(tags).analyze()
      for (const violation of results.violations) {
        const impact = violation.impact ?? 'unknown'
        const targets = violation.nodes.map((node) => node.target.join(' '))
        const listed = targets.length ? targets : ['']
        for (const target of listed) {
          hits.push([violation.id, impact, route, windowSize(width), target].join('\t'))
        }
      }
    }
  }
  expect(hits, hits.join('\n')).toEqual([])
})
