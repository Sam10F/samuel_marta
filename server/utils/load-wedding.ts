import { readFile } from 'node:fs/promises'
import { DEFAULT_PAGE_ID } from '../../shared/config'
import { documentFromNotion } from '../../shared/document'
import { loadWeddingFromNotion } from '../../shared/notion'

export async function loadWeddingFromEnv(env: NodeJS.ProcessEnv = process.env) {
  if (env.CONTENT_FIXTURE) {
    const raw = JSON.parse(await readFile(env.CONTENT_FIXTURE, 'utf8')) as {
      title?: string
      blocks?: []
      coverUrl?: string | null
    }
    return documentFromNotion(raw)
  }
  return loadWeddingFromNotion({
    token: env.NOTION_TOKEN || '',
    pageId: env.NOTION_PAGE_ID || DEFAULT_PAGE_ID,
  })
}
