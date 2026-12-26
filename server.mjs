import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CACHE_MS, DEFAULT_PAGE_ID } from "./src/config.mjs";
import { documentFromNotion } from "./src/document.mjs";
import { loadWeddingFromNotion } from "./src/notion.mjs";
import { renderMessage, renderThanks, renderWedding } from "./src/render.mjs";

const BODY_LIMIT = 20_000;

export function loadLocalEnv(file = ".env") {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

export async function loadWedding() {
  if (process.env.CONTENT_FIXTURE) {
    const raw = JSON.parse(fs.readFileSync(process.env.CONTENT_FIXTURE, "utf8"));
    return documentFromNotion(raw);
  }
  return loadWeddingFromNotion({
    token: process.env.NOTION_TOKEN || "",
    pageId: process.env.NOTION_PAGE_ID || DEFAULT_PAGE_ID,
  });
}

export function createHandler({ load, storePath }) {
  let cache = null;
  return async function handler(req, res) {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    try {
      if (req.method === "GET" && url.pathname === "/") {
        send(res, 200, renderWedding(await cachedLoad()));
        return;
      }
      if (req.method === "POST" && url.pathname === "/confirmar") {
        const fields = new URLSearchParams(await readBody(req));
        if ((fields.get("empresa") || "").trim()) {
          send(res, 200, renderMessage("Gracias", "Hemos recibido el formulario."));
          return;
        }
        const nombre = (fields.get("nombre") || "").trim().slice(0, 120);
        const asistencia = fields.get("asistencia") === "no" ? "no" : fields.get("asistencia") === "si" ? "si" : "";
        const personas = Number(fields.get("personas") || "1");
        const mensaje = (fields.get("mensaje") || "").trim().slice(0, 1000);
        if (!nombre || !asistencia || !Number.isInteger(personas) || personas < 0 || personas > 30) {
          send(res, 400, renderMessage("Falta algún dato", "Revisa el nombre, la asistencia y el número de personas."));
          return;
        }
        const doc = await cachedLoad();
        const rsvp = { at: new Date().toISOString(), nombre, asistencia, personas, mensaje };
        fs.mkdirSync(path.dirname(storePath), { recursive: true });
        fs.appendFileSync(storePath, `${JSON.stringify(rsvp)}\n`);
        send(res, 200, renderThanks(doc, rsvp));
        return;
      }
      send(res, 404, renderMessage("No está aquí", "Esa página no existe."));
    } catch (error) {
      console.error(error instanceof Error ? error.message : "No se pudo preparar la invitación.");
      send(res, 503, renderMessage("Ahora no podemos mostrar la invitación", "Prueba de nuevo en unos minutos."));
    }
  };

  async function cachedLoad() {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.doc;
    const doc = await load();
    cache = { at: Date.now(), doc };
    return doc;
  }
}

function send(res, status, html) {
  res.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'self'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  });
  res.end(html);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(new Error("El formulario es demasiado largo."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  loadLocalEnv();
  const port = Number(process.env.PORT || 4173);
  const server = http.createServer(createHandler({
    load: loadWedding,
    storePath: path.resolve("data/confirmaciones.jsonl"),
  }));
  server.listen(port, "0.0.0.0", () => {
    console.log(`Invitación en http://127.0.0.1:${port}`);
  });
}
