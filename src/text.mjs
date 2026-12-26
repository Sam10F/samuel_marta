const ESCAPE = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPE[char]);
}

export function safeUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (/^mailto:/i.test(raw)) {
    const address = raw.slice(7).split("?")[0];
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? raw : null;
  }
  if (/^tel:/i.test(raw)) {
    const number = raw.slice(4).replace(/[^\d+]/g, "");
    return number ? `tel:${number}` : null;
  }
  try {
    const url = new URL(raw);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch {
    return null;
  }
  return null;
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(?:\+\d{1,3}[\s.-]*)?(?:\d{3}[\s.-]\d{3}[\s.-]\d{3,4})/g;

export function normalizePhone(value) {
  const compact = String(value).replace(/[^\d+]/g, "");
  if (compact.startsWith("+")) return compact;
  if (compact.startsWith("00")) return `+${compact.slice(2)}`;
  if (/^[67]\d{8}$/.test(compact)) return `+34${compact}`;
  return compact;
}

export function whatsAppNumber(phone) {
  return normalizePhone(phone).replace(/^\+/, "");
}

function softBreak(escaped) {
  return escaped.replace(/[^\s<&]{16,}/g, (word) => word.replace(/(.{8})/g, "$1<wbr>"));
}

function linkifyPlain(escaped) {
  const withMail = escaped.replace(EMAIL, (email) => {
    const href = safeUrl(`mailto:${email}`);
    return href ? `<a href="${escapeHtml(href)}">${softBreak(email)}</a>` : email;
  });
  const withPhone = withMail.replace(PHONE, (phone) => {
    if (phone.replace(/\D/g, "").length < 9) return phone;
    const href = safeUrl(`tel:${normalizePhone(phone)}`);
    return href ? `<a href="${escapeHtml(href)}">${phone}</a>` : phone;
  });
  return withPhone.split(/(<a\b[\s\S]*?<\/a>)/g).map((part) => (part.startsWith("<a") ? part : softBreak(part))).join("");
}

export function htmlFromRichText(richText = []) {
  return richText.map((part) => {
    const plain = part.plain_text ?? part.text?.content ?? "";
    const escaped = escapeHtml(plain);
    const href = safeUrl(part.href || part.text?.link?.url);
    let html = href
      ? `<a href="${escapeHtml(href)}">${softBreak(escaped)}</a>`
      : linkifyPlain(escaped);
    const marks = part.annotations || {};
    if (marks.code) html = `<code>${html}</code>`;
    if (marks.bold) html = `<strong>${html}</strong>`;
    if (marks.italic) html = `<em>${html}</em>`;
    if (marks.strikethrough) html = `<s>${html}</s>`;
    if (marks.underline) html = `<u>${html}</u>`;
    return html;
  }).join("");
}

export function plainFromRichText(richText = []) {
  return richText.map((part) => part.plain_text ?? part.text?.content ?? "").join("");
}

export function extractContacts(plain) {
  const contacts = [];
  for (const line of String(plain).split(/\n+/)) {
    const emails = line.match(EMAIL) || [];
    const phones = (line.match(PHONE) || []).filter((phone) => {
      const digits = phone.replace(/\D/g, "");
      return digits.length >= 9 && digits.length <= 15;
    });
    if (!emails.length && !phones.length) continue;
    let label = line;
    for (const email of emails) label = label.replace(email, " ");
    for (const phone of phones) label = label.replace(phone, " ");
    label = label.replace(/[|:·,–—-]+/g, " ").replace(/\s+/g, " ").trim();
    contacts.push({
      label,
      emails: [...new Set(emails.map((email) => email.toLowerCase()))],
      phones: [...new Set(phones.map(normalizePhone))],
    });
  }
  return contacts;
}

export function slugify(value) {
  const slug = String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "seccion";
}

export function sectionRole(heading) {
  const text = String(heading || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/confirm|asistencia|rsvp|apunt/.test(text)) return "confirmation";
  if (/contacto|telefono|correo|mail|whatsapp/.test(text)) return "contact";
  if (/fecha|cuando|dia de/.test(text)) return "date";
  if (/lugar|donde|direccion|ceremonia|finca|sitio/.test(text)) return "place";
  if (/foto|imagen|galer/.test(text)) return "photos";
  if (/historia|nosotros/.test(text)) return "story";
  if (/horario|programa|itinerario/.test(text)) return "schedule";
  return "general";
}
