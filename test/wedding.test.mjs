import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { documentFromNotion } from "../src/document.mjs";
import { loadWeddingFromNotion } from "../src/notion.mjs";
import { renderWedding } from "../src/render.mjs";
import { createHandler } from "../server.mjs";

const fixture = {
  title: "Ana y Luis",
  blocks: [
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Fecha" }] } },
    { type: "paragraph", paragraph: { rich_text: [{ plain_text: "12 de junio de 2027" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Lugar" }] } },
    { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Finca El Roble, Burgos" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Contacto" }] } },
    { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Ana: +34 600 111 222, ana@example.com" }] } },
    { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Luis: +34 600 333 444, luis@example.com" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Nuestra historia" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Fotos" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Nota" }] } },
    { type: "paragraph", paragraph: { rich_text: [{ plain_text: "<script>alert(1)</script>" }] } },
    { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Confirmar asistencia" }] } },
  ],
};

test("renders Notion content in Spanish and hides empty sections", () => {
  const html = renderWedding(documentFromNotion(fixture));
  assert.match(html, /lang="es"/);
  assert.match(html, /Ana y Luis/);
  assert.match(html, /12 de junio de 2027/);
  assert.match(html, /Finca El Roble, Burgos/);
  assert.match(html, /href="tel:\+34600111222"/);
  assert.match(html, /mailto:ana@example.com/);
  assert.match(html, /Cómo llegar/);
  assert.match(html, /Confirmar asistencia/);
  assert.match(html, /name="nombre"/);
  assert.doesNotMatch(html, /Nuestra historia/);
  assert.doesNotMatch(html, /Fotos/);
  assert.doesNotMatch(html, /Samuel Diez/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;alert/);
  assert.match(html, /overflow-x:\s*clip/);
});

test("groups each person's phone and email under the name written above them", () => {
  const doc = documentFromNotion({
    title: "Ana y Luis",
    blocks: [
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Nombres" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Ana Example" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Luis Example" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Fecha" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "12 de junio de 2027" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "12 de junio de 2027" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Lugar" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Finca El Roble, Burgos" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Contacto para los invitados" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Ana Example" }] } },
      { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ plain_text: "Teléfono: +34 600 111 222" }] } },
      { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ plain_text: "Correo: ana.nombre.muy.largo.para.el.movil@example.com" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "Luis Example" }] } },
      { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ plain_text: "Teléfono: +34 600 333 444" }] } },
      { type: "bulleted_list_item", bulleted_list_item: { rich_text: [{ plain_text: "Correo: luis@example.com" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Historia" }] } },
      { type: "paragraph", paragraph: { rich_text: [{ plain_text: "" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Horario del día" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Fotos" }] } },
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Confirmación de asistencia" }] } },
    ],
  });
  const html = renderWedding(doc);
  assert.equal(doc.dateText, "12 de junio de 2027");
  assert.match(html, /Llamar a Ana Example/);
  assert.match(html, /Correo a Luis Example/);
  assert.match(html, /WhatsApp a Ana Example/);
  assert.doesNotMatch(html, /Llamar a Teléfono/);
  assert.doesNotMatch(html, /Historia/);
  assert.doesNotMatch(html, /Horario del día/);
  assert.match(html, /name="nombre"/);
  assert.match(html, /<wbr>/);
});

test("a couple's own confirmation link replaces the generated form", () => {
  const doc = documentFromNotion({
    title: "Ana y Luis",
    blocks: [
      { type: "heading_2", heading_2: { rich_text: [{ plain_text: "Confirmar asistencia" }] } },
      {
        type: "paragraph",
        paragraph: {
          rich_text: [{
            plain_text: "Usad este formulario",
            href: "https://forms.example.com/ana",
          }],
        },
      },
    ],
  });
  const html = renderWedding(doc);
  assert.match(html, /https:\/\/forms\.example\.com\/ana/);
  assert.doesNotMatch(html, /name="nombre"/);
});

test("a Notion edit changes the page without a code change", () => {
  const first = renderWedding(documentFromNotion(fixture));
  const edited = structuredClone(fixture);
  edited.blocks[1].paragraph.rich_text[0].plain_text = "1 de agosto de 2028";
  edited.blocks[3].paragraph.rich_text[0].plain_text = "Otro lugar";
  const second = renderWedding(documentFromNotion(edited));
  assert.match(second, /1 de agosto de 2028/);
  assert.match(second, /Otro lugar/);
  assert.doesNotMatch(second, /12 de junio de 2027/);
  assert.notEqual(first, second);
});

test("the server reads Notion through the loader and accepts a confirmation", async () => {
  const store = path.join(os.tmpdir(), `rsvp-${Date.now()}.jsonl`);
  let calls = 0;
  const fetchImpl = async (url) => {
    calls += 1;
    const target = String(url);
    if (target.includes("/pages/")) {
      return jsonResponse({
        properties: { Nombre: { type: "title", title: [{ plain_text: "Ana y Luis" }] } },
        cover: null,
      });
    }
    return jsonResponse({
      results: fixture.blocks.map((block, index) => ({ id: `b${index}`, has_children: false, ...block })),
      has_more: false,
    });
  };
  const server = http.createServer(createHandler({
    load: () => loadWeddingFromNotion({ token: "test-token", pageId: "4429cbf42ddf81509410ff78a793684e", fetchImpl }),
    storePath: store,
  }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const page = await fetch(`http://127.0.0.1:${port}/`);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.match(html, /Ana y Luis/);
    const posted = await fetch(`http://127.0.0.1:${port}/confirmar`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "nombre=Prima+Ana&asistencia=si&personas=2&mensaje=All%C3%AD+estaremos",
    });
    const thanks = await posted.text();
    assert.equal(posted.status, 200);
    assert.match(thanks, /Gracias/);
    assert.match(thanks, /Prima Ana/);
    const saved = fs.readFileSync(store, "utf8");
    assert.match(saved, /Prima Ana/);
    assert.ok(calls >= 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

function jsonResponse(body) {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  };
}
