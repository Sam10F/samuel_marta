import { safeUrl } from './text'
import type { Section, SectionImage, WeddingDocument } from './types'

export type VenueKind = 'ceremonia' | 'banquete' | 'hoteles'

export interface VenueView {
  title: string
  web: string
  webHref: string
  date: string
  time: string
  phone: string
  location: string
  notes: string[]
  images: SectionImage[]
}

function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function emptyVenue(): VenueView {
  return {
    title: '',
    web: '',
    webHref: '',
    date: '',
    time: '',
    phone: '',
    location: '',
    notes: [],
    images: [],
  }
}

function matches(heading: string, kind: VenueKind) {
  const text = fold(heading)
  if (kind === 'hoteles') return /hotel/.test(text)
  if (kind === 'ceremonia') return /ceremonia/.test(text)
  return /banquete/.test(text)
}

function htmlText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|li|article|figcaption)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function imagesIn(html: string): SectionImage[] {
  return [...html.matchAll(/<img src="([^"]+)" alt="([^"]*)"/g)].map((match) => ({
    src: match[1] || '',
    alt: match[2] || '',
  }))
}

const FIELDS = [
  { key: 'web', pattern: /^(web|pagina|sitio web)\b/ },
  { key: 'date', pattern: /^fecha\b/ },
  { key: 'time', pattern: /^hora\b/ },
  { key: 'phone', pattern: /^(telefono|movil)\b/ },
  { key: 'location', pattern: /^(ubicacion|direccion|lugar)\b/ },
] as const

function labelKey(line: string) {
  const folded = fold(line).trim()
  return FIELDS.find((field) => field.pattern.test(folded))?.key
}

function valueAfterColon(line: string) {
  const index = line.indexOf(':')
  return index >= 0 ? line.slice(index + 1).trim() : ''
}

function hrefFor(value: string) {
  const direct = safeUrl(value)
  if (direct) return direct
  if (/^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(value)) return safeUrl(`https://${value}`) || ''
  return ''
}

function webLabel(value: string, href: string) {
  if (!href) return value
  try {
    const url = new URL(href)
    const path = url.pathname === '/' ? '' : url.pathname
    return `${url.host}${path}`
  } catch {
    return value
  }
}

function kindOnly(heading: string, kind: VenueKind) {
  const text = fold(heading).replace(/[^a-z]/g, '')
  if (kind === 'hoteles') return text === 'hotel' || text === 'hoteles'
  return text === kind
}

function parseLines(
  lines: string[],
  titleHint: string,
  kind: VenueKind,
  images: SectionImage[],
): VenueView {
  const venue = emptyVenue()
  const notes: string[] = []
  let title = kindOnly(titleHint, kind) ? '' : titleHint.trim()
  for (const line of lines) {
    const key = labelKey(line)
    if (!key) {
      if (kindOnly(line, kind)) continue
      if (!title) title = line
      else notes.push(line)
      continue
    }
    const value = valueAfterColon(line)
    if (key === 'web') venue.web = value
    if (key === 'date') venue.date = value
    if (key === 'time') venue.time = value
    if (key === 'phone') venue.phone = value
    if (key === 'location') venue.location = value
  }
  venue.title = title
  venue.notes = notes
  venue.images = images.filter((image) => image.src)
  const href = hrefFor(venue.web)
  venue.webHref = href
  if (href) venue.web = webLabel(venue.web, href)
  return venue
}

function hasContent(venue: VenueView) {
  return Boolean(
    venue.title ||
    venue.web ||
    venue.date ||
    venue.time ||
    venue.phone ||
    venue.location ||
    venue.notes.length ||
    venue.images.length,
  )
}

function blocks(section: Section) {
  const articles = section.html.split(/<article class="person">/i).slice(1)
  if (!articles.length) {
    return [
      {
        title: section.heading,
        text: `${section.heading}\n${section.plain}`,
        html: section.html,
        images: section.images,
      },
    ]
  }
  return articles.map((article) => {
    const html = article.replace(/<\/article>\s*$/i, '')
    return { title: '', text: htmlText(html), html, images: imagesIn(html) }
  })
}

export function venueViews(doc: WeddingDocument, kind: VenueKind): VenueView[] {
  const sections = doc.sections.filter((section) => matches(section.heading, kind))
  if (!sections.length) return [emptyVenue()]
  const views = sections.flatMap((section) =>
    blocks(section).map((block) =>
      parseLines(
        block.text
          .split(/\n+/)
          .map((line) => line.trim())
          .filter(Boolean),
        block.title,
        kind,
        block.images,
      ),
    ),
  )
  const filled = views.filter(hasContent)
  return filled.length ? filled : [emptyVenue()]
}
