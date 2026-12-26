import { DEFAULT_PAGE_ID, NOTION_VERSION } from "./config.mjs";
import { coverFromNotion, documentFromNotion, pageTitleFromNotion } from "./document.mjs";

function notionId(value) {
  const hex = String(value || "").replace(/-/g, "").match(/[0-9a-fA-F]{32}/);
  if (!hex) throw new Error("La página de Notion no tiene un identificador válido.");
  const id = hex[0].toLowerCase();
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
}

async function notionGet(token, path, fetchImpl) {
  const response = await fetchImpl(`https://api.notion.com/v1${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION,
    },
  });
  if (!response.ok) {
    throw new Error(`Notion respondió ${response.status} al leer la invitación.`);
  }
  return response.json();
}

async function fetchBlocks(token, blockId, fetchImpl) {
  const blocks = [];
  let cursor = "";
  do {
    const query = new URLSearchParams({ page_size: "100" });
    if (cursor) query.set("start_cursor", cursor);
    const data = await notionGet(token, `/blocks/${blockId}/children?${query}`, fetchImpl);
    for (const block of data.results || []) {
      if (block.has_children && block.type !== "child_page") {
        block.children = await fetchBlocks(token, block.id, fetchImpl);
      }
      blocks.push(block);
    }
    cursor = data.has_more ? data.next_cursor : "";
  } while (cursor);
  return blocks;
}

export async function loadWeddingFromNotion({ token, pageId = DEFAULT_PAGE_ID, fetchImpl = fetch } = {}) {
  if (!token) throw new Error("Falta NOTION_TOKEN para leer la página de la boda.");
  const id = notionId(pageId);
  const page = await notionGet(token, `/pages/${id}`, fetchImpl);
  const blocks = await fetchBlocks(token, id, fetchImpl);
  return documentFromNotion({
    title: pageTitleFromNotion(page),
    coverUrl: coverFromNotion(page),
    blocks,
  });
}
