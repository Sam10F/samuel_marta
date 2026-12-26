import { escapeHtml, safeUrl, whatsAppNumber } from "./text.mjs";

const CSS = `
  :root {
    color-scheme: light;
    --sand: #f6efe4;
    --paper: #fffaf3;
    --ink: #2c241c;
    --muted: #6d5b4b;
    --line: rgba(90, 52, 32, 0.14);
    --clay: #c4533a;
    --clay-dark: #9a3b27;
    --leaf: #3f6b4e;
    --gold: #e7b15a;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; overflow-x: clip; max-width: 100%; }
  body {
    margin: 0;
    max-width: 100%;
    overflow-x: clip;
    background:
      radial-gradient(circle at 12% -8%, rgba(231, 177, 90, 0.45), transparent 32rem),
      radial-gradient(circle at 110% 8%, rgba(196, 83, 58, 0.16), transparent 24rem),
      var(--sand);
    color: var(--ink);
    font-family: "Avenir Next", "Segoe UI", sans-serif;
    font-size: 1.125rem;
    line-height: 1.6;
  }
  img, video, svg, iframe { max-width: 100%; height: auto; }
  a { color: var(--clay-dark); }
  .wrap, main, header, nav, section, .panel, form, .actions, .choice {
    min-width: 0;
    max-width: 100%;
  }
  .wrap { width: min(40rem, calc(100% - 2rem)); margin: 0 auto; }
  .skip {
    position: absolute;
    left: 1rem;
    top: -4rem;
    background: var(--ink);
    color: white;
    padding: 0.75rem 1rem;
  }
  .skip:focus { top: 1rem; }
  .hero { padding: 2.5rem 0 1.25rem; text-align: center; }
  .sun {
    width: 4.25rem;
    height: 4.25rem;
    margin: 0 auto 1.25rem;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 35%, #fff1c4, var(--gold) 42%, var(--clay) 78%);
    box-shadow: 0 0 0 0.7rem rgba(231, 177, 90, 0.2);
  }
  h1, h2, h3, p, li, a, figcaption, button {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  h1, h2, h3 {
    font-family: Palatino, "Iowan Old Style", "Palatino Linotype", Georgia, serif;
    font-weight: 600;
    line-height: 1.15;
  }
  h1 { margin: 0; max-width: 100%; font-size: clamp(2rem, 11vw, 4.2rem); }
  .when, .where { margin: 0.85rem 0 0; font-size: 1.25rem; }
  .where { color: var(--muted); }
  .cover {
    width: min(40rem, calc(100% - 2rem));
    margin: 0 auto 0.5rem;
    border-radius: 1.5rem;
    display: block;
    object-fit: cover;
    max-height: 28rem;
  }
  nav { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; padding: 0.5rem 0 1rem; }
  nav a, .button, button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    min-width: 0;
    min-height: 48px;
    padding: 0.7rem 1rem;
    border-radius: 999px;
    text-decoration: none;
    font: inherit;
    font-weight: 650;
    line-height: 1.2;
    white-space: normal;
    overflow-wrap: anywhere;
    text-align: center;
  }
  nav a { background: rgba(255, 250, 243, 0.8); border: 1px solid var(--line); color: var(--ink); }
  main { display: grid; gap: 1rem; padding-bottom: calc(2.5rem + env(safe-area-inset-bottom)); }
  section, .panel {
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 1.4rem;
    padding: 1.35rem 1.2rem 1.5rem;
    overflow-wrap: anywhere;
  }
  h2 { margin: 0 0 0.8rem; font-size: clamp(1.6rem, 6vw, 2.15rem); }
  p { margin: 0.7rem 0; }
  ul, ol { margin: 0.7rem 0; padding-left: 1.2rem; }
  li + li { margin-top: 0.35rem; }
  figure { margin: 1rem 0; }
  img { border-radius: 1rem; display: block; }
  figcaption { color: var(--muted); font-size: 0.95rem; margin-top: 0.4rem; }
  .callout, blockquote {
    margin: 1rem 0;
    padding: 0.9rem 1rem;
    background: #fff4e4;
    border-left: 4px solid var(--gold);
    border-radius: 0.8rem;
  }
  .actions { display: grid; gap: 0.7rem; margin-top: 1rem; width: 100%; }
  .actions .button, form button.primary { width: 100%; }
  .button.primary, button.primary { background: var(--clay); color: white; border: 0; }
  .button.secondary, button.secondary { background: transparent; color: var(--leaf); border: 2px solid var(--leaf); }
  form { display: grid; gap: 0.85rem; }
  label { display: grid; gap: 0.35rem; font-weight: 650; }
  input, textarea, select {
    width: 100%;
    min-height: 48px;
    border: 1px solid var(--line);
    border-radius: 0.9rem;
    padding: 0.75rem 0.9rem;
    font: inherit;
    color: inherit;
    background: white;
  }
  textarea { min-height: 7rem; resize: vertical; }
  .choice { display: grid; grid-template-columns: 1fr; gap: 0.7rem; }
  @media (min-width: 520px) {
    .choice { grid-template-columns: 1fr 1fr; }
  }
  .choice label {
    min-height: 48px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 999px;
    font-weight: 650;
  }
  .choice input { position: absolute; opacity: 0; width: 1px; height: 1px; min-height: 0; margin: 0; }
  .choice input:focus-visible + span, .choice label:has(input:focus-visible) { outline: 3px solid var(--gold); }
  .choice label:has(input:checked) { background: #f8e1c4; border-color: var(--clay); }
  .hp {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .error { color: var(--clay-dark); }
  footer { text-align: center; color: var(--muted); padding: 0 0 2rem; }
`;

function shell({ title, body, description }) {
  const safeTitle = escapeHtml(title || "Boda");
  const desc = escapeHtml(description || title || "Invitación");
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f6efe4">
  <title>${safeTitle}</title>
  <meta name="description" content="${desc}">
  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="%23e7b15a"/><circle cx="32" cy="32" r="14" fill="%23c4533a"/></svg>')}">
  <style>${CSS}</style>
</head>
<body>
  <a class="skip" href="#contenido">Ir al contenido</a>
  ${body}
</body>
</html>`;
}

function contactActions(contacts) {
  const actions = [];
  for (const contact of contacts) {
    const who = contact.label ? ` a ${contact.label}` : "";
    for (const phone of contact.phones) {
      const tel = safeUrl(`tel:${phone}`);
      const wa = whatsAppNumber(phone);
      if (tel) actions.push(`<a class="button secondary" href="${escapeHtml(tel)}">Llamar${escapeHtml(who)}</a>`);
      if (wa) actions.push(`<a class="button secondary" href="https://wa.me/${escapeHtml(wa)}">WhatsApp${escapeHtml(who)}</a>`);
    }
    for (const email of contact.emails) {
      const href = safeUrl(`mailto:${email}`);
      if (href) actions.push(`<a class="button secondary" href="${escapeHtml(href)}">Correo${escapeHtml(who)}</a>`);
    }
  }
  return actions.length ? `<div class="actions">${actions.join("")}</div>` : "";
}

function visibleSections(doc) {
  return doc.sections.filter((section) => {
    if (section.role === "date" || section.role === "place") return false;
    if (section.empty && section.role !== "confirmation") return false;
    return true;
  });
}

export function renderWedding(doc) {
  const title = doc.title || "Boda";
  const description = [doc.dateText, doc.placeText].filter(Boolean).join(" · ");
  const sections = visibleSections(doc);
  const nav = sections.length > 1
    ? `<nav class="wrap" aria-label="Secciones">${sections.map((section) => `<a href="#${escapeHtml(section.id)}">${escapeHtml(section.heading || "Inicio")}</a>`).join("")}</nav>`
    : "";
  const cover = doc.coverUrl ? `<img class="cover" src="${escapeHtml(doc.coverUrl)}" alt="">` : "";
  const map = doc.placeText
    ? `<div class="actions"><a class="button secondary" href="https://maps.google.com/maps?q=${encodeURIComponent(doc.placeText)}">Cómo llegar</a></div>`
    : "";
  const cards = sections.map((section) => {
    const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : "";
    let extra = "";
    if (section.role === "contact") extra = contactActions(section.contacts.length ? section.contacts : doc.contacts);
    if (section.role === "confirmation") {
      extra = section.empty ? renderForm(doc) : contactActions(section.contacts);
      if (!section.empty && section.links[0]) {
        extra = `<div class="actions"><a class="button primary" href="${escapeHtml(section.links[0])}">Confirmar asistencia</a></div>${extra}`;
      }
    }
    return `<section id="${escapeHtml(section.id)}">${heading}${section.html}${extra}</section>`;
  }).join("");
  const orphanContacts = doc.sections.some((section) => section.role === "contact")
    ? ""
    : (doc.contacts.length ? `<section id="contacto"><h2>Contacto</h2>${contactActions(doc.contacts)}</section>` : "");
  const orphanConfirmation = doc.sections.some((section) => section.role === "confirmation")
    ? ""
    : `<section id="confirmar"><h2>Confirmar asistencia</h2>${renderForm(doc)}</section>`;

  const body = `
    ${cover}
    <header class="hero wrap">
      <div class="sun" aria-hidden="true"></div>
      <h1>${escapeHtml(title)}</h1>
      ${doc.dateText ? `<p class="when">${escapeHtml(doc.dateText).replaceAll("\n", "<br>")}</p>` : ""}
      ${doc.placeText ? `<p class="where">${escapeHtml(doc.placeText).replaceAll("\n", "<br>")}</p>` : ""}
      ${map}
    </header>
    ${nav}
    <main id="contenido" class="wrap">
      ${doc.introHtml ? `<div class="panel">${doc.introHtml}</div>` : ""}
      ${cards}
      ${orphanContacts}
      ${orphanConfirmation}
    </main>`;
  return shell({ title, description, body });
}

function renderForm(doc) {
  const emails = [...new Set(doc.contacts.flatMap((contact) => contact.emails))];
  return `<form method="post" action="/confirmar" data-emails="${escapeHtml(emails.join(","))}">
    <label>Nombre <input name="nombre" required maxlength="120" autocomplete="name"></label>
    <div class="choice">
      <label><input type="radio" name="asistencia" value="si" required><span>Sí, allí estaré</span></label>
      <label><input type="radio" name="asistencia" value="no"><span>No podré ir</span></label>
    </div>
    <label>Personas <input name="personas" type="number" min="0" max="30" value="1" inputmode="numeric"></label>
    <label>Mensaje <textarea name="mensaje" maxlength="1000"></textarea></label>
    <label class="hp">Empresa <input name="empresa" tabindex="-1" autocomplete="off"></label>
    <button class="primary" type="submit">Enviar confirmación</button>
  </form>`;
}

export function renderThanks(doc, rsvp) {
  const title = doc.title || "Boda";
  const summary = [
    `Nombre: ${rsvp.nombre}`,
    `Asistencia: ${rsvp.asistencia === "si" ? "Sí" : "No"}`,
    `Personas: ${rsvp.personas}`,
    rsvp.mensaje ? `Mensaje: ${rsvp.mensaje}` : "",
  ].filter(Boolean).join("\n");
  const mailContacts = doc.contacts.filter((contact) => contact.emails.length);
  const phoneContacts = doc.contacts.filter((contact) => contact.phones.length);
  const actions = [];
  for (const contact of mailContacts) {
    const href = safeUrl(`mailto:${contact.emails.join(",")}?subject=${encodeURIComponent(`Confirmación de asistencia${doc.title ? ` · ${doc.title}` : ""}`)}&body=${encodeURIComponent(summary)}`);
    if (href) actions.push(`<a class="button primary" href="${escapeHtml(href)}">Enviar por correo${contact.label ? ` a ${escapeHtml(contact.label)}` : ""}</a>`);
  }
  for (const contact of phoneContacts) {
    for (const phone of contact.phones) {
      const href = `https://wa.me/${whatsAppNumber(phone)}?text=${encodeURIComponent(summary)}`;
      actions.push(`<a class="button secondary" href="${escapeHtml(href)}">Enviar por WhatsApp${contact.label ? ` a ${escapeHtml(contact.label)}` : ""}</a>`);
    }
  }
  const body = `<main id="contenido" class="wrap" style="padding-top:2.5rem">
    <section>
      <h1>Gracias</h1>
      <p>Hemos anotado la confirmación de ${escapeHtml(rsvp.nombre)}. Envíala también desde aquí para que les llegue.</p>
      <div class="actions">${actions.join("")}<a class="button secondary" href="/">Volver a la invitación</a></div>
    </section>
  </main>`;
  return shell({ title: `Gracias · ${title}`, description: "Confirmación de asistencia", body });
}

export function renderMessage(title, message) {
  const body = `<main id="contenido" class="wrap" style="padding-top:3rem"><section><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p></section></main>`;
  return shell({ title, description: message, body });
}
