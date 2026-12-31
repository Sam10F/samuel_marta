import { contactPhrase, safeUrl, whatsAppNumber } from './text'
import type { Contact, Rsvp, Section, ThanksAction, WeddingDocument } from './types'

/** Title and lead for the Música section. Missing parts stay empty. */
export function musicCopy(doc: WeddingDocument | null | undefined) {
  const section = doc?.sections.find((item) => item.heading === 'Música')
  const paragraphs = section?.paragraphs ?? []
  const title = (paragraphs[0] ?? '').trim()
  const description = paragraphs
    .slice(1)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .join(' ')
  return { title, description }
}

export interface FooterRun {
  text: string
  href?: string
}

const FOOTER_HEADING = 'Footer'

function decodeFooterText(value: string) {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function footerRuns(inner: string): FooterRun[] {
  const runs: FooterRun[] = []
  const pattern = /<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>|([^<]+)|<[^>]*>/g
  for (const match of inner.matchAll(pattern)) {
    if (match[1] != null) {
      const text = decodeFooterText((match[2] || '').replace(/<[^>]+>/g, ''))
      if (!text) continue
      const href = safeUrl(decodeFooterText(match[1]))
      runs.push(href ? { text, href } : { text })
      continue
    }
    if (match[3]) {
      const text = decodeFooterText(match[3])
      if (text) runs.push({ text })
    }
  }
  const merged: FooterRun[] = []
  for (const run of runs) {
    const previous = merged[merged.length - 1]
    if (previous && !previous.href && !run.href) previous.text += run.text
    else merged.push({ ...run })
  }
  return merged
}

function footerPlain(runs: FooterRun[]) {
  return runs
    .map((run) => run.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Paragraphs under the Notion heading Footer. Empty when that section is missing or blank. */
export function footerParagraphs(doc: WeddingDocument | null | undefined): FooterRun[][] {
  const section = doc?.sections.find((item) => item.heading === FOOTER_HEADING)
  if (!section) return []
  const expected = section.paragraphs
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  if (!expected.length) return []
  const html = [...section.html.matchAll(/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g)].map(
    (match) => match[1] || '',
  )
  const paragraphs: FooterRun[][] = []
  let cursor = 0
  for (const plain of expected) {
    let matched: FooterRun[] | null = null
    while (cursor < html.length) {
      const runs = footerRuns(html[cursor] || '')
      cursor += 1
      if (footerPlain(runs) === plain) {
        matched = runs
        break
      }
    }
    paragraphs.push(matched ?? [{ text: plain }])
  }
  return paragraphs.filter((paragraph) => footerPlain(paragraph))
}

export function visibleSections(doc: WeddingDocument) {
  return doc.sections.filter((section) => {
    if (section.heading === FOOTER_HEADING) return false
    if (section.role === 'date' || section.role === 'place' || section.role === 'event')
      return false
    if (section.empty && section.role !== 'confirmation') return false
    return true
  })
}

export function confirmationUsesForm(section: Section) {
  return section.empty
}

export function orphanContacts(doc: WeddingDocument) {
  return !doc.sections.some((section) => section.role === 'contact') && doc.contacts.length > 0
}

export function orphanConfirmation(doc: WeddingDocument) {
  return !doc.sections.some((section) => section.role === 'confirmation')
}

export function mapUrl(placeText: string) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(placeText)}`
}

export interface ActionLink {
  kind: 'phone' | 'whatsapp' | 'mail'
  label: string
  href: string
}

/** Contacto buttons name the action. The person's name stays in the heading. */
export function actionLinks(contacts: Contact[]): ActionLink[] {
  const links: ActionLink[] = []
  for (const contact of contacts) {
    for (const phone of contact.phones) {
      const tel = safeUrl(`tel:${phone}`)
      const wa = whatsAppNumber(phone)
      if (tel) links.push({ kind: 'phone', label: 'Llamar', href: tel })
      if (wa) links.push({ kind: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/${wa}` })
    }
    for (const email of contact.emails) {
      const href = safeUrl(`mailto:${email}`)
      if (href) links.push({ kind: 'mail', label: 'Correo', href })
    }
  }
  return links
}

export function thanksActions(doc: WeddingDocument, rsvp: Rsvp): ThanksAction[] {
  const summary = [
    `Nombre: ${rsvp.nombre}`,
    `Asistencia: ${rsvp.asistencia === 'si' ? 'Sí' : 'No'}`,
    `Personas: ${rsvp.personas}`,
    rsvp.mensaje ? `Mensaje: ${rsvp.mensaje}` : '',
  ]
    .filter(Boolean)
    .join('\n')
  const subject = `Confirmación de asistencia${doc.title ? ` · ${doc.title}` : ''}`
  const actions: ThanksAction[] = []
  for (const contact of doc.contacts) {
    for (const email of contact.emails) {
      const href = safeUrl(
        `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(summary)}`,
      )
      if (href) {
        actions.push({
          kind: 'mail',
          label: contactPhrase('Enviar por correo', contact.label),
          href,
        })
      }
    }
    for (const phone of contact.phones) {
      actions.push({
        kind: 'whatsapp',
        label: contactPhrase('Enviar por WhatsApp', contact.label),
        href: `https://wa.me/${whatsAppNumber(phone)}?text=${encodeURIComponent(summary)}`,
      })
    }
  }
  return actions
}
