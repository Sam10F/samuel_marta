import { expect, test } from '@playwright/test'

test('a phone and a wide window stay inside the page and accept a confirmation', async ({
  page,
}) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.getByRole('heading', { level: 1, name: 'Ana y Luis' })).toBeVisible()
    await expect(page.getByText('12 de junio de 2027')).toBeVisible()
    await expect(page.getByText('Finca El Roble, Burgos')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Cómo llegar' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Llamar a Ana Example' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Correo a Luis Example' })).toBeVisible()
    await expect(page.getByText('Historia')).toHaveCount(0)
    await expect(page.getByText('Horario del día')).toHaveCount(0)
    await expect(page.getByText('Fotos')).toHaveCount(0)
    await expect(page.getByText('<script>alert(1)</script>')).toBeVisible()
    const overflow = await page.evaluate(() => {
      return Math.max(
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
        document.body.scrollWidth - document.body.clientWidth,
      )
    })
    expect(overflow).toBeLessThanOrEqual(1)
    await page.screenshot({ path: `test-results/width-${width}.png`, fullPage: true })
    if (width === 390) {
      const radios = page.getByRole('radio')
      const first = await radios.nth(0).boundingBox()
      const second = await radios.nth(1).boundingBox()
      expect(first && second && second.y > first.y + 20).toBeTruthy()
    }
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Nombre').fill('Prima Ana')
  await page.getByText('Sí, allí estaré').click()
  await page.getByLabel('Personas').fill('2')
  await page.getByLabel('Mensaje').fill('Allí estaremos')
  await page.getByRole('button', { name: 'Enviar confirmación' }).click()
  await expect(page.getByRole('heading', { name: 'Gracias' })).toBeVisible()
  await expect(page.getByText('Prima Ana')).toBeVisible()
  await expect(page.getByRole('link', { name: /correo/i }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: /WhatsApp/i }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Volver a la invitación' })).toBeVisible()
  await page.screenshot({ path: 'test-results/thanks.png', fullPage: true })
})
