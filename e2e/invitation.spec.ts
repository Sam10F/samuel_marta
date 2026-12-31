import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import type { Song } from '../shared/songs'
import {
  expectHome,
  expectMenu,
  expectNoConfirmation,
  expectNoOverflow,
  expectSectionAt,
  expectUsefulInfo,
} from './layout'

const SONGS = path.resolve('data/e2e-canciones.json')
const DATE = '12 de junio de 2027'
const PLACE = 'Finca El Roble, Burgos'

const MUSIC_TITLE = 'La playlist'
const MUSIC_LEAD = 'Proponed una canción y votad las que os gusten.'
const ADD_SONG = 'Añadir canción'
const LIST_NAME = 'Esta es la lista de canciones hasta el momento:'

function emptySongs() {
  mkdirSync(path.dirname(SONGS), { recursive: true })
  writeFileSync(SONGS, '[]\n')
}

async function expectMusicCopy(page: Page) {
  await expect(page.locator('h2#musica-title')).toHaveText(MUSIC_TITLE)
  await expect(page.getByText(MUSIC_LEAD, { exact: true })).toBeVisible()
  await expect(page.getByText('Hagamos juntos la playlist perfecta!!!')).toHaveCount(0)
  await expect(page.getByText(/Queremos que nuestra boda sea la mejor fiesta posible/)).toHaveCount(
    0,
  )
}

async function expectSongListScrolls(page: Page) {
  const list = page.getByRole('region', { name: LIST_NAME })
  const add = page.locator('#musica').getByRole('button', { name: ADD_SONG })
  await expect(list).toBeVisible()
  await expect(add).toBeVisible()
  await expect(list.getByRole('button', { name: ADD_SONG })).toHaveCount(0)
  const scroll = await page.evaluate(() => {
    const section = document.querySelector('#musica')
    const region = document.querySelector('#musica .song-scroll')
    const button = document.querySelector('#musica .add-song')
    if (
      !(section instanceof HTMLElement) ||
      !(region instanceof HTMLElement) ||
      !(button instanceof HTMLElement)
    ) {
      return null
    }
    const sectionHeight = section.getBoundingClientRect().height
    const regionHeight = region.getBoundingClientRect().height
    const before = button.getBoundingClientRect().top
    const probe = document.createElement('div')
    probe.style.height = `${region.clientHeight + 400}px`
    region.appendChild(probe)
    region.scrollTop = 200
    const after = button.getBoundingClientRect().top
    const scrolled = region.scrollTop >= 100
    const overflowY = getComputedStyle(region).overflowY
    probe.remove()
    region.scrollTop = 0
    return {
      ratio: sectionHeight ? regionHeight / sectionHeight : 0,
      overflowY,
      scrolled,
      buttonMoved: Math.abs(after - before) > 1,
      inside: region.contains(button),
    }
  })
  expect(scroll).not.toBeNull()
  expect(scroll?.overflowY).toBe('auto')
  expect(scroll?.ratio ?? 0).toBeGreaterThan(0.68)
  expect(scroll?.ratio ?? 0).toBeLessThan(0.72)
  expect(scroll?.scrolled).toBe(true)
  expect(scroll?.buttonMoved).toBe(false)
  expect(scroll?.inside).toBe(false)
}

test('inicio keeps the TimeCircles home inside a phone and a wide window', async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    await expectHome(page, {
      width,
      names: ['Ana', 'Luis'],
      title: 'Ana y Luis',
      date: DATE,
      place: PLACE,
      dateText: DATE,
    })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(
      page.locator('.hero').getByRole('link', { name: 'Llamar', exact: true }),
    ).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Llamar', exact: true })).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'WhatsApp', exact: true })).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'Correo', exact: true })).toHaveCount(2)
    await expect(page.getByText('Horario del día')).toHaveCount(0)
    await expect(page.getByText('Fotos')).toHaveCount(0)
    await page.screenshot({ path: `test-results/width-${width}.png`, fullPage: true })
  }
})

test('información útil shows one place and hides the empty hotels block', async ({ page }) => {
  const header = page.getByRole('navigation', { name: 'Secciones' })

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page).toHaveTitle('Ana y Luis')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

    await header.getByRole('link', { name: 'Información útil', exact: true }).click()
    await expectSectionAt(page, '#informacion-util')
    await expectUsefulInfo(page, PLACE)
    await expect(page.getByText(PLACE, { exact: true })).toHaveCount(2)
    await expect(page.getByRole('heading', { name: 'Ana Example', level: 4 })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Luis Example', level: 4 })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Llamar', exact: true })).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'WhatsApp', exact: true })).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'Correo', exact: true })).toHaveCount(2)
    await expect(page.getByRole('link', { name: 'Instagram', exact: true })).toHaveCount(0)
    await expectNoConfirmation(page)
    await expectNoOverflow(page)

    await header.getByRole('link', { name: 'Música', exact: true }).click()
    await expectSectionAt(page, '#musica')
    await expectMenu(page, 'Música')
    await expectMusicCopy(page)

    await page.locator('a.monogram').click()
    await expect
      .poll(async () => {
        const url = new URL(page.url())
        if (url.pathname !== '/' || url.hash !== '#inicio') return false
        return page
          .locator('#inicio')
          .evaluate((el) => Math.abs(el.getBoundingClientRect().top) <= 2)
      })
      .toBe(true)
    await expectMenu(page, null)

    await page.goto('/informacion-util/hoteles')
    await expect(page).toHaveURL(/\/#informacion-util$/)
    await expectSectionAt(page, '#informacion-util')
    await expectUsefulInfo(page, PLACE)

    await page.goto('/informacion-util')
    await expect(page).toHaveURL(/\/#ceremonia$/)
    await expect(page.locator('#ceremonia')).toHaveCount(0)
    await expect(page).toHaveTitle('Ana y Luis')

    await page.goto('/informacion-util/banquete')
    await expect(page).toHaveURL(/\/#banquete$/)
    await expect(page.locator('#banquete')).toHaveCount(0)

    await page.goto('/informacion-util/')
    await expect(page).toHaveURL(/\/#ceremonia$/)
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
    await expectMusicCopy(page)
    await expect(page.getByRole('textbox', { name: 'Artista' })).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Canción' })).toHaveCount(0)
    const opener = page.locator('#musica').getByRole('button', { name: ADD_SONG })
    await expect(opener).toBeVisible()
    await expect(page.getByText('Todavía no hay canciones.')).toBeVisible()
    for (const sample of ['Artista 1', 'Artista 2', 'Artista 3']) {
      await expect(page.getByText(sample, { exact: true })).toHaveCount(0)
    }
    await expectSongListScrolls(page)
    await expectNoConfirmation(page)
    await expectNoOverflow(page)

    await opener.click()
    const dialog = page.getByRole('dialog', { name: ADD_SONG })
    await expect(dialog).toBeVisible()
    const artistField = dialog.getByRole('textbox', { name: 'Artista' })
    const titleField = dialog.getByRole('textbox', { name: 'Canción' })
    await artistField.fill(artist)
    await titleField.fill(title)
    await dialog.getByRole('button', { name: ADD_SONG }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('textbox', { name: 'Artista' })).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: 'Canción' })).toHaveCount(0)
    const row = page.locator('.song', { hasText: title })
    await expect(row.locator('.song-artist')).toHaveText(artist)
    await expect(row.locator('.song-title')).toHaveText(title)
    await expect(row.locator('.song-votes')).toHaveText('1')
    await expect(row.locator('.song-votes-label')).toHaveText('voto')
    await expect(page.getByText('Todavía no hay canciones.')).toHaveCount(0)

    await opener.click()
    await expect(dialog).toBeVisible()
    await expect(artistField).toHaveValue('')
    await expect(titleField).toHaveValue('')
    await dialog.getByRole('button', { name: 'Cerrar' }).click()
    await expect(dialog).toBeHidden()

    await row.getByRole('button', { name: `Sumar un voto a ${title} de ${artist}` }).click()
    await expect(row.locator('.song-votes')).toHaveText('2')
    await expect(row.locator('.song-votes-label')).toHaveText('votos')

    await page.reload()
    await expectSectionAt(page, '#musica')
    await expectMusicCopy(page)
    await expect(page.getByRole('textbox', { name: 'Artista' })).toHaveCount(0)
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
