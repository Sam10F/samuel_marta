import { CACHE_MS, DEFAULT_PAGE_ID } from '../../shared/config'
import type { WeddingDocument } from '../../shared/types'
import { loadWeddingFromEnv } from '../utils/load-wedding'

let cache: { at: number; key: string; doc: WeddingDocument } | null = null

export default defineEventHandler(async () => {
  const key = process.env.CONTENT_FIXTURE || process.env.NOTION_PAGE_ID || DEFAULT_PAGE_ID
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return cache.doc
  try {
    const doc = await loadWeddingFromEnv()
    cache = { at: Date.now(), key, doc }
    return doc
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'No se pudo preparar la invitación.')
    throw createError({
      statusCode: 503,
      message: 'Ahora no podemos mostrar la invitación',
    })
  }
})
