import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Song } from '../shared/songs'
import { expectHome, expectInfoChrome, expectNoConfirmation, expectNoOverflow } from './layout'

const SONGS = path.resolve('data/e2e-canciones.json')
const DATE = '12 de junio de 2027'
const PLACE = 'Finca El Roble, Burgos'

function emptySongs() {
  mkdirSync(path.dirname(SONGS), { recursive: true })
  writeFileSync(SONGS, '[]\n')
}

test('inicio keeps the TimeCircles home inside a phone and a wide window', async ({ page }) => {
  for (const width of [390, 1280]) {
    await expectHome(page, {
      width,
      names: ['Ana', 'Luis'],
      title: 'Ana y Luis',
      date: DATE,
      place: PLACE,
      dateText: DATE,
    })
    await expect(page.getByRole('link', { name: 'Llamar a Ana Example' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Correo a Luis Example' })).toHaveCount(0)
    await expect(page.getByText('Horario del día')).toHaveCount(0)
    await expect(page.getByText('Fotos')).toHaveCount(0)
    await page.screenshot({ path: `test-results/width-${width}.png`, fullPage: true })
  }
})

test('información útil lists the venues and the contacts', async ({ page }) => {
  const routes = [
    {
      path: '/informacion-util',
      label: 'Ceremonia',
      fields: ['Web:', 'Fecha:', 'Hora:'],
      place: true,
    },
    {
      path: '/informacion-util/banquete',
      label: 'Banquete',
      fields: ['Web:', 'Fecha:', 'Hora:'],
      place: true,
    },
    {
      path: '/informacion-util/hoteles',
      label: 'Hoteles',
      fields: ['Web:', 'Teléfono:'],
      place: false,
    },
  ]
  for (const width of [390, 1280]) {
    for (const route of routes) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(route.path)
      await expect(page).toHaveTitle(`${route.label} · Ana y Luis`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(route.label)
      await expectInfoChrome(page, route.label, width)
      for (const field of route.fields) {
        const line = page.locator('.info-text p').filter({ hasText: field })
        await expect(line).toBeVisible()
        if (field === 'Web:') await expect(line).toHaveText(/^\s*Web:\s*$/)
        else await expect(line.locator('strong')).toHaveText('')
      }
      if (route.place) {
        await expect(page.getByRole('heading', { name: 'Ubicación', level: 2 })).toBeVisible()
      } else {
        await expect(page.getByRole('heading', { name: 'Ubicación', level: 2 })).toHaveCount(0)
        await expect(page.getByText(/^Fecha:/)).toHaveCount(0)
      }
      await expect(page.getByRole('link', { name: 'Cómo llegar' })).toHaveCount(0)
      await expect(page.getByText('Wedding Plaza')).toHaveCount(0)
      await expectNoConfirmation(page)
      await expectNoOverflow(page)
    }
  }

  await page.setViewportSize({ width: 1280, height: 844 })
  await page.goto('/informacion-util')
  await expect(page.getByRole('heading', { name: 'Contacto', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ana Example', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Luis Example', level: 3 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Llamar a Ana Example' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'WhatsApp a Ana Example' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Correo a Ana Example' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Llamar a Luis Example' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'WhatsApp a Luis Example' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Correo a Luis Example' })).toBeVisible()
})

test('música starts empty, then keeps a song and its vote after reload', async ({ page }) => {
  const artist = 'Vetusta Morla'
  const title = `Copenhague ${Date.now()}`
  emptySongs()
  try {
    await page.setViewportSize({ width: 1280, height: 844 })
    await page.goto('/musica')
    await expect(page).toHaveTitle('Música · Ana y Luis')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Hagamos juntos la playlist perfecta!!!',
    )
    await expect(
      page.getByText(/Queremos que nuestra boda sea la mejor fiesta posible/),
    ).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Artista' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Canción' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Añadir canción' })).toBeVisible()
    await expect(page.getByText('Todavía no hay canciones.')).toBeVisible()
    for (const sample of ['Artista 1', 'Artista 2', 'Artista 3']) {
      await expect(page.getByText(sample, { exact: true })).toHaveCount(0)
    }
    await expectNoConfirmation(page)
    await expectNoOverflow(page)

    await page.getByRole('textbox', { name: 'Artista' }).fill(artist)
    await page.getByRole('textbox', { name: 'Canción' }).fill(title)
    await page.getByRole('button', { name: 'Añadir canción' }).click()
    const row = page.locator('.song', { hasText: title })
    await expect(row.locator('.song-artist')).toHaveText(artist)
    await expect(row.locator('.song-title')).toHaveText(title)
    await expect(row.locator('.song-votes')).toHaveText('1')
    await expect(row.locator('.song-votes-label')).toHaveText('voto')
    await expect(page.getByText('Todavía no hay canciones.')).toHaveCount(0)
    await row.getByRole('button', { name: `Sumar un voto a ${title} de ${artist}` }).click()
    await expect(row.locator('.song-votes')).toHaveText('2')
    await expect(row.locator('.song-votes-label')).toHaveText('votos')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Hagamos juntos la playlist perfecta!!!',
    )
    const again = page.locator('.song', { hasText: title })
    await expect(again.locator('.song-artist')).toHaveText(artist)
    await expect(again.locator('.song-title')).toHaveText(title)
    await expect(again.locator('.song-votes')).toHaveText('2')
    const saved = JSON.parse(readFileSync(SONGS, 'utf8')) as Song[]
    expect(saved).toEqual([expect.objectContaining({ artista: artist, cancion: title, votos: 2 })])

    await page.setViewportSize({ width: 390, height: 844 })
    await expectNoOverflow(page)
  } finally {
    emptySongs()
  }
})
