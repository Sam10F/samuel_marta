import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_PAGE_ID, NOTION_VERSION } from '../../shared/config'
import { isSongId, parseSongInput, sortSongs, type Song, type SongInput } from '../../shared/songs'

export class SongStoreError extends Error {
  statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; method?: string; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

interface NotionPage {
  id?: string
  created_time?: string
  parent?: { database_id?: string }
  properties?: Record<string, unknown>
}

const queues = new Map<string, Promise<unknown>>()

function enqueue<T>(key: string, job: () => Promise<T>) {
  const previous = queues.get(key) || Promise.resolve()
  const run = previous.then(job, job)
  queues.set(
    key,
    run.then(
      () => undefined,
      () => undefined,
    ),
  )
  return run
}

function usesFile(env: NodeJS.ProcessEnv) {
  return Boolean(env.SONG_STORE || env.CONTENT_FIXTURE || !env.NOTION_TOKEN)
}

export function songFilePath(env: NodeJS.ProcessEnv = process.env) {
  return path.resolve(env.SONG_STORE || 'data/canciones.json')
}

function notionId(value: string) {
  const hex = String(value || '')
    .replace(/-/g, '')
    .match(/[0-9a-fA-F]{32}/)
  if (!hex) throw new SongStoreError(503, 'Ahora no podemos guardar la lista de canciones.')
  const id = hex[0].toLowerCase()
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

function plain(property: unknown) {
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

function isSong(value: unknown): value is Song {
  if (!value || typeof value !== 'object') return false
  const song = value as Song
  return (
    typeof song.id === 'string' &&
    typeof song.artista === 'string' &&
    typeof song.cancion === 'string' &&
    typeof song.votos === 'number' &&
    typeof song.created === 'string'
  )
}

async function readSongs(file: string) {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8')) as unknown
    if (!Array.isArray(parsed)) return []
    return sortSongs(parsed.filter(isSong))
  } catch {
    return []
  }
}

async function writeSongs(file: string, songs: Song[]) {
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, `${JSON.stringify(sortSongs(songs), null, 2)}\n`)
  await rename(tmp, file)
}

async function notionRequest(
  token: string,
  requestPath: string,
  fetchImpl: FetchLike,
  init?: { method?: string; body?: unknown },
) {
  const response = await fetchImpl(`https://api.notion.com/v1${requestPath}`, {
    method: init?.method,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (!response.ok) {
    if (response.status === 404) {
      throw new SongStoreError(404, 'Esa canción no está en la lista.')
    }
    throw new SongStoreError(503, 'Ahora no podemos guardar la lista de canciones.')
  }
  return response.json()
}

async function findDatabase(token: string, pageId: string, fetchImpl: FetchLike) {
  const id = notionId(pageId)
  let cursor = ''
  do {
    const query = new URLSearchParams({ page_size: '100' })
    if (cursor) query.set('start_cursor', cursor)
    const data = (await notionRequest(token, `/blocks/${id}/children?${query}`, fetchImpl)) as {
      results?: { id?: string; type?: string; child_database?: { title?: string } }[]
      has_more?: boolean
      next_cursor?: string
    }
    for (const block of data.results || []) {
      const title = block.child_database?.title || ''
      if (
        block.type === 'child_database' &&
        block.id &&
        title.trim().toLowerCase() === 'canciones'
      ) {
        return block.id
      }
    }
    cursor = data.has_more ? data.next_cursor || '' : ''
  } while (cursor)
  return ''
}

async function ensureDatabase(token: string, pageId: string, fetchImpl: FetchLike) {
  const existing = await findDatabase(token, pageId, fetchImpl)
  if (existing) return existing
  const created = (await notionRequest(token, '/databases', fetchImpl, {
    method: 'POST',
    body: {
      parent: { type: 'page_id', page_id: notionId(pageId) },
      title: [{ type: 'text', text: { content: 'Canciones' } }],
      properties: {
        Canción: { title: {} },
        Artista: { rich_text: {} },
        Votos: { number: { format: 'number' } },
      },
    },
  })) as { id?: string }
  if (!created.id) throw new SongStoreError(503, 'Ahora no podemos guardar la lista de canciones.')
  return created.id
}

function songFromPage(page: NotionPage): Song | null {
  const cancion = plain(page.properties?.Canción)
  const artista = plain(page.properties?.Artista)
  const votes = page.properties?.Votos as { number?: number | null } | undefined
  const votos = Number(votes?.number ?? 0)
  if (!page.id || !cancion) return null
  return {
    id: page.id,
    artista,
    cancion,
    votos: Number.isFinite(votos) ? votos : 0,
    created: page.created_time || '',
  }
}

async function querySongs(token: string, databaseId: string, fetchImpl: FetchLike) {
  const songs: Song[] = []
  let cursor = ''
  do {
    const data = (await notionRequest(token, `/databases/${databaseId}/query`, fetchImpl, {
      method: 'POST',
      body: {
        page_size: 100,
        start_cursor: cursor || undefined,
        sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
      },
    })) as { results?: NotionPage[]; has_more?: boolean; next_cursor?: string }
    for (const page of data.results || []) {
      const song = songFromPage(page)
      if (song) songs.push(song)
    }
    cursor = data.has_more ? data.next_cursor || '' : ''
  } while (cursor)
  return sortSongs(songs)
}

async function listFile(env: NodeJS.ProcessEnv) {
  return readSongs(songFilePath(env))
}

async function addFile(env: NodeJS.ProcessEnv, input: SongInput) {
  const file = songFilePath(env)
  return enqueue(file, async () => {
    const songs = await readSongs(file)
    songs.push({
      id: randomUUID(),
      artista: input.artista,
      cancion: input.cancion,
      votos: 1,
      created: new Date().toISOString(),
    })
    await writeSongs(file, songs)
    return sortSongs(songs)
  })
}

async function voteFile(env: NodeJS.ProcessEnv, id: string) {
  const file = songFilePath(env)
  return enqueue(file, async () => {
    const songs = await readSongs(file)
    const song = songs.find((item) => item.id === id)
    if (!song) return null
    song.votos += 1
    await writeSongs(file, songs)
    return sortSongs(songs)
  })
}

async function listNotion(env: NodeJS.ProcessEnv, fetchImpl: FetchLike) {
  const token = env.NOTION_TOKEN || ''
  const databaseId = await findDatabase(token, env.NOTION_PAGE_ID || DEFAULT_PAGE_ID, fetchImpl)
  if (!databaseId) return []
  return querySongs(token, databaseId, fetchImpl)
}

async function addNotion(env: NodeJS.ProcessEnv, fetchImpl: FetchLike, input: SongInput) {
  const token = env.NOTION_TOKEN || ''
  const pageId = env.NOTION_PAGE_ID || DEFAULT_PAGE_ID
  const databaseId = await ensureDatabase(token, pageId, fetchImpl)
  await notionRequest(token, '/pages', fetchImpl, {
    method: 'POST',
    body: {
      parent: { database_id: databaseId },
      properties: {
        Canción: { title: [{ text: { content: input.cancion } }] },
        Artista: { rich_text: [{ text: { content: input.artista } }] },
        Votos: { number: 1 },
      },
    },
  })
  return querySongs(token, databaseId, fetchImpl)
}

async function voteNotion(env: NodeJS.ProcessEnv, fetchImpl: FetchLike, id: string) {
  const token = env.NOTION_TOKEN || ''
  const databaseId = await findDatabase(token, env.NOTION_PAGE_ID || DEFAULT_PAGE_ID, fetchImpl)
  if (!databaseId) return null
  const page = (await notionRequest(token, `/pages/${id}`, fetchImpl)) as NotionPage
  const parentId = (page.parent?.database_id || '').replace(/-/g, '').toLowerCase()
  if (parentId !== databaseId.replace(/-/g, '').toLowerCase()) {
    throw new SongStoreError(404, 'Esa canción no está en la lista.')
  }
  const current = songFromPage(page)
  if (!current) throw new SongStoreError(404, 'Esa canción no está en la lista.')
  await notionRequest(token, `/pages/${id}`, fetchImpl, {
    method: 'PATCH',
    body: { properties: { Votos: { number: current.votos + 1 } } },
  })
  return querySongs(token, databaseId, fetchImpl)
}

function fetchOf(fetchImpl?: FetchLike): FetchLike {
  return fetchImpl || (globalThis.fetch as unknown as FetchLike)
}

export async function listSongs(env: NodeJS.ProcessEnv = process.env, fetchImpl?: FetchLike) {
  if (usesFile(env)) return listFile(env)
  return listNotion(env, fetchOf(fetchImpl))
}

export async function addSong(
  input: unknown,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: FetchLike,
) {
  const parsed = parseSongInput(input)
  if (!parsed) throw new SongStoreError(400, 'Escribe el artista y la canción.')
  if (usesFile(env)) return addFile(env, parsed)
  return addNotion(env, fetchOf(fetchImpl), parsed)
}

export async function voteSong(
  id: string,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: FetchLike,
) {
  if (!isSongId(id)) throw new SongStoreError(404, 'Esa canción no está en la lista.')
  if (usesFile(env)) return voteFile(env, id)
  return voteNotion(env, fetchOf(fetchImpl), id)
}
