import {
  extractContacts,
  htmlFromRichText,
  plainFromRichText,
  safeUrl,
  sectionRole,
  slugify,
} from './text'
import type { Contact, NotionBlock, RichText, Section, WeddingDocument } from './types'

function rich(block: NotionBlock) {
  const data = blockData(block)
  return (data.rich_text as RichText[] | undefined) || []
}

function blockData(block: NotionBlock) {
  const direct = block[block.type]
  if (direct && typeof direct === 'object') return direct as Record<string, unknown>
  return {}
}

function escapeAttr(value: unknown) {
  return String(value).replace(/[&<>"']/g, (char) => {
    return (
      {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[char] || char
    )
  })
}

function blockHtml(block: NotionBlock): string {
  const type = block.type
  const data = blockData(block)
  const text = htmlFromRichText((data.rich_text as RichText[] | undefined) || [])
  const children = (block.children || []).map(blockHtml).join('')

  if (type === 'paragraph') return text || children ? `<p>${text}</p>${children}` : ''
  if (type === 'quote') return `<blockquote>${text}${children}</blockquote>`
  if (type === 'callout') return `<aside class="callout">${text}${children}</aside>`
  if (type === 'bulleted_list_item') return `<li>${text}${children}</li>`
  if (type === 'numbered_list_item') return `<li data-numbered="true">${text}${children}</li>`
  if (type === 'to_do') {
    const mark = data.checked ? 'Hecho' : 'Pendiente'
    return `<p>${mark}. ${text}</p>${children}`
  }
  if (type === 'divider') return '<hr>'
  if (type === 'toggle') return `<details><summary>${text}</summary>${children}</details>`
  if (type === 'image') {
    const file = data.file as { url?: string } | undefined
    const external = data.external as { url?: string } | undefined
    const src = safeUrl(file?.url || external?.url)
    if (!src) return ''
    const caption = (data.caption as RichText[] | undefined) || []
    const alt = plainFromRichText(caption) || ''
    const captionHtml = htmlFromRichText(caption)
    return `<figure><img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}">${captionHtml ? `<figcaption>${captionHtml}</figcaption>` : ''}</figure>`
  }
  if (type === 'bookmark' || type === 'link_preview' || type === 'embed') {
    const src = safeUrl(data.url)
    if (!src) return text
    const label = text || escapeAttr(src)
    return `<p><a href="${escapeAttr(src)}">${label}</a></p>`
  }
  if (type === 'video' || type === 'file' || type === 'pdf') {
    const file = data.file as { url?: string } | undefined
    const external = data.external as { url?: string } | undefined
    const src = safeUrl(file?.url || external?.url)
    return src ? `<p><a href="${escapeAttr(src)}">${text || 'Abrir archivo'}</a></p>` : ''
  }
  if (type === 'child_page') return ''
  if (text) return `<p>${text}</p>${children}`
  return children
}

function groupLists(htmlParts: string[]) {
  const output: string[] = []
  let bullets: string[] = []
  let numbers: string[] = []
  const flush = () => {
    if (bullets.length) {
      output.push(`<ul>${bullets.join('')}</ul>`)
      bullets = []
    }
    if (numbers.length) {
      output.push(`<ol>${numbers.join('')}</ol>`)
      numbers = []
    }
  }
  for (const part of htmlParts) {
    if (part.startsWith('<li data-numbered')) {
      if (bullets.length) flush()
      numbers.push(part.replace(' data-numbered="true"', ''))
      continue
    }
    if (part.startsWith('<li>')) {
      if (numbers.length) flush()
      bullets.push(part)
      continue
    }
    flush()
    if (part) output.push(part)
  }
  flush()
  return output.join('')
}

function sectionFromHeading(heading: string, blocks: NotionBlock[]): Section {
  const pieces = blocks.map(blockHtml)
  const html = groupLists(pieces)
  const plain = blocks
    .map((block) => {
      const data = blockData(block)
      return plainFromRichText(
        (data.rich_text as RichText[] | undefined) ||
          (data.caption as RichText[] | undefined) ||
          [],
      )
    })
    .join('\n')
  const links = [...html.matchAll(/href="([^"]+)"/g)]
    .map((match) => match[1] || '')
    .filter((href) => /^https?:/i.test(href))
  const images = [...html.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)].map((match) => ({
    src: match[1] || '',
    alt: match[2] || '',
  }))
  const empty = !plain.trim() && images.length === 0 && links.length === 0
  return {
    id: '',
    heading,
    role: sectionRole(heading),
    html,
    plain: uniqueLines(plain),
    contacts: extractContacts(plain),
    links,
    images,
    empty,
  }
}

export function documentFromNotion({
  title,
  blocks = [],
  coverUrl = null,
}: {
  title?: string
  blocks?: NotionBlock[]
  coverUrl?: string | null
}): WeddingDocument {
  const sections: Section[] = []
  let current: { heading: string; blocks: NotionBlock[] } | null = null
  const loose: NotionBlock[] = []

  for (const block of blocks) {
    if (/^heading_[123]$/.test(block.type)) {
      if (current) sections.push(sectionFromHeading(current.heading, current.blocks))
      current = { heading: plainFromRichText(rich(block)).trim(), blocks: [] }
      continue
    }
    if (!current) loose.push(block)
    else current.blocks.push(block)
  }
  if (current) sections.push(sectionFromHeading(current.heading, current.blocks))

  const intro = loose.length ? sectionFromHeading('', loose) : null
  const pageTitle = String(title || '').trim()
  const bodySections = sections.filter((section) => {
    const sameTitle =
      pageTitle && section.heading.localeCompare(pageTitle, 'es', { sensitivity: 'accent' }) === 0
    return !(sameTitle && section.empty)
  })
  const used = new Set<string>()
  for (const section of bodySections) {
    const base = slugify(section.heading)
    let id = base
    let n = 2
    while (used.has(id)) id = `${base}-${n++}`
    used.add(id)
    section.id = id
  }

  const date = bodySections.find((section) => section.role === 'date' && !section.empty)
  const place = bodySections.find((section) => section.role === 'place' && !section.empty)
  const contacts = bodySections.flatMap((section) => section.contacts)
  if (intro) contacts.push(...intro.contacts)

  return {
    title: pageTitle,
    coverUrl: safeUrl(coverUrl),
    dateText: uniqueLines(date?.plain || ''),
    placeText: uniqueLines(place?.plain || ''),
    introHtml: intro && !intro.empty ? intro.html : '',
    sections: bodySections,
    contacts: dedupeContacts(contacts),
  }
}

function uniqueLines(plain: string) {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const line of String(plain).split(/\n+/)) {
    const trimmed = line.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    lines.push(trimmed)
  }
  return lines.join('\n')
}

function dedupeContacts(contacts: Contact[]) {
  const seen = new Set<string>()
  const result: Contact[] = []
  for (const contact of contacts) {
    const key = `${contact.label}|${contact.emails.join()}|${contact.phones.join()}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(contact)
  }
  return result
}

export function pageTitleFromNotion(page: {
  properties?: Record<string, { type?: string; title?: RichText[] }>
}) {
  const properties = page?.properties || {}
  for (const property of Object.values(properties)) {
    if (property?.type === 'title') return plainFromRichText(property.title || [])
  }
  return ''
}

export function coverFromNotion(page: {
  cover?: { external?: { url?: string }; file?: { url?: string } } | null
}) {
  return page?.cover?.external?.url || page?.cover?.file?.url || null
}
