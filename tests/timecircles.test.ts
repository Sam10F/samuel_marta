import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { countdownParts, madridTarget } from '../shared/countdown'
import { documentFromNotion } from '../shared/document'
import { monogramParts, scriptNames } from '../shared/names'
import { instagramUrl, locationInstagram, placeTitle, venueViews } from '../shared/venues'
import { addSong, listSongs, voteSong } from '../server/utils/songs'
import type { NotionBlock } from '../shared/types'

describe('the home countdown', () => {
  it('counts to the start of the wedding day in Madrid', () => {
    assert.equal(
      new Date(madridTarget('3 de julio de 2026') || 0).toISOString(),
      '2026-07-02T22:00:00.000Z',
    )
    assert.equal(
      new Date(madridTarget('15 de enero de 2027') || 0).toISOString(),
      '2027-01-14T23:00:00.000Z',
    )
    const before = countdownParts('3 de julio de 2026', Date.parse('2026-07-02T21:59:58.000Z'))
    assert.deepEqual(before, { days: 0, hours: 0, minutes: 0, seconds: 2 })
    const after = countdownParts('3 de julio de 2026', Date.parse('2026-07-03T00:00:00.000Z'))
    assert.deepEqual(after, { days: 0, hours: 0, minutes: 0, seconds: 0 })
  })

  it('uses a time when the Notion date includes one', () => {
    assert.equal(
      new Date(madridTarget('3 de julio de 2026 18:30') || 0).toISOString(),
      '2026-07-03T16:30:00.000Z',
    )
  })
})

describe('names on the TimeCircles pages', () => {
  it('builds the monogram and the script line from the given names', () => {
    const doc = documentFromNotion({
      title: 'Boda',
      blocks: [
        {
          type: 'child_database',
          child_database: { title: 'Prometidos' },
          database: {
            rows: [
              {
                cells: [
                  { name: 'Prometido', type: 'title', text: 'Prometido 2' },
                  { name: 'Nombre', type: 'rich_text', text: 'Marta' },
                  { name: 'Apellido n1', type: 'rich_text', text: 'Castilla' },
                ],
              },
              {
                cells: [
                  { name: 'Prometido', type: 'title', text: 'Prometido 1' },
                  { name: 'Nombre', type: 'rich_text', text: 'Samuel' },
                  { name: 'Apellido n1', type: 'rich_text', text: 'Diez' },
                ],
              },
            ],
          },
        },
      ] as NotionBlock[],
    })
    assert.deepEqual(doc.givenNames, ['Samuel', 'Marta'])
    assert.deepEqual(monogramParts(doc.givenNames), ['S', 'M'])
    assert.equal(scriptNames(doc.givenNames), 'Samuel & Marta')
    const renamed = documentFromNotion({
      title: 'Boda',
      blocks: [
        {
          type: 'child_database',
          child_database: { title: 'Prometidos' },
          database: {
            rows: [
              {
                cells: [
                  { name: 'Prometido', type: 'title', text: 'Prometido 1' },
                  { name: 'Nombre', type: 'rich_text', text: 'Nuria' },
                ],
              },
              {
                cells: [
                  { name: 'Prometido', type: 'title', text: 'Prometido 2' },
                  { name: 'Nombre', type: 'rich_text', text: 'Marta' },
                ],
              },
            ],
          },
        },
      ] as NotionBlock[],
    })
    assert.deepEqual(monogramParts(renamed.givenNames), ['N', 'M'])
    assert.equal(JSON.stringify(renamed).includes('Samuel'), false)
  })
})

describe('useful information', () => {
  it('keeps an empty ceremony block when the page has no ceremony fields', () => {
    const doc = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Información del evento' }] } },
        {
          type: 'paragraph',
          paragraph: {
            rich_text: [{ plain_text: '📅 3 de julio de 2026 · 📍 Dehesa la Cenia, León' }],
          },
        },
      ] as NotionBlock[],
    })
    const ceremony = venueViews(doc, 'ceremonia')
    assert.equal(ceremony.length, 1)
    assert.equal(ceremony[0]?.title, '')
    assert.equal(ceremony[0]?.date, '')
    assert.equal(ceremony[0]?.location, '')
    assert.equal(JSON.stringify(ceremony).includes('Wedding Plaza'), false)
  })

  it('reads ceremony fields from the Notion page', () => {
    const doc = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Ceremonia' }] } },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Web: https://dehesa.example/ceremonia' }] },
        },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Fecha: 3 de julio de 2026' }] },
        },
        { type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Hora: 18:00' }] } },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Ubicación: Dehesa la Cenia, León' }] },
        },
      ] as NotionBlock[],
    })
    const ceremony = venueViews(doc, 'ceremonia')[0]
    assert.equal(ceremony?.webHref, 'https://dehesa.example/ceremonia')
    assert.equal(ceremony?.date, '3 de julio de 2026')
    assert.equal(ceremony?.time, '18:00')
    assert.equal(ceremony?.location, 'Dehesa la Cenia, León')
    assert.equal(ceremony?.instagram, '')
  })

  it('reads Instagram from a labeled handle or an instagram.com link', () => {
    const handle = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Ceremonia' }] } },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Ubicación: Dehesa la Cenia, León' }] },
        },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Instagram: @dehesa.la.cenia' }] },
        },
      ] as NotionBlock[],
    })
    const ceremony = venueViews(handle, 'ceremonia')[0]
    assert.equal(ceremony?.instagram, 'https://www.instagram.com/dehesa.la.cenia/')
    assert.equal(
      ceremony?.notes.some((note) => /instagram/i.test(note)),
      false,
    )

    const linked = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Banquete' }] } },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Ubicación: Dehesa la Cenia, León' }] },
        },
        {
          type: 'paragraph',
          paragraph: {
            rich_text: [{ plain_text: 'perfil', href: 'https://instagram.com/dehesa' }],
          },
        },
      ] as NotionBlock[],
    })
    const banquet = venueViews(linked, 'banquete')[0]
    assert.equal(banquet?.location, 'Dehesa la Cenia, León')
    assert.equal(banquet?.instagram, 'https://instagram.com/dehesa')

    const place = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Lugar' }] } },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Dehesa la Cenia, León' }] },
        },
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ plain_text: 'Instagram: https://instagram.com/dehesa' }] },
        },
      ] as NotionBlock[],
    })
    const section = place.sections.find((item) => item.role === 'place')
    assert.equal(placeTitle(place.placeText), 'Dehesa la Cenia, León')
    assert.equal(
      locationInstagram(section?.plain || '', section?.links || []),
      'https://instagram.com/dehesa',
    )
    assert.equal(instagramUrl('javascript:alert(1)'), '')
    assert.equal(instagramUrl('https://evil.example/instagram.com/dehesa'), '')
    assert.equal(instagramUrl(''), '')
  })
})

describe('the playlist', () => {
  it('starts empty, then keeps a song and its votes after a new read', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'canciones-'))
    const env = { SONG_STORE: path.join(dir, 'canciones.json') }
    assert.deepEqual(await listSongs(env), [])
    const added = await addSong({ artista: 'Vetusta Morla', cancion: 'Copenhague' }, env)
    assert.equal(added.length, 1)
    assert.equal(added[0]?.votos, 1)
    const voted = await voteSong(added[0]?.id || '', env)
    assert.equal(voted?.[0]?.votos, 2)
    const again = await listSongs(env)
    assert.equal(again[0]?.cancion, 'Copenhague')
    assert.equal(again[0]?.votos, 2)
    assert.match(await readFile(env.SONG_STORE, 'utf8'), /Copenhague/)
    const lower = await addSong({ artista: 'Otra', cancion: 'Otra canción' }, env)
    assert.equal(lower[0]?.cancion, 'Copenhague')
    assert.equal(
      await addSong({ artista: '  ', cancion: 'Nada' }, env).then(
        () => false,
        () => true,
      ),
      true,
    )
  })
})

describe('the three pages', () => {
  it('does not offer Confirmar asistencia or Nuestra historia', () => {
    const header = readFileSync(
      new URL('../app/components/SiteHeader.vue', import.meta.url),
      'utf8',
    )
    const home = readFileSync(new URL('../app/pages/index.vue', import.meta.url), 'utf8')
    const info = readFileSync(new URL('../app/components/UsefulInfo.vue', import.meta.url), 'utf8')
    const music = readFileSync(
      new URL('../app/components/MusicPlaylist.vue', import.meta.url),
      'utf8',
    )
    for (const source of [header, home, info, music]) {
      expect(source).not.toMatch(/Confirmar asistencia/)
      expect(source).not.toMatch(/Nuestra historia/)
      expect(source).not.toMatch(/RsvpForm/)
    }
    expect(header).toMatch(/Información útil/)
    expect(header).toMatch(/Música/)
    expect(music).not.toMatch(/Hagamos juntos la playlist perfecta!!!/)
    expect(music).toMatch(/musicCopy/)
    expect(music).toMatch(/<UModal[\s\S]*<form class="music-form"/)
    expect(music).toMatch(/title="Añadir canción"/)
    expect(music).toMatch(/class="add-song"/)
    expect(music).toMatch(/class="song-scroll"/)
  })
})
