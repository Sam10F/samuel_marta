import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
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
const VOTE_LOCK = 'samuel-marta-playlist-votes'
const VOTE_ERROR = 'No se ha podido registrar el voto. Prueba de nuevo.'
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

function emptySongs() {
  mkdirSync(path.dirname(SONGS), { recursive: true })
  writeFileSync(SONGS, '[]\n')
}

function readSongs() {
  return JSON.parse(readFileSync(SONGS, 'utf8')) as Song[]
}

function fit(prefix: string, word: string, max: number) {
  let value = prefix
  const extra = ` ${word}`
  while (value.length + extra.length <= max) value += extra
  return value
}

function voteName(title: string, artist: string) {
  return `Sumar un voto a ${title} de ${artist}`
}

async function expectVoted(row: Locator) {
  const mark = row.locator('.voted')
  await expect(mark).toBeVisible()
  await expect(mark.locator('.voted-tick')).toBeVisible()
  await expect(mark).toHaveText('Voto registrado')
  await expect(row.getByText('voted!', { exact: true })).toHaveCount(0)
  await expect(mark).toHaveCSS('color', 'rgb(139, 92, 68)')
}

async function addSong(page: Page, artist: string, title: string) {
  await page.locator('#musica').getByRole('button', { name: ADD_SONG }).click()
  const dialog = page.getByRole('dialog', { name: ADD_SONG })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Artista' }).fill(artist)
  await dialog.getByRole('textbox', { name: 'Canción' }).fill(title)
  await dialog.getByRole('button', { name: ADD_SONG }).click()
  await expect(dialog).toBeHidden()
  const row = page.locator('.song', { hasText: title })
  await expect(row.locator('.song-artist')).toHaveText(artist)
  await expect(row.locator('.song-title')).toHaveText(title)
  return row
}

async function expectRank(row: Locator, rank: string) {
  const marker = row.locator('.song-rank')
  await expect(marker).toHaveText(rank)
  await expect(marker).toHaveAttribute('aria-hidden', 'true')
  await expect(marker).toHaveCSS('font-style', 'italic')
  const list = await row.evaluate((el) => ({
    item: el.tagName,
    parent: el.parentElement?.tagName ?? '',
  }))
  expect(list).toEqual({ item: 'LI', parent: 'OL' })
}

async function expectOneLine(row: Locator) {
  const placed = await row.evaluate((el) => {
    const artist = el.querySelector('.song-artist')
    const title = el.querySelector('.song-title')
    const rank = el.querySelector('.song-rank')
    if (
      !(artist instanceof HTMLElement) ||
      !(title instanceof HTMLElement) ||
      !(rank instanceof HTMLElement)
    ) {
      return null
    }
    const artistBox = artist.getBoundingClientRect()
    const titleBox = title.getBoundingClientRect()
    const rankBox = rank.getBoundingClientRect()
    const rowBox = el.getBoundingClientRect()
    const kids = [...el.children].every((child) => {
      const box = child.getBoundingClientRect()
      return box.top >= rowBox.top - 1 && box.bottom <= rowBox.bottom + 1
    })
    return {
      artistNowrap: getComputedStyle(artist).whiteSpace,
      titleNowrap: getComputedStyle(title).whiteSpace,
      sameRow:
        Math.abs(artistBox.top - titleBox.top) <= 2 &&
        titleBox.left >= artistBox.right - 1 &&
        artistBox.left >= rankBox.right - 1,
      kids,
      fits: el.scrollWidth <= el.clientWidth + 1,
    }
  })
  expect(placed?.artistNowrap).toBe('nowrap')
  expect(placed?.titleNowrap).toBe('nowrap')
  expect(placed?.sameRow).toBe(true)
  expect(placed?.kids).toBe(true)
  expect(placed?.fits).toBe(true)
}

async function expectRankAligned(row: Locator) {
  const delta = await row.evaluate((el) => {
    function baseline(node: Element | null) {
      if (!(node instanceof HTMLElement)) return null
      const probe = document.createElement('span')
      probe.style.display = 'inline-block'
      probe.style.width = '0'
      probe.style.height = '0'
      probe.style.overflow = 'hidden'
      probe.style.verticalAlign = 'baseline'
      node.append(probe)
      const y = probe.getBoundingClientRect().bottom
      probe.remove()
      return y
    }
    const rank = baseline(el.querySelector('.song-rank'))
    const artist = baseline(el.querySelector('.song-artist'))
    if (rank === null || artist === null) return null
    return Math.abs(rank - artist)
  })
  expect(delta, 'rank and artist share one baseline').not.toBeNull()
  expect(delta ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(1)
}

async function expectClipped(row: Locator, artist: string, title: string) {
  const clipped = await row.evaluate((el) => {
    function read(selector: string) {
      const node = el.querySelector(selector)
      if (!(node instanceof HTMLElement)) return null
      const style = getComputedStyle(node)
      return {
        text: node.textContent,
        ellipsis: style.textOverflow,
        hidden: style.overflowX,
        nowrap: style.whiteSpace,
        clipped: node.scrollWidth > node.clientWidth + 1,
      }
    }
    return { artist: read('.song-artist'), title: read('.song-title') }
  })
  expect(clipped?.artist).toEqual({
    text: artist,
    ellipsis: 'ellipsis',
    hidden: 'hidden',
    nowrap: 'nowrap',
    clipped: true,
  })
  expect(clipped?.title).toEqual({
    text: title,
    ellipsis: 'ellipsis',
    hidden: 'hidden',
    nowrap: 'nowrap',
    clipped: true,
  })
}

async function expectRowInView(row: Locator) {
  const inside = await row.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    return box.width > 0 && box.left >= -1 && box.right <= width + 1
  })
  expect(inside).toBe(true)
}

async function expectVoteTarget(row: Locator, title: string, artist: string) {
  const button = row.getByRole('button', { name: voteName(title, artist) })
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThanOrEqual(24)
  expect(box!.height).toBeGreaterThanOrEqual(24)
  const outline = await button.evaluate((el) => {
    if (!(el instanceof HTMLElement)) return null
    el.focus({ focusVisible: true })
    const style = getComputedStyle(el)
    return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) }
  })
  expect(outline?.style).not.toBe('none')
  expect(outline?.width ?? 0).toBeGreaterThanOrEqual(3)
}

async function expectNoAxeViolations(page: Page, width: number) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  const hits = results.violations.flatMap((violation) => {
    const impact = violation.impact ?? 'unknown'
    const targets = violation.nodes.map((node) => node.target.join(' '))
    return (targets.length ? targets : ['']).map((target) =>
      [violation.id, impact, windowSize(width), target].join('\t'),
    )
  })
  expect(hits, hits.join('\n')).toEqual([])
}

function windowSize(width: number) {
  return `${width}×844`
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

test('playlist rows keep one line, a rank, and a single vote on a phone and a wide window', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const stamp = Date.now().toString()
  const artist = fit(`Artista ${stamp}`, 'Largo', 120)
  const title = fit(`Cancion ${stamp}`, 'Larga', 160)
  const otherArtist = 'Rosalía'
  const otherTitle = `Malamente ${stamp}`
  const name = voteName(title, artist)
  const votePosts: string[] = []
  let releaseVote = () => {}
  page.on('request', (request) => {
    if (request.method() !== 'POST') return
    const pathname = new URL(request.url()).pathname
    if (/^\/api\/canciones\/[^/]+$/.test(pathname)) votePosts.push(pathname)
  })
  emptySongs()
  try {
    await page.setViewportSize({ width: 1280, height: 844 })
    await page.goto('/musica')
    await expectSectionAt(page, '#musica')

    await page.route('**/api/canciones/*', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        return
      }
      await route.continue()
    })
    const row = await addSong(page, artist, title)
    await expectRank(row, '1')
    await expect(row.locator('.song-votes')).toHaveText('1')
    await expect(row.locator('.song-votes-label')).toHaveText('voto')
    await expect(row.locator('.voted')).toHaveCount(0)
    await expectOneLine(row)
    await expectClipped(row, artist, title)
    await expectRowInView(row)
    await row.getByRole('button', { name }).click()
    await expect(page.getByText(VOTE_ERROR, { exact: true })).toBeVisible()
    await expect(row.locator('.song-votes')).toHaveText('1')
    await expect(row.locator('.voted')).toHaveCount(0)
    await expect(row.getByRole('button', { name })).toBeEnabled()
    expect(await page.evaluate((key) => localStorage.getItem(key), VOTE_LOCK)).toBeNull()
    await expect.poll(() => votePosts.length).toBe(1)
    await page.unroute('**/api/canciones/*')

    const heldVote = new Promise<void>((resolve) => {
      releaseVote = resolve
    })
    await page.route('**/api/canciones/*', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue()
        return
      }
      await heldVote
      await route.continue()
    })
    const button = row.getByRole('button', { name })
    await button.click()
    await expect(button).toBeDisabled()
    await expect.poll(() => votePosts.length).toBe(2)
    await button.dispatchEvent('click')
    expect(votePosts.length).toBe(2)
    releaseVote()
    await expectVoted(row)
    await expect(row.getByRole('button', { name })).toHaveCount(0)
    await expect(row.locator('.song-votes')).toHaveText('2')
    await expect(row.locator('.song-votes-label')).toHaveText('votos')
    await expect(page.getByText(VOTE_ERROR, { exact: true })).toHaveCount(0)
    await page.unroute('**/api/canciones/*')

    const saved = readSongs().find((song) => song.cancion === title)
    expect(saved?.votos).toBe(2)
    const raw = await page.evaluate((key) => localStorage.getItem(key), VOTE_LOCK)
    const locks = JSON.parse(raw || '{}') as Record<string, string>
    const expiry = Date.parse(locks[saved?.id || ''] || '')
    const yearAhead = new Date()
    yearAhead.setUTCFullYear(yearAhead.getUTCFullYear() + 1)
    expect(expiry).toBeGreaterThan(Date.now())
    expect(Math.abs(expiry - yearAhead.getTime())).toBeLessThan(120_000)

    await row.locator('.voted').click()
    expect(votePosts.length).toBe(2)
    await page.reload()
    await expectSectionAt(page, '#musica')
    const again = page.locator('.song', { hasText: title })
    await expectVoted(again)
    await expect(again.getByRole('button', { name })).toHaveCount(0)
    await expect(again.locator('.song-votes')).toHaveText('2')
    expect(votePosts.length).toBe(2)

    const other = await addSong(page, otherArtist, otherTitle)
    await expect(other.locator('.voted')).toHaveCount(0)
    await expect(other.locator('.song-votes')).toHaveText('1')
    await expect(other.locator('.song-votes-label')).toHaveText('voto')
    await expectRank(again, '1')
    await expectRank(other, '2')
    await expectVoteTarget(other, otherTitle, otherArtist)

    const otherSaved = readSongs().find((song) => song.cancion === otherTitle)
    expect(otherSaved?.id).toBeTruthy()
    await page.evaluate(
      ({ key, id }) => {
        const stored = JSON.parse(localStorage.getItem(key) || '{}') as Record<string, string>
        stored[id] = '2020-01-01T00:00:00.000Z'
        localStorage.setItem(key, JSON.stringify(stored))
      },
      { key: VOTE_LOCK, id: otherSaved?.id || '' },
    )
    await page.reload()
    await expectSectionAt(page, '#musica')
    const ranked = page.locator('.song', { hasText: title })
    const fresh = page.locator('.song', { hasText: otherTitle })
    await expectVoted(ranked)
    await expect(fresh.locator('.voted')).toHaveCount(0)
    await expect(
      fresh.getByRole('button', { name: voteName(otherTitle, otherArtist) }),
    ).toBeVisible()
    expect(votePosts.length).toBe(2)

    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await expectOneLine(ranked)
      await expectOneLine(fresh)
      await expectRankAligned(ranked)
      await expectRankAligned(fresh)
      await expectClipped(ranked, artist, title)
      await expectRowInView(ranked)
      await expectRowInView(fresh)
      await expectRank(ranked, '1')
      await expectRank(fresh, '2')
      await expectVoteTarget(fresh, otherTitle, otherArtist)
      await expectNoAxeViolations(page, width)
    }

    await page.setViewportSize({ width: 320, height: 844 })
    await expectOneLine(ranked)
    await expectRankAligned(ranked)
    await expectRankAligned(fresh)
    await expectRowInView(ranked)
    await expectRowInView(fresh)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await expectOneLine(ranked)
    await expectOneLine(fresh)
    await expectRowInView(ranked)
    await expectRowInView(fresh)
    await expectVoteTarget(fresh, otherTitle, otherArtist)
  } finally {
    releaseVote()
    await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {})
    emptySongs()
  }
})
