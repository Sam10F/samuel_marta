import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import type { Song } from '../shared/songs'
import {
  expectHome,
  expectInfoChrome,
  expectMenu,
  expectNoConfirmation,
  expectNoOverflow,
  expectSectionAt,
} from './layout'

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
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Contacto', level: 2 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Ana Example', level: 3 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Luis Example', level: 3 })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Llamar a Ana Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Correo a Luis Example' })).toHaveCount(1)
    await expect(page.getByText('Horario del día')).toHaveCount(0)
    await expect(page.getByText('Fotos')).toHaveCount(0)
    await page.screenshot({ path: `test-results/width-${width}.png`, fullPage: true })
  }
})

test('información útil scrolls to each section and keeps the contacts', async ({ page }) => {
  const routes = [
    {
      path: '/informacion-util',
      hash: '#ceremonia',
      label: 'Ceremonia',
      fields: ['Web:', 'Fecha:', 'Hora:'],
      place: true,
    },
    {
      path: '/informacion-util/banquete',
      hash: '#banquete',
      label: 'Banquete',
      fields: ['Web:', 'Fecha:', 'Hora:'],
      place: true,
    },
    {
      path: '/informacion-util/hoteles',
      hash: '#hoteles',
      label: 'Hoteles',
      fields: ['Web:', 'Teléfono:'],
      place: false,
    },
  ]
  const header = page.getByRole('navigation', { name: 'Secciones' })
  const side = page.getByRole('navigation', { name: 'Información útil' })

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page).toHaveTitle('Ana y Luis')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

    await header.getByRole('link', { name: 'Información útil', exact: true }).click()
    await expectSectionAt(page, '#informacion-util')
    await expectMenu(page, 'Información útil')
    await expect(side.getByRole('link', { name: 'Ceremonia', exact: true })).toHaveAttribute(
      'aria-current',
      'location',
    )

    await side.getByRole('link', { name: 'Banquete', exact: true }).click()
    await expectSectionAt(page, '#banquete')
    await expectInfoChrome(page, 'Banquete', width)

    await header.getByRole('link', { name: 'Música', exact: true }).click()
    await expectSectionAt(page, '#musica')
    await expectMenu(page, 'Música')
    await expect(page.locator('#musica').getByRole('heading', { level: 2 })).toHaveText(
      'Hagamos juntos la playlist perfecta!!!',
    )
    await expect(side.getByRole('link', { name: 'Banquete', exact: true })).not.toHaveAttribute(
      'aria-current',
    )

    await header.getByRole('link', { name: 'Inicio', exact: true }).click()
    await expect
      .poll(async () => {
        const url = new URL(page.url())
        if (url.pathname !== '/' || url.hash !== '#inicio') return false
        return page.locator('#inicio').evaluate((el) => Math.abs(el.getBoundingClientRect().top) <= 2)
      })
      .toBe(true)
    await expectMenu(page, 'Inicio')
    await expect(page).toHaveTitle('Ana y Luis')

    for (const route of routes) {
      await page.goto(route.path)
      await expectSectionAt(page, route.hash)
      await expect(page).toHaveTitle('Ana y Luis')
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana & Luis')
      await expectInfoChrome(page, route.label, width)
      const section = page.locator(route.hash)
      await expect(section.getByRole('heading', { level: 2, name: route.label })).toHaveCount(1)
      for (const field of route.fields) {
        const line = section.locator('.info-text p').filter({ hasText: field })
        await expect(line).toBeVisible()
        if (field === 'Web:') await expect(line).toHaveText(/^\s*Web:\s*$/)
        else await expect(line.locator('strong')).toHaveText('')
      }
      if (route.place) {
        await expect(section.getByRole('heading', { name: 'Ubicación', level: 3 })).toHaveCount(1)
      } else {
        await expect(section.getByRole('heading', { name: 'Ubicación' })).toHaveCount(0)
        await expect(section.locator('.info-text p').filter({ hasText: 'Fecha:' })).toHaveCount(0)
      }
      await expect(page.getByRole('link', { name: 'Cómo llegar' })).toHaveCount(0)
      await expect(page.getByText('Wedding Plaza')).toHaveCount(0)
      await expectNoConfirmation(page)
      await expectNoOverflow(page)
    }

    await page.goto('/informacion-util/')
    await expectSectionAt(page, '#ceremonia')
    await expect(page).toHaveTitle('Ana y Luis')
    await expect(page.getByRole('heading', { name: 'Información útil', level: 2 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Ubicación', level: 3 })).toHaveCount(2)
    await expect(page.locator('.info-text p').filter({ hasText: 'Fecha:' })).toHaveCount(2)
    await expect(page.getByRole('heading', { name: 'Contacto', level: 2 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Ana Example', level: 3 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Luis Example', level: 3 })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Llamar a Ana Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'WhatsApp a Ana Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Correo a Ana Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Llamar a Luis Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'WhatsApp a Luis Example' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Correo a Luis Example' })).toHaveCount(1)
  }
})

test('música starts empty, then keeps a song and its vote after reload', async ({ page }) => {
  const artist = 'Vetusta Morla'
  const title = `Copenhague ${Date.now()}`
  emptySongs()
  try {
    await page.setViewportSize({ width: 1280, height: 844 })
    await page.goto('/musica')
    await expectSectionAt(page, '#musica')
    await expect(page).toHaveTitle('Ana y Luis')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana & Luis')
    await expect(page.locator('#musica').getByRole('heading', { level: 2 })).toHaveText(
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
    await expectSectionAt(page, '#musica')
    await expect(page.locator('#musica').getByRole('heading', { level: 2 })).toHaveText(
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
