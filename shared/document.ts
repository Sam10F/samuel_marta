import {
  eventLineCovers,
  escapeHtml,
  extractContacts,
  htmlFromRichText,
  isEventHeading,
  normalizePhone,
  plainFromRichText,
  safeUrl,
  sectionRole,
  slugify,
  splitEventLine,
} from './text'
import type {
  Contact,
  NotionBlock,
  NotionCell,
  NotionRow,
  RichText,
  Section,
  SectionImage,
  WeddingDocument,
} from './types'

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

function paragraphTexts(blocks: NotionBlock[]) {
  return blocks
    .filter((block) => block.type === 'paragraph')
    .map((block) => plainFromRichText(rich(block)).trim())
}

function sectionFromHeading(heading: string, blocks: NotionBlock[]): Section {
  const pieces = blocks.map(blockHtml)
  const html = groupLists(pieces)
  const paragraphs = paragraphTexts(blocks)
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
    paragraphs,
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
  const pageTitle = String(title || '').trim()
  const sections: Section[] = []
  const couple: Person[] = []
  let current: { heading: string; blocks: NotionBlock[] } | null = null
  const loose: NotionBlock[] = []
  let started = false

  const flush = () => {
    if (!current) return
    const section = sectionFromHeading(current.heading, current.blocks)
    current = null
    if (!section.heading && section.empty) return
    sections.push(section)
  }

  for (const block of blocks) {
    if (block.type === 'child_database') {
      flush()
      started = true
      const built = sectionFromDatabase(block, pageTitle)
      couple.push(...built.people)
      sections.push(built.section)
      continue
    }
    if (/^heading_[123]$/.test(block.type)) {
      flush()
      started = true
      current = { heading: plainFromRichText(rich(block)).trim(), blocks: [] }
      continue
    }
    if (!started) loose.push(block)
    else {
      if (!current) current = { heading: '', blocks: [] }
      current.blocks.push(block)
    }
  }
  flush()

  const intro = loose.length ? sectionFromHeading('', loose) : null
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
  let dateText = uniqueLines(date?.plain || '')
  let placeText = uniqueLines(place?.plain || '')
  const event = bodySections.find((section) => isEventHeading(section.heading) && !section.empty)
  if (event) {
    const parsed = splitEventLine(event.plain)
    if (parsed) {
      if (!dateText) dateText = parsed.date
      if (!placeText) placeText = parsed.place
      if (!date && !place && eventLineCovers(event.plain, parsed)) event.role = 'event'
    }
  }
  const contacts = bodySections.flatMap((section) => section.contacts)
  if (intro) contacts.push(...intro.contacts)
  const givenNames = couple.map((person) => person.given).filter(Boolean)

  return {
    // Names on the page come from Prometidos, so one edit updates the heading and the contacts.
    title: givenNames.length ? joinSpanish(givenNames) : pageTitle,
    givenNames,
    coverUrl: safeUrl(coverUrl),
    dateText,
    placeText,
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

interface Person {
  role: string
  given: string
  surnames: string[]
  full: string
  emails: string[]
  phones: string[]
  phoneLabels: string[]
  extras: { name: string; text: string }[]
  images: SectionImage[]
}

function joinSpanish(parts: string[]) {
  if (parts.length <= 1) return parts[0] || ''
  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`
}

function foldName(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

function isGivenName(name: string) {
  const folded = foldName(name)
  return folded === 'nombre' || folded === 'nombre de pila'
}

function isSurname(name: string) {
  return /apellido|surname/.test(foldName(name))
}

function databaseTitle(block: NotionBlock) {
  const data = blockData(block)
  if (typeof data.title === 'string') return data.title.trim()
  if (Array.isArray(data.title)) return plainFromRichText(data.title as RichText[]).trim()
  return ''
}

function textParagraph(text: string, className = '') {
  const value = text.trim()
  if (!value) return ''
  const classAttr = className ? ` class="${className}"` : ''
  return `<p${classAttr}>${escapeHtml(value)}</p>`
}

function linkedParagraph(text: string) {
  const value = text.trim()
  if (!value) return ''
  return `<p>${htmlFromRichText([{ plain_text: value }])}</p>`
}

function peopleFromRows(rows: NotionRow[]) {
  const people: Person[] = []
  for (const row of rows) {
    const title = row.cells.find((cell) => cell.type === 'title')
    const givenCell = row.cells.find((cell) => isGivenName(cell.name) && cell.type !== 'title')
    const surnameCells = row.cells
      .filter((cell) => isSurname(cell.name))
      .sort(
        (a, b) => surnameRank(a.name) - surnameRank(b.name) || a.name.localeCompare(b.name, 'es'),
      )
    const emails = uniqueValues(
      row.cells
        .filter((cell) => cell.type === 'email' || /mail|correo/.test(foldName(cell.name)))
        .map((cell) => cell.text.trim().toLowerCase()),
    )
    const phoneLabels = uniqueValues(
      row.cells
        .filter(
          (cell) =>
            cell.type === 'phone_number' || /telefono|phone|movil/.test(foldName(cell.name)),
        )
        .map((cell) => cell.text.trim()),
    )
    const phones = uniqueValues(phoneLabels.map((phone) => normalizePhone(phone)))
    const given = (givenCell?.text || (!givenCell ? title?.text : '') || '').trim()
    const surnames = surnameCells.map((cell) => cell.text.trim()).filter(Boolean)
    const role = (givenCell ? title?.text : '')?.trim() || ''
    const full = [given, ...surnames].filter(Boolean).join(' ') || role
    const used = new Set<NotionCell>([
      ...(title ? [title] : []),
      ...(givenCell ? [givenCell] : []),
      ...surnameCells,
    ])
    const extras = row.cells
      .filter(
        (cell) =>
          !used.has(cell) &&
          cell.type !== 'files' &&
          cell.type !== 'email' &&
          cell.type !== 'phone_number',
      )
      .filter((cell) => !/mail|correo|telefono|phone|movil/.test(foldName(cell.name)))
      .filter((cell) => cell.text.trim())
      .map((cell) => ({ name: cell.name, text: cell.text.trim() }))
    const images = imagesFromRow(row, full || role)
    if (!full && emails.length === 0 && phones.length === 0 && images.length === 0) continue
    people.push({ role, given, surnames, full, emails, phones, phoneLabels, extras, images })
  }
  return people
}

function surnameRank(name: string) {
  const match = name.match(/\d+/)
  return match ? Number(match[0]) : 0
}

function uniqueValues(values: string[]) {
  return [...new Set(values.filter(Boolean))]
}

function namePosition(name: string, pageTitle: string) {
  const needle = foldName(name)
  if (!needle) return -1
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
    'u',
  )
  const match = pattern.exec(foldName(pageTitle))
  return match ? match.index : -1
}

function orderPeople(people: Person[], pageTitle: string) {
  const located = people.map((person, index) => ({
    person,
    index,
    pos: person.given ? namePosition(person.given, pageTitle) : -1,
  }))
  const named = located.filter((item) => item.person.given)
  const titleHasEveryone = named.length > 0 && named.every((item) => item.pos >= 0)
  return located
    .sort((a, b) => {
      if (titleHasEveryone && a.pos >= 0 && b.pos >= 0 && a.pos !== b.pos) return a.pos - b.pos
      const role = a.person.role.localeCompare(b.person.role, 'es', {
        numeric: true,
        sensitivity: 'base',
      })
      if (role) return role
      return a.index - b.index
    })
    .map((item) => item.person)
}

function isPeopleDatabase(title: string, rows: NotionRow[]) {
  if (/prometid|novi[oa]|contrayent/.test(foldName(title))) return true
  return rows.some((row) =>
    row.cells.some(
      (cell) =>
        isGivenName(cell.name) ||
        isSurname(cell.name) ||
        cell.type === 'email' ||
        cell.type === 'phone_number',
    ),
  )
}

function isPhotoDatabase(title: string, rows: NotionRow[]) {
  if (/foto|imagen|galer/.test(foldName(title))) return true
  return rows.some((row) => row.cells.some((cell) => (cell.files?.length || 0) > 0))
}

function imagesFromRow(row: NotionRow, caption: string) {
  const images: SectionImage[] = []
  for (const cell of row.cells) {
    for (const file of cell.files || []) {
      const src = safeUrl(file.url)
      if (!src) continue
      images.push({ src, alt: caption || file.name || 'Foto' })
    }
  }
  return images
}

function figureHtml(images: SectionImage[]) {
  if (!images.length) return ''
  const figures = images
    .map((image) => {
      const caption = image.alt ? `<figcaption>${escapeHtml(image.alt)}</figcaption>` : ''
      return `<figure><img src="${escapeAttr(image.src)}" alt="${escapeAttr(image.alt)}">${caption}</figure>`
    })
    .join('')
  return `<div class="gallery">${figures}</div>`
}

function peopleSection(title: string, rows: NotionRow[], pageTitle: string) {
  const people = orderPeople(peopleFromRows(rows), pageTitle)
  const articles = people
    .map((person) => {
      const bits = [
        person.role && person.role !== person.full ? textParagraph(person.role, 'person-role') : '',
        textParagraph(person.full),
        ...person.emails.map((email) => linkedParagraph(email)),
        ...person.phoneLabels.map((phone) => linkedParagraph(phone)),
        ...person.extras.map((extra) => linkedParagraph(`${extra.name}: ${extra.text}`)),
        figureHtml(person.images),
      ]
      return `<article class="person">${bits.filter(Boolean).join('')}</article>`
    })
    .join('')
  const contacts: Contact[] = people
    .filter((person) => person.full || person.emails.length || person.phones.length)
    .map((person) => ({
      label: person.full,
      emails: person.emails,
      phones: person.phones,
    }))
  const plain = people
    .flatMap((person) => [
      person.role,
      person.full,
      ...person.emails,
      ...person.phoneLabels,
      ...person.extras.map((extra) => `${extra.name}: ${extra.text}`),
    ])
    .filter(Boolean)
    .join('\n')
  const images = people.flatMap((person) => person.images)
  return { people, section: finishSection(title, 'contact', articles, plain, contacts, images) }
}

function photoSection(title: string, rows: NotionRow[]) {
  const images = dedupePhotos(rows)
  const plain = images
    .map((image) => image.alt)
    .filter(Boolean)
    .join('\n')
  return {
    people: [],
    section: finishSection(title, 'photos', figureHtml(images), plain, [], images),
  }
}

function dedupePhotos(rows: NotionRow[]) {
  const ranked = [...rows].sort((a, b) => {
    const aTitle = a.cells.find((cell) => cell.type === 'title')?.text.trim() || ''
    const bTitle = b.cells.find((cell) => cell.type === 'title')?.text.trim() || ''
    if (!aTitle && bTitle) return 1
    if (aTitle && !bTitle) return -1
    return aTitle.localeCompare(bTitle, 'es', { numeric: true, sensitivity: 'base' })
  })
  const images: SectionImage[] = []
  const seen = new Map<string, number>()
  for (const row of ranked) {
    const caption = row.cells.find((cell) => cell.type === 'title')?.text.trim() || ''
    const tags =
      row.cells.find((cell) => cell.type === 'multi_select' && cell.text.trim())?.text.trim() || ''
    const alt = [caption, tags].filter(Boolean).join(' · ')
    for (const cell of row.cells) {
      for (const file of cell.files || []) {
        const src = safeUrl(file.url)
        if (!src) continue
        const key = (file.name || src.split('?')[0] || src).toLowerCase()
        const image = { src, alt: alt || file.name || 'Foto' }
        const previous = seen.get(key)
        if (previous == null) {
          seen.set(key, images.length)
          images.push(image)
          continue
        }
        const current = images[previous]
        if (current && !caption && current.alt) continue
        if (caption) images[previous] = image
      }
    }
  }
  return images
}

function genericDatabaseSection(title: string, rows: NotionRow[]) {
  const blocks = rows
    .map((row) => {
      const titleCell = row.cells.find((cell) => cell.type === 'title' && cell.text.trim())
      const images = imagesFromRow(row, titleCell?.text.trim() || title)
      const fields = row.cells
        .filter((cell) => cell !== titleCell && cell.type !== 'files' && cell.text.trim())
        .map((cell) => linkedParagraph(`${cell.name}: ${cell.text.trim()}`))
      const bits = [
        textParagraph(titleCell?.text.trim() || ''),
        ...fields,
        figureHtml(images),
      ].filter(Boolean)
      if (!bits.length) return ''
      return `<article class="person">${bits.join('')}</article>`
    })
    .filter(Boolean)
  const html = blocks.join('')
  const plain = rows
    .flatMap((row) => row.cells.map((cell) => cell.text.trim()))
    .filter(Boolean)
    .join('\n')
  const images = rows.flatMap((row) => imagesFromRow(row, title))
  return {
    people: [] as Person[],
    section: finishSection(title, 'general', html, plain, extractContacts(plain), images),
  }
}

function finishSection(
  heading: string,
  role: Section['role'],
  html: string,
  plain: string,
  contacts: Contact[],
  images: SectionImage[],
): Section {
  const text = uniqueLines(plain)
  const links = [...html.matchAll(/href="(https?:[^"]+)"/g)]
    .map((match) => match[1] || '')
    .filter(Boolean)
  return {
    id: '',
    heading,
    role,
    html,
    plain: text,
    paragraphs: [],
    contacts,
    links,
    images,
    empty: !text.trim() && images.length === 0 && links.length === 0,
  }
}

function sectionFromDatabase(block: NotionBlock, pageTitle: string) {
  const title = databaseTitle(block) || 'Sección'
  const rows = block.database?.rows || []
  if (isPeopleDatabase(title, rows)) return peopleSection(title, rows, pageTitle)
  if (isPhotoDatabase(title, rows)) return photoSection(title, rows)
  return genericDatabaseSection(title, rows)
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
