import { DEFAULT_PAGE_ID, NOTION_VERSION } from './config'
import { coverFromNotion, documentFromNotion, pageTitleFromNotion } from './document'
import type { NotionBlock } from './types'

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
  init?: { headers?: Record<string, string> },
) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
}>

async function notionGet(token: string, path: string, fetchImpl: FetchLike) {
  const response = await fetchImpl(`https://api.notion.com/v1${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
    },
  })
  if (!response.ok) {
    throw new Error(`Notion respondió ${response.status} al leer la invitación.`)
  }
  return response.json()
}

async function fetchBlocks(token: string, blockId: string, fetchImpl: FetchLike) {
  const blocks: NotionBlock[] = []
  let cursor = ''
  do {
    const query = new URLSearchParams({ page_size: '100' })
    if (cursor) query.set('start_cursor', cursor)
    const data = (await notionGet(token, `/blocks/${blockId}/children?${query}`, fetchImpl)) as {
      results?: NotionBlock[]
      has_more?: boolean
      next_cursor?: string
    }
    for (const block of data.results || []) {
      if (block.has_children && block.type !== 'child_page' && block.id) {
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
  const page = (await notionGet(token, `/pages/${id}`, fetchImpl)) as {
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
