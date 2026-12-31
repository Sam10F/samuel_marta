export interface RichText {
  plain_text?: string
  href?: string | null
  annotations?: {
    bold?: boolean
    italic?: boolean
    strikethrough?: boolean
    underline?: boolean
    code?: boolean
  }
  text?: { content?: string; link?: { url?: string } | null }
}

export interface NotionBlock {
  id?: string
  type: string
  has_children?: boolean
  children?: NotionBlock[]
  database?: NotionDatabase
  [key: string]: unknown
}

export interface Contact {
  label: string
  emails: string[]
  phones: string[]
}

export interface SectionImage {
  src: string
  alt: string
}

export type SectionRole =
  | 'confirmation'
  | 'contact'
  | 'date'
  | 'place'
  | 'event'
  | 'photos'
  | 'story'
  | 'schedule'
  | 'general'

export interface NotionFile {
  name: string
  url: string
}

export interface NotionCell {
  name: string
  type: string
  text: string
  files?: NotionFile[]
}

export interface NotionRow {
  cells: NotionCell[]
}

export interface NotionDatabase {
  rows: NotionRow[]
}

export interface Section {
  id: string
  heading: string
  role: SectionRole
  html: string
  plain: string
  /** Plain text of each top-level paragraph, in page order. Empty paragraphs stay. */
  paragraphs: string[]
  contacts: Contact[]
  links: string[]
  images: SectionImage[]
  empty: boolean
}

export interface WeddingDocument {
  title: string
  givenNames: string[]
  coverUrl: string | null
  dateText: string
  placeText: string
  introHtml: string
  sections: Section[]
  contacts: Contact[]
}

export interface Rsvp {
  nombre: string
  asistencia: 'si' | 'no'
  personas: number
  mensaje: string
}

export interface SavedRsvp extends Rsvp {
  at: string
}

export interface ThanksAction {
  kind: 'mail' | 'whatsapp'
  label: string
  href: string
}

export interface ThanksPayload {
  honeypot?: boolean
  rsvp?: SavedRsvp
  actions?: ThanksAction[]
}
