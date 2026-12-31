import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { CACHE_MS, DEFAULT_PAGE_ID, NOTION_VERSION } from '../shared/config'
import { displayNames, homeLine, scriptNames } from '../shared/names'
import { splitEventLine } from '../shared/text'
import type { WeddingDocument } from '../shared/types'
import { venueViews } from '../shared/venues'
import {
  expectHome,
  expectNoConfirmation,
  expectNoOverflow,
  expectSectionAt,
  expectUsefulInfo,
} from './layout'

const MARK = 'QaSamuel'
const RESTORE_FILE = 'test-results/notion-name-restore.json'

interface PersonRow {
  id: string
  given: string
  full: string
}

interface PageSource {
  date: string
  place: string
  people: PersonRow[]
}

function notionToken() {
  if (process.env.NOTION_TOKEN) return process.env.NOTION_TOKEN
  const line = readFileSync('.env', 'utf8')
    .split('\n')
    .find((item) => item.startsWith('NOTION_TOKEN='))
  const token = line?.slice('NOTION_TOKEN='.length).trim()
  if (!token) throw new Error('Falta NOTION_TOKEN para comprobar la página de la boda.')
  return token
}

async function notion(path: string, init?: { method?: string; body?: unknown }) {
  const response = await fetch(`https://api.notion.com/v1${path}`, {
    method: init?.method || 'GET',
    headers: {
      Authorization: `Bearer ${notionToken()}`,
      'Notion-Version': NOTION_VERSION,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  })
  if (!response.ok)
    throw new Error(`Notion respondió ${response.status} al comprobar la invitación.`)
  return response.json() as Promise<unknown>
}

function richText(property: unknown) {
  if (!property || typeof property !== 'object') return ''
  const value = property as {
    type?: string
    title?: { plain_text?: string }[]
    rich_text?: { plain_text?: string }[]
  }
  const parts =
    value.type === 'title' ? value.title : value.type === 'rich_text' ? value.rich_text : []
  return (parts || [])
    .map((part) => part.plain_text || '')
    .join('')
    .trim()
}

function surnameRank(name: string) {
  const match = name.match(/\d+/)
  return match ? Number(match[0]) : 0
}

async function readSource(): Promise<PageSource> {
  const pageId = DEFAULT_PAGE_ID
  const children = (await notion(`/blocks/${pageId}/children?page_size=100`)) as {
    results?: {
      id?: string
      type?: string
      child_database?: { title?: string }
      paragraph?: { rich_text?: { plain_text?: string }[] }
      heading_2?: { rich_text?: { plain_text?: string }[] }
    }[]
  }
  let eventText = ''
  let seenEvent = false
  let databaseId = ''
  for (const block of children.results || []) {
    const heading = (block.heading_2?.rich_text || []).map((part) => part.plain_text || '').join('')
    if (/informaci[oó]n del evento/i.test(heading)) {
      seenEvent = true
      continue
    }
    if (seenEvent && block.type === 'paragraph' && !eventText) {
      eventText = (block.paragraph?.rich_text || [])
        .map((part) => part.plain_text || '')
        .join('')
        .trim()
    }
    if (block.type === 'child_database' && /prometid/i.test(block.child_database?.title || '')) {
      databaseId = block.id || ''
    }
  }
  const parsed = splitEventLine(eventText)
  if (!parsed) throw new Error('La página no tiene la fecha y el lugar en Información del evento.')
  if (!databaseId) throw new Error('La página no tiene la base Prometidos.')
  const queried = (await notion(`/databases/${databaseId}/query`, {
    method: 'POST',
    body: { page_size: 100 },
  })) as { results?: { id?: string; properties?: Record<string, unknown> }[] }
  const people: PersonRow[] = []
  for (const row of queried.results || []) {
    const properties = row.properties || {}
    const given = richText(properties.Nombre)
    const surnames = Object.entries(properties)
      .filter(([name]) => /apellido/i.test(name))
      .sort(([a], [b]) => surnameRank(a) - surnameRank(b) || a.localeCompare(b, 'es'))
      .map(([, property]) => richText(property))
      .filter(Boolean)
    const full = [given, ...surnames].filter(Boolean).join(' ')
    if (!row.id || !given || !full) continue
    people.push({ id: row.id, given, full })
  }
  if (!people.length) throw new Error('Prometidos no tiene un nombre.')
  return { date: parsed.date, place: parsed.place, people }
}

async function setGiven(pageId: string, given: string) {
  let last: unknown
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await notion(`/pages/${pageId}`, {
        method: 'PATCH',
        body: {
          properties: {
            Nombre: { rich_text: [{ type: 'text', text: { content: given } }] },
          },
        },
      })
      return
    } catch (error) {
      last = error
    }
  }
  throw last
}

function rememberRestore(person: PersonRow) {
  mkdirSync('test-results', { recursive: true })
  writeFileSync(RESTORE_FILE, JSON.stringify({ id: person.id, given: person.given }))
}

function forgetRestore() {
  rmSync(RESTORE_FILE, { force: true })
}

async function healInterruptedEdit() {
  let saved: { id?: string; given?: string }
  try {
    saved = JSON.parse(readFileSync(RESTORE_FILE, 'utf8')) as { id?: string; given?: string }
  } catch {
    return
  }
  if (!saved.id || !saved.given) return
  await setGiven(saved.id, saved.given)
  forgetRestore()
  await sleep(CACHE_MS + 1_000)
}

async function readDoc(request: APIRequestContext, origin = '') {
  const response = await request.get(`${origin}/api/wedding`)
  expect(response.ok()).toBeTruthy()
  return response.json() as Promise<WeddingDocument>
}

function replaceName(value: string, from: string, to: string) {
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
    'gu',
  )
  return value.replace(pattern, to)
}

function wordIndex(text: string, name: string) {
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const needle = fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${needle}(?![\\p{L}\\p{N}])`, 'u')
  const match = pattern.exec(fold(text))
  return match ? match.index : -1
}

function editedDoc(doc: WeddingDocument, from: string, to: string): WeddingDocument {
  return {
    ...doc,
    title: replaceName(doc.title, from, to),
    contacts: doc.contacts.map((contact) => ({
      ...contact,
      label: replaceName(contact.label, from, to),
    })),
  }
}

async function expectContacts(page: Page, doc: WeddingDocument) {
  await expect(
    page.locator('.hero').getByRole('link', { name: 'Llamar', exact: true }),
  ).toHaveCount(0)
  let calls = 0
  let emails = 0
  for (const contact of doc.contacts) {
    await expect(page.getByRole('heading', { level: 4, name: contact.label })).toBeVisible()
    calls += contact.phones.length
    emails += contact.emails.length
  }
  await expect(page.getByRole('link', { name: 'Llamar', exact: true })).toHaveCount(calls)
  await expect(page.getByRole('link', { name: 'WhatsApp', exact: true })).toHaveCount(calls)
  await expect(page.getByRole('link', { name: 'Correo', exact: true })).toHaveCount(emails)
}

async function openHome(page: Page, doc: WeddingDocument, widths = [390, 1280]) {
  const line = homeLine(doc.dateText, doc.placeText)
  for (const width of widths) {
    await expectHome(page, {
      width,
      names: displayNames(doc),
      title: doc.title,
      date: line.date,
      place: line.place,
      dateText: doc.dateText,
    })
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expectContacts(page, doc)
  }
}

async function openInfo(page: Page, doc: WeddingDocument, widths = [390, 1280]) {
  const line = homeLine(doc.dateText, doc.placeText)
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/#informacion-util')
    await expectSectionAt(page, '#informacion-util')
    await expect(page).toHaveTitle(doc.title)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(scriptNames(displayNames(doc)))
    await expectUsefulInfo(page, line.place)
    await expect(page.getByText(line.place, { exact: true })).toHaveCount(2)
    await expectContacts(page, doc)
    await expectNoConfirmation(page)
    await expectNoOverflow(page)

    await page.goto('/informacion-util/hoteles')
    await expect(page).toHaveURL(/\/#informacion-util$/)
    await expectSectionAt(page, '#informacion-util')
    await expect(page.getByRole('heading', { name: 'Hoteles', exact: true })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Ubicación', level: 3 })).toHaveCount(1)
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

test('the filled page shows TimeCircles and follows a given-name edit', async ({
  page,
  request,
}) => {
  await healInterruptedEdit()
  let source = await readSource()
  const blocked = source.people.find((person) => person.given === MARK)
  if (blocked) {
    await setGiven(blocked.id, 'Samuel')
    await sleep(CACHE_MS + 1_000)
    source = await readSource()
  }

  const local = await readDoc(request)
  expect(local.dateText).toBe(source.date)
  expect(local.placeText).toBe(source.place)
  for (const person of source.people) {
    expect(wordIndex(local.title, person.given)).toBeGreaterThanOrEqual(0)
    expect(local.contacts.some((contact) => contact.label === person.full)).toBeTruthy()
  }
  for (const kind of ['ceremonia', 'banquete', 'hoteles'] as const) {
    const venue = venueViews(local, kind)[0]
    expect(venue?.title || '').toBe('')
    expect(venue?.location || '').toBe('')
    expect(JSON.stringify(venue)).not.toContain('Wedding Plaza')
  }

  await openHome(page, local)
  await openInfo(page, local)

  const person = source.people
    .filter((item) => wordIndex(local.title, item.given) >= 0)
    .sort((a, b) => wordIndex(local.title, a.given) - wordIndex(local.title, b.given))[0]
  if (!person || wordIndex(local.title, person.given) < 0) {
    throw new Error('El título no muestra el nombre de la página.')
  }

  const nextGiven = MARK
  const nextLocal = editedDoc(local, person.given, nextGiven)
  expect(nextLocal.title).not.toBe(local.title)
  rememberRestore(person)
  let failure: unknown
  try {
    await setGiven(person.id, nextGiven)
    // The site keeps the last successful read for a few seconds.
    await sleep(CACHE_MS + 1_000)
    const updated = await readDoc(request)
    expect(updated.title).toBe(nextLocal.title)
    expect(updated.dateText).toBe(local.dateText)
    expect(updated.placeText).toBe(local.placeText)
    expect(displayNames(updated)).toContain(nextGiven)
    expect(displayNames(updated)).not.toContain(person.given)
    expect(updated.contacts.map((contact) => contact.label)).toEqual(
      nextLocal.contacts.map((contact) => contact.label),
    )
    await openHome(page, updated, [1280])
    await expect(
      page.getByRole('heading', { level: 1, name: scriptNames(displayNames(local)), exact: true }),
    ).toHaveCount(0)
    await openInfo(page, updated, [1280])
    await expect(page.getByText(person.full, { exact: true })).toHaveCount(0)
    const calls = updated.contacts.reduce((count, contact) => count + contact.phones.length, 0)
    const emails = updated.contacts.reduce((count, contact) => count + contact.emails.length, 0)
    await expect(page.getByRole('link', { name: 'Llamar', exact: true })).toHaveCount(calls)
    await expect(page.getByRole('link', { name: 'WhatsApp', exact: true })).toHaveCount(calls)
    await expect(page.getByRole('link', { name: 'Correo', exact: true })).toHaveCount(emails)
  } catch (error) {
    failure = error
  } finally {
    try {
      await setGiven(person.id, person.given)
      await sleep(CACHE_MS + 1_000)
      const current = await readSource()
      const returned = current.people.find((item) => item.id === person.id)
      if (returned?.given !== person.given) {
        failure = new Error('El nombre de la página no volvió a quedar como estaba.')
      } else {
        const localAgain = await readDoc(request)
        expect(localAgain.title).toBe(local.title)
        expect(localAgain.dateText).toBe(local.dateText)
        expect(localAgain.placeText).toBe(local.placeText)
        expect(localAgain.contacts.map((contact) => contact.label)).toEqual(
          local.contacts.map((contact) => contact.label),
        )
        await openHome(page, localAgain, [1280])
        await openInfo(page, localAgain, [1280])
        forgetRestore()
      }
    } catch (error) {
      failure = error
    }
  }
  if (failure) throw failure
})
