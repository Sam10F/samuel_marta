import { expect, test } from '@playwright/test'

const PHOTOS = ['Foto 1', 'Foto 2', 'Foto 3']

function photo(index: number) {
  const value = PHOTOS[index]
  if (!value) throw new Error(`Falta la foto ${index + 1}.`)
  return value
}

function announced(index: number) {
  return `Foto ${index + 1} de ${PHOTOS.length}. ${photo(index)}`
}

test('inicio steps the hero photos with the visible buttons and keeps rotating', async ({
  page,
}) => {
  await page.clock.install()
  const previous = page.getByRole('button', { name: 'Foto anterior' })
  const next = page.getByRole('button', { name: 'Foto siguiente' })
  const status = page.locator('.hero p.sr-only')
  const shown = page.locator('.hero-still img.on')

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana & Luis')
    await expect(previous).toBeVisible()
    await expect(next).toBeVisible()
    await expect(status).toHaveText(announced(0))
    await expect(shown).toHaveAttribute('alt', photo(0))
  }

  await next.click()
  await expect(status).toHaveText(announced(1))
  await expect(shown).toHaveAttribute('alt', photo(1))

  await previous.click()
  await expect(status).toHaveText(announced(0))
  await expect(shown).toHaveAttribute('alt', photo(0))

  await previous.click()
  await expect(status).toHaveText(announced(2))
  await expect(shown).toHaveAttribute('alt', photo(2))

  await next.click()
  await expect(status).toHaveText(announced(0))
  await page.clock.fastForward(6_500)
  await expect(status).toHaveText(announced(0))
  await page.clock.fastForward(500)
  await expect(status).toHaveText(announced(1))
  await expect(shown).toHaveAttribute('alt', photo(1))
})
