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

export function visibleSections(doc: WeddingDocument) {
  return doc.sections.filter((section) => {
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
