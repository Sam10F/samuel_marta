import assert from 'node:assert/strict'
import { describe, it } from 'vitest'
import { documentFromNotion } from '../shared/document'
import { visibleSections } from '../shared/presentation'
import { isEventHeading } from '../shared/text'
import type { NotionBlock } from '../shared/types'
import { locationInstagram, placeTitle } from '../shared/venues'

const PROFILE = 'https://www.instagram.com/dehesalacenia/?hl=es'

function heading(text: string) {
  return { type: 'heading_2', heading_2: { rich_text: [{ plain_text: text }] } }
}

function paragraph(text: string, href?: string) {
  return { type: 'paragraph', paragraph: { rich_text: [{ plain_text: text, href }] } }
}

describe('Instagram on Información del evento', () => {
  it('reads a profile URL with a locale query and keeps the place name', () => {
    const doc = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        heading('Información del evento'),
        paragraph(
          '📅 3 de julio de 2027 · 📍 Dehesa la Cenia, León',
          'https://maps.app.goo.gl/fTGrmnjJinPwmvsF7',
        ),
        paragraph(`Instagram: ${PROFILE}`, PROFILE),
      ] as NotionBlock[],
    })
    const event = doc.sections.find((section) => isEventHeading(section.heading))
    assert.equal(placeTitle(doc.placeText), 'Dehesa la Cenia, León')
    assert.equal(/instagram/i.test(doc.placeText), false)
    assert.equal(event?.role, 'event')
    assert.equal(locationInstagram(event?.plain || '', event?.links || []), PROFILE)
    assert.equal(
      visibleSections(doc).some((section) => section.heading === 'Información del evento'),
      false,
    )
  })

  it('leaves an event note in place when the page has more than the profile', () => {
    const doc = documentFromNotion({
      title: 'Samuel y Marta',
      blocks: [
        heading('Información del evento'),
        paragraph('📅 3 de julio de 2027 · 📍 Dehesa la Cenia, León'),
        paragraph('La ceremonia es al aire libre'),
        paragraph(`Instagram: ${PROFILE}`, PROFILE),
      ] as NotionBlock[],
    })
    const event = doc.sections.find((section) => isEventHeading(section.heading))
    assert.equal(event?.role, 'general')
    assert.equal(locationInstagram(event?.plain || '', event?.links || []), PROFILE)
    assert.equal(placeTitle(doc.placeText), 'Dehesa la Cenia, León')
    assert.match(event?.plain || '', /aire libre/)
  })
})
