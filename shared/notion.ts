import { DEFAULT_PAGE_ID, NOTION_VERSION } from './config'
import { coverFromNotion, documentFromNotion, pageTitleFromNotion } from './document'
import { plainFromRichText } from './text'
import type { NotionBlock, NotionCell, NotionDatabase, NotionRow, RichText } from './types'

function notionId(value: string) {
  const hex = String(value || '')
    .replace(/-/g, '')
    .match(/[0-9a-fA-F]{32}/)
  if (!hex) throw new Error('La página de Notion no tiene un identificador válido.')
  const id = hex[0].toLowerCase()
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
}

type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; method?: string; body?: string },
) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
}>

async function notionRequest(
  token: string,
  path: string,
  fetchImpl: FetchLike,
  init?: { method?: string; body?: unknown },
) {
  const response = await fetchImpl(`https://api.notion.com/v1${path}`, {
    method: init?.method,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (!response.ok) {
    throw new Error(`Notion respondió ${response.status} al leer la invitación.`)
  }
  return response.json()
}

const SKIPPED_CELL = new Set([
  'created_time',
  'last_edited_time',
  'created_by',
  'last_edited_by',
  'formula',
  'rollup',
  'relation',
  'unique_id',
  'verification',
])

function cellFromProperty(name: string, property: unknown): NotionCell | null {
  if (!property || typeof property !== 'object') return null
  const prop = property as Record<string, unknown>
  const type = String(prop.type || '')
  if (!type || SKIPPED_CELL.has(type)) return null
  if (type === 'title' || type === 'rich_text') {
    return { name, type, text: plainFromRichText((prop[type] as RichText[] | undefined) || []) }
  }
  if (type === 'email' || type === 'phone_number' || type === 'url') {
    return { name, type, text: String(prop[type] || '') }
  }
  if (type === 'select' || type === 'status') {
    const selected = prop[type] as { name?: string } | null
    return { name, type, text: selected?.name || '' }
  }
  if (type === 'multi_select') {
    const selected = (prop[type] as { name?: string }[] | undefined) || []
    return {
      name,
      type,
      text: selected
        .map((item) => item.name || '')
        .filter(Boolean)
        .join(', '),
    }
  }
  if (type === 'number') {
    return { name, type, text: prop[type] == null ? '' : String(prop[type]) }
  }
  if (type === 'checkbox') {
    return { name, type, text: prop[type] ? 'Sí' : '' }
  }
  if (type === 'date') {
    const date = prop.date as { start?: string; end?: string } | null
    const start = date?.start || ''
    return { name, type, text: start && date?.end ? `${start} – ${date.end}` : start }
  }
  if (type === 'files') {
    const files = (
      (prop.files as { name?: string; file?: { url?: string }; external?: { url?: string } }[]) ||
      []
    )
      .map((file) => ({
        name: file.name || '',
        url: file.file?.url || file.external?.url || '',
      }))
      .filter((file) => file.url)
    return {
      name,
      type,
      text: files
        .map((file) => file.name)
        .filter(Boolean)
        .join(', '),
      files,
    }
  }
  return { name, type, text: '' }
}

async function fetchDatabase(token: string, databaseId: string, fetchImpl: FetchLike) {
  const rows: NotionRow[] = []
  let cursor = ''
  do {
    const body: { page_size: number; start_cursor?: string } = { page_size: 100 }
    if (cursor) body.start_cursor = cursor
    const data = (await notionRequest(token, `/databases/${databaseId}/query`, fetchImpl, {
      method: 'POST',
      body,
    })) as {
      results?: { properties?: Record<string, unknown> }[]
      has_more?: boolean
      next_cursor?: string
    }
    for (const page of data.results || []) {
      const cells: NotionCell[] = []
      for (const [name, property] of Object.entries(page.properties || {})) {
        const cell = cellFromProperty(name, property)
        if (cell) cells.push(cell)
      }
      rows.push({ cells })
    }
    cursor = data.has_more ? data.next_cursor || '' : ''
  } while (cursor)
  const database: NotionDatabase = { rows }
  return database
}

async function fetchBlocks(token: string, blockId: string, fetchImpl: FetchLike) {
  const blocks: NotionBlock[] = []
  let cursor = ''
  do {
    const query = new URLSearchParams({ page_size: '100' })
    if (cursor) query.set('start_cursor', cursor)
    const data = (await notionRequest(
      token,
      `/blocks/${blockId}/children?${query}`,
      fetchImpl,
    )) as {
      results?: NotionBlock[]
      has_more?: boolean
      next_cursor?: string
    }
    for (const block of data.results || []) {
      if (block.type === 'child_database' && block.id) {
        block.database = await fetchDatabase(token, block.id, fetchImpl)
      } else if (block.has_children && block.type !== 'child_page' && block.id) {
        block.children = await fetchBlocks(token, block.id, fetchImpl)
      }
      blocks.push(block)
    }
    cursor = data.has_more ? data.next_cursor || '' : ''
  } while (cursor)
  return blocks
}

export async function loadWeddingFromNotion({
  token,
  pageId = DEFAULT_PAGE_ID,
  fetchImpl = fetch as unknown as FetchLike,
}: {
  token?: string
  pageId?: string
  fetchImpl?: FetchLike
} = {}) {
  if (!token) throw new Error('Falta NOTION_TOKEN para leer la página de la boda.')
  const id = notionId(pageId)
  const page = (await notionRequest(token, `/pages/${id}`, fetchImpl)) as {
    properties?: Record<string, { type?: string; title?: { plain_text?: string }[] }>
    cover?: { external?: { url?: string }; file?: { url?: string } } | null
  }
  const blocks = await fetchBlocks(token, id, fetchImpl)
  return documentFromNotion({
    title: pageTitleFromNotion(page),
    coverUrl: coverFromNotion(page),
    blocks,
  })
}
