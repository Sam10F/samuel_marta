export function displayNames(doc: { givenNames?: string[]; title: string }) {
  if (doc.givenNames?.length) return doc.givenNames
  return doc.title
    .split(/\s+y\s+/i)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function monogramParts(names: string[]) {
  return names
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => name.charAt(0).toLocaleUpperCase('es-ES'))
}

export function scriptNames(names: string[]) {
  const clean = names.map((name) => name.trim()).filter(Boolean)
  if (clean.length <= 1) return clean[0] || ''
  if (clean.length === 2) return `${clean[0]} & ${clean[1]}`
  return `${clean.slice(0, -1).join(', ')} & ${clean[clean.length - 1]}`
}

export function homeLine(dateText: string, placeText: string) {
  const date = dateText.replace(/\s*\n\s*/g, ' ').trim()
  const place = placeText.replace(/\s*\n\s*/g, ' ').trim()
  return { date, place }
}
