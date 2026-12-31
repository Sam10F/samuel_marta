import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { DEFAULT_PAGE_ID } from '../shared/config'
import { documentFromNotion } from '../shared/document'
import { loadWeddingFromNotion } from '../shared/notion'
import {
  actionLinks,
  confirmationUsesForm,
  footerParagraphs,
  musicCopy,
  thanksActions,
  visibleSections,
} from '../shared/presentation'
import type { NotionBlock, NotionCell, NotionRow } from '../shared/types'
import { appendRsvp, parseRsvp } from '../server/utils/rsvp'

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/ana-luis.json', import.meta.url), 'utf8'),
) as {
  title: string
  blocks: NotionBlock[]
}

const photosFixture = JSON.parse(
  readFileSync(new URL('./fixtures/ana-luis-photos.json', import.meta.url), 'utf8'),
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
      ['Llamar', 'WhatsApp', 'Correo', 'Llamar', 'WhatsApp', 'Correo'],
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

  it('reads the Música title and description from the page paragraphs', () => {
    assert.deepEqual(musicCopy(documentFromNotion(fixture)), {
      title: 'La playlist',
      description: 'Proponed una canción y votad las que os gusten.',
    })
    assert.deepEqual(musicCopy(documentFromNotion(photosFixture)), {
      title: 'La playlist',
      description: 'Proponed una canción y votad las que os gusten.',
    })

    const heading = (text: string) => ({
      type: 'heading_2',
      heading_2: { rich_text: [{ plain_text: text }] },
    })
    const paragraph = (text: string) => ({
      type: 'paragraph',
      paragraph: { rich_text: [{ plain_text: text }] },
    })
    const from = (blocks: NotionBlock[]) =>
      musicCopy(documentFromNotion({ title: 'Ana y Luis', blocks }))

    assert.deepEqual(from([]), { title: '', description: '' })
    assert.deepEqual(from([heading('Música')]), { title: '', description: '' })
    assert.deepEqual(from([heading('Música'), paragraph('Solo el título')]), {
      title: 'Solo el título',
      description: '',
    })
    assert.deepEqual(from([heading('Música'), paragraph(''), paragraph('Solo la descripción')]), {
      title: '',
      description: 'Solo la descripción',
    })
    assert.deepEqual(
      from([
        heading('Música'),
        {
          type: 'bulleted_list_item',
          bulleted_list_item: { rich_text: [{ plain_text: 'No soy el título' }] },
        },
        paragraph('La playlist'),
        paragraph('Primera frase.'),
        paragraph('Segunda frase.'),
        {
          type: 'child_database',
          child_database: { title: 'Canciones' },
          database: { rows: [] },
        },
      ]),
      { title: 'La playlist', description: 'Primera frase. Segunda frase.' },
    )
    assert.equal(JSON.stringify(from([heading('Música')])).includes('Hagamos juntos'), false)
  })

  it('reads the Footer paragraphs and hides a missing or blank one', () => {
    const heading = (text: string) => ({
      type: 'heading_2',
      heading_2: { rich_text: [{ plain_text: text }] },
    })
    const paragraph = (text: string, href?: string) => ({
      type: 'paragraph',
      paragraph: { rich_text: [{ plain_text: text, ...(href ? { href } : {}) }] },
    })
    const from = (blocks: NotionBlock[]) =>
      footerParagraphs(documentFromNotion({ title: 'Ana y Luis', blocks }))

    assert.deepEqual(from([]), [])
    assert.deepEqual(from([heading('Footer')]), [])
    assert.deepEqual(from([heading('Footer'), paragraph('   ')]), [])
    assert.deepEqual(from([heading('footer'), paragraph('Esto no es el pie.')]), [])
    assert.deepEqual(from([heading('Pie'), paragraph('Esto tampoco.')]), [])
    assert.deepEqual(
      from([
        heading('Footer'),
        {
          type: 'bulleted_list_item',
          bulleted_list_item: { rich_text: [{ plain_text: 'Solo una lista' }] },
        },
      ]),
      [],
    )
    assert.deepEqual(from([heading('Footer'), paragraph('Nos vemos en la celebración.')]), [
      [{ text: 'Nos vemos en la celebración.' }],
    ])
    assert.deepEqual(
      from([
        heading('Footer'),
        paragraph('Primera línea del pie.'),
        paragraph(''),
        paragraph('Segunda línea del pie.'),
      ]),
      [[{ text: 'Primera línea del pie.' }], [{ text: 'Segunda línea del pie.' }]],
    )
    const linked = from([
      heading('Footer'),
      paragraph('Escribid a la organización', 'https://example.com/notas'),
    ])
    assert.equal(linked[0]?.[0]?.href, 'https://example.com/notas')
    assert.equal(linked[0]?.[0]?.text, 'Escribid a la organización')
    const escapedDoc = documentFromNotion({
      title: 'Ana y Luis',
      blocks: [heading('Footer'), paragraph('<script>alert(1)</script>')],
    })
    assert.equal(footerParagraphs(escapedDoc)[0]?.[0]?.text, '<script>alert(1)</script>')
    assert.equal(
      (escapedDoc.sections.find((section) => section.heading === 'Footer')?.html || '').includes(
        '<script>alert',
      ),
      false,
    )

    const doc = documentFromNotion({
      title: 'Ana y Luis',
      blocks: [heading('Footer'), paragraph('Nos vemos en la celebración.')],
    })
    assert.equal(
      visibleSections(doc).some((section) => section.heading === 'Footer'),
      false,
    )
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
      actions.some((label) => /correo a Ana Example/i.test(label)),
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

function cell(
  name: string,
  type: string,
  text: string,
  files?: { name: string; url: string }[],
): NotionCell {
  return { name, type, text, files }
}

function filledPage(given = 'Ana', surname = 'Norte', photo = 'Foto 1', story = '') {
  const rows: NotionRow[] = [
    {
      cells: [
        cell('Prometido', 'title', 'Prometido 2'),
        cell('Nombre', 'rich_text', 'Luis'),
        cell('Apellido n1', 'rich_text', 'Example'),
        cell('Apellido n2', 'rich_text', 'Mayor'),
        cell('eMail', 'email', 'luis@example.com'),
        cell('Teléfono', 'phone_number', '+34 600 333 444'),
      ],
    },
    {
      cells: [
        cell('Prometido', 'title', 'Prometido 1'),
        cell('Nombre', 'rich_text', given),
        cell('Apellido n1', 'rich_text', 'Example'),
        cell('Apellido n2', 'rich_text', surname),
        cell('eMail', 'email', 'correo@example.com'),
        cell('Teléfono', 'phone_number', '+34 600 111 222'),
        cell('Nota', 'rich_text', '<script>alert(1)</script>'),
      ],
    },
  ]
  return {
    title: 'Ana y Luis',
    blocks: [
      { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Información del evento' }] } },
      {
        type: 'paragraph',
        paragraph: {
          rich_text: [{ plain_text: '📅 12 de junio de 2027 · 📍 Finca El Roble, Burgos' }],
        },
      },
      {
        type: 'child_database',
        child_database: { title: 'Prometidos' },
        database: { rows },
      },
      { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Historia' }] } },
      { type: 'paragraph', paragraph: { rich_text: [{ plain_text: story }] } },
      {
        type: 'child_database',
        child_database: { title: 'Fotos' },
        database: {
          rows: [
            {
              cells: [
                cell('Name', 'title', ''),
                cell('files', 'files', '', [
                  { name: 'una.jpg', url: 'https://example.com/una.jpg' },
                  { name: 'dos.jpg', url: 'https://example.com/dos.jpg' },
                ]),
              ],
            },
            {
              cells: [
                cell('Name', 'title', 'Foto 2'),
                cell('files', 'files', '', [
                  { name: 'dos.jpg', url: 'https://example.com/dos.jpg?sig=2' },
                ]),
              ],
            },
            {
              cells: [
                cell('Name', 'title', photo),
                cell('files', 'files', '', [
                  { name: 'una.jpg', url: 'https://example.com/una.jpg?sig=1' },
                ]),
              ],
            },
          ],
        },
      },
      { type: 'heading_2', heading_2: { rich_text: [{ plain_text: 'Música' }] } },
      {
        type: 'paragraph',
        paragraph: { rich_text: [{ plain_text: 'Entra con la primera canción' }] },
      },
      {
        type: 'child_database',
        child_database: { title: 'Menú' },
        database: {
          rows: [
            {
              cells: [cell('Plato', 'title', 'Arroz'), cell('Notas', 'rich_text', 'Sin gluten')],
            },
          ],
        },
      },
    ] as NotionBlock[],
  }
}

describe('the filled wedding page', () => {
  it('reads the filled copy and keeps the couple, the event, and the databases together', () => {
    assert.equal(DEFAULT_PAGE_ID, '4439cbf42ddf81c2a2e4cf5cb87e270b')
    const doc = documentFromNotion(filledPage())
    const visible = visibleSections(doc).map((section) => section.heading)
    assert.equal(doc.title, 'Ana y Luis')
    assert.equal(doc.dateText, '12 de junio de 2027')
    assert.equal(doc.placeText, 'Finca El Roble, Burgos')
    assert.equal(visible.includes('Información del evento'), false)
    assert.equal(visible.includes('Historia'), false)
    assert.deepEqual(
      doc.contacts.map((contact) => contact.label),
      ['Ana Example Norte', 'Luis Example Mayor'],
    )
    assert.equal(doc.contacts[0]?.phones[0], '+34600111222')
    const people = doc.sections.find((section) => section.heading === 'Prometidos')
    assert.equal(people?.role, 'contact')
    assert.match(people?.html || '', /Prometido 1/)
    assert.match(people?.html || '', /&lt;script&gt;alert/)
    const photos = doc.sections.find((section) => section.heading === 'Fotos')
    assert.deepEqual(
      photos?.images.map((image) => image.alt),
      ['Foto 1', 'Foto 2'],
    )
    assert.equal(photos?.images.length, 2)
    assert.equal(visible.includes('Música'), true)
    assert.match(
      doc.sections.find((section) => section.heading === 'Música')?.html || '',
      /primera canción/,
    )
    assert.match(doc.sections.find((section) => section.heading === 'Menú')?.html || '', /Arroz/)
    assert.match(
      doc.sections.find((section) => section.heading === 'Menú')?.html || '',
      /Sin gluten/,
    )
    const links = actionLinks(doc.contacts).map((link) => link.label)
    assert.equal(links.includes('Llamar'), true)
    assert.equal(links.includes('Correo'), true)
    assert.equal(
      links.some((label) => label.includes('Ana')),
      false,
    )
  })

  it('updates every place a Prometidos value is shown', () => {
    const first = documentFromNotion(filledPage())
    const renamed = documentFromNotion(filledPage('Nuria'))
    assert.equal(renamed.title, 'Nuria y Luis')
    assert.equal(
      renamed.contacts.map((contact) => contact.label).join('|'),
      'Nuria Example Norte|Luis Example Mayor',
    )
    assert.equal(JSON.stringify(renamed).includes('Ana'), false)
    assert.notEqual(first.title, renamed.title)

    const renamedSurname = documentFromNotion(filledPage('Ana', 'Sur'))
    assert.equal(renamedSurname.title, 'Ana y Luis')
    assert.equal(renamedSurname.contacts[0]?.label, 'Ana Example Sur')
    assert.equal(JSON.stringify(renamedSurname).includes('Norte'), false)

    const renamedPhoto = documentFromNotion(filledPage('Ana', 'Norte', 'Retrato'))
    const alts =
      renamedPhoto.sections
        .find((section) => section.heading === 'Fotos')
        ?.images.map((image) => image.alt) || []
    assert.equal(alts.includes('Retrato'), true)
    assert.equal(alts.includes('Foto 1'), false)

    const withStory = documentFromNotion(filledPage('Ana', 'Norte', 'Foto 1', 'Una historia breve'))
    const story = withStory.sections.find((section) => section.heading === 'Historia')
    assert.equal(
      visibleSections(withStory).some((section) => section.heading === 'Historia'),
      true,
    )
    assert.match(story?.html || '', /Una historia breve/)

    const moved = structuredClone(filledPage())
    const event = moved.blocks[1]?.paragraph as { rich_text: { plain_text: string }[] }
    event.rich_text[0].plain_text = '📅 1 de agosto de 2028 · 📍 Otro lugar'
    const second = documentFromNotion(moved)
    assert.equal(second.dateText, '1 de agosto de 2028')
    assert.equal(second.placeText, 'Otro lugar')
    assert.equal(second.dateText.includes('junio'), false)
  })

  it('reads database rows from Notion', async () => {
    const fetchImpl = async (url: string, init?: { method?: string }) => {
      const target = String(url)
      if (target.includes('/pages/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            properties: { Nombre: { type: 'title', title: [{ plain_text: 'Boda' }] } },
            cover: null,
          }),
        }
      }
      if (target.includes('/databases/') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                properties: {
                  Prometido: { type: 'title', title: [{ plain_text: 'Prometido 1' }] },
                  Nombre: { type: 'rich_text', rich_text: [{ plain_text: 'Ana' }] },
                  'Apellido n1': { type: 'rich_text', rich_text: [{ plain_text: 'Example' }] },
                  eMail: { type: 'email', email: 'correo@example.com' },
                  Teléfono: { type: 'phone_number', phone_number: '+34 600 111 222' },
                },
              },
            ],
            has_more: false,
          }),
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              id: 'db-people',
              type: 'child_database',
              has_children: false,
              child_database: { title: 'Prometidos' },
            },
          ],
          has_more: false,
        }),
      }
    }
    const doc = await loadWeddingFromNotion({
      token: 'test-token',
      pageId: DEFAULT_PAGE_ID,
      fetchImpl,
    })
    assert.equal(doc.title, 'Ana')
    assert.equal(doc.contacts[0]?.label, 'Ana Example')
    assert.equal(doc.contacts[0]?.emails[0], 'correo@example.com')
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
