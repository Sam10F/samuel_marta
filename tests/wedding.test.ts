import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { documentFromNotion } from '../shared/document'
import { loadWeddingFromNotion } from '../shared/notion'
import {
  actionLinks,
  confirmationUsesForm,
  thanksActions,
  visibleSections,
} from '../shared/presentation'
import type { NotionBlock } from '../shared/types'
import { appendRsvp, parseRsvp } from '../server/utils/rsvp'

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/ana-luis.json', import.meta.url), 'utf8'),
) as {
  title: string
  blocks: NotionBlock[]
}

const simple = {
  title: 'Ana y Luis',
  blocks: [
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Fecha' }] } },
    { type: 'paragraph', paragraph: { rich_text: [{ plain_text: '12 de junio de 2027' }] } },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Lugar' }] } },
    { type: 'paragraph', paragraph: { rich_text: [{ plain_text: 'Finca El Roble, Burgos' }] } },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Contacto' }] } },
    {
      type: 'paragraph',
      paragraph: { rich_text: [{ plain_text: 'Ana: +34 600 111 222, ana@example.com' }] },
    },
    {
      type: 'paragraph',
      paragraph: { rich_text: [{ plain_text: 'Luis: +34 600 333 444, luis@example.com' }] },
    },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Nuestra historia' }] } },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Fotos' }] } },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Nota' }] } },
    { type: 'paragraph', paragraph: { rich_text: [{ plain_text: '<script>alert(1)</script>' }] } },
    { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Confirmar asistencia' }] } },
  ] as NotionBlock[],
}

describe('the Notion page becomes the invitation', () => {
  it('keeps the date and place, hides empty sections, and escapes text', () => {
    const doc = documentFromNotion(simple)
    const visible = visibleSections(doc).map((section) => section.heading)
    assert.equal(doc.dateText, '12 de junio de 2027')
    assert.equal(doc.placeText, 'Finca El Roble, Burgos')
    assert.equal(visible.includes('Nuestra historia'), false)
    assert.equal(visible.includes('Fotos'), false)
    assert.equal(visible.includes('Fecha'), false)
    assert.equal(visible.includes('Confirmar asistencia'), true)
    const note = doc.sections.find((section) => section.heading === 'Nota')
    assert.match(note?.html || '', /&lt;script&gt;alert/)
    assert.equal((note?.html || '').includes('<script>alert'), false)
    assert.equal(JSON.stringify(doc).includes('Samuel Diez'), false)
  })

  it('groups each phone and email under the name written above them', () => {
    const doc = documentFromNotion(fixture)
    const contact = doc.sections.find((section) => section.role === 'contact')
    assert.ok(contact)
    assert.deepEqual(
      contact.contacts.map((item) => item.label),
      ['Ana Example', 'Luis Example'],
    )
    assert.deepEqual(
      actionLinks(contact.contacts).map((link) => link.label),
      [
        'Llamar a Ana Example',
        'WhatsApp a Ana Example',
        'Correo a Ana Example',
        'Llamar a Luis Example',
        'WhatsApp a Luis Example',
        'Correo a Luis Example',
      ],
    )
    assert.match(contact.html, /<wbr>/)
    assert.equal(doc.dateText, '12 de junio de 2027')
    const visible = visibleSections(doc).map((section) => section.heading)
    assert.equal(visible.includes('Historia'), false)
    assert.equal(visible.includes('Horario del día'), false)
    assert.equal(visible.includes('Fotos'), false)
    const confirmation = doc.sections.find((section) => section.role === 'confirmation')
    assert.equal(confirmationUsesForm(confirmation!), true)
  })

  it('uses the couple confirmation link instead of the generated form', () => {
    const doc = documentFromNotion({
      title: 'Ana y Luis',
      blocks: [
        { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Confirmar asistencia' }] } },
        {
          type: 'paragraph',
          paragraph: {
            rich_text: [
              { plain_text: 'Usad este formulario', href: 'https://forms.example.com/ana' },
            ],
          },
        },
      ],
    })
    const confirmation = doc.sections.find((section) => section.role === 'confirmation')
    assert.equal(confirmation?.links[0], 'https://forms.example.com/ana')
    assert.equal(confirmationUsesForm(confirmation!), false)
  })

  it('shows a Notion edit without a code change', () => {
    const first = documentFromNotion(simple)
    const edited = structuredClone(simple)
    const date = edited.blocks[1]?.paragraph as { rich_text: { plain_text: string }[] }
    const place = edited.blocks[3]?.paragraph as { rich_text: { plain_text: string }[] }
    date.rich_text[0].plain_text = '1 de agosto de 2028'
    place.rich_text[0].plain_text = 'Otro lugar'
    const second = documentFromNotion(edited)
    assert.equal(second.dateText, '1 de agosto de 2028')
    assert.equal(second.placeText, 'Otro lugar')
    assert.notEqual(first.dateText, second.dateText)
  })
})

describe('attendance', () => {
  it('reads Notion through the loader and stores a confirmation', async () => {
    let calls = 0
    const fetchImpl = async (url: string) => {
      calls += 1
      const target = String(url)
      if (target.includes('/pages/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            properties: { Nombre: { type: 'title', title: [{ plain_text: 'Ana y Luis' }] } },
            cover: null,
          }),
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: fixture.blocks.map((block, index) => ({
            id: `b${index}`,
            has_children: false,
            ...block,
          })),
          has_more: false,
        }),
      }
    }
    const doc = await loadWeddingFromNotion({
      token: 'test-token',
      pageId: '4429cbf42ddf81509410ff78a793684e',
      fetchImpl,
    })
    assert.equal(doc.title, 'Ana y Luis')
    assert.ok(calls >= 2)
    const parsed = parseRsvp({
      nombre: 'Prima Ana',
      asistencia: 'si',
      personas: '2',
      mensaje: 'Allí estaremos',
    })
    assert.equal(parsed.ok && !parsed.honeypot && parsed.rsvp.nombre, 'Prima Ana')
    if (!parsed.ok || parsed.honeypot) return
    const dir = await mkdtemp(path.join(tmpdir(), 'rsvp-'))
    const store = path.join(dir, 'confirmaciones.jsonl')
    await appendRsvp(store, { at: '2026-12-26T00:00:00.000Z', ...parsed.rsvp })
    assert.match(await readFile(store, 'utf8'), /Prima Ana/)
    const actions = thanksActions(doc, parsed.rsvp).map((action) => action.label)
    assert.equal(
      actions.some((label) => /correo/i.test(label)),
      true,
    )
    assert.equal(
      actions.some((label) => /WhatsApp/i.test(label)),
      true,
    )
    assert.equal(parseRsvp({ nombre: '', asistencia: 'si', personas: 1 }).ok, false)
    assert.equal(parseRsvp({ empresa: 'spam', nombre: 'Bot' }).ok && true, true)
  })
})

describe('phone layout', () => {
  it('clips horizontal overflow in the wedding stylesheet', () => {
    const css = readFileSync(new URL('../app/assets/css/wedding.scss', import.meta.url), 'utf8')
    expect(css).toMatch(/overflow-x:\s*clip/)
    const form = readFileSync(new URL('../app/components/RsvpForm.vue', import.meta.url), 'utf8')
    expect(form).toMatch(/grid-cols-1/)
    expect(form).toMatch(/min-\[520px\]:grid-cols-2/)
  })
})
