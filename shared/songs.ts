export interface Song {
  id: string
  artista: string
  cancion: string
  votos: number
  created: string
}

export interface SongInput {
  artista: string
  cancion: string
}

function text(value: unknown, max: number) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

export function parseSongInput(input: unknown): SongInput | null {
  if (!input || typeof input !== 'object') return null
  const fields = input as Record<string, unknown>
  const artista = text(fields.artista, 120)
  const cancion = text(fields.cancion, 160)
  if (!artista || !cancion) return null
  return { artista, cancion }
}

export function sortSongs(songs: Song[]) {
  return [...songs].sort(
    (a, b) => b.votos - a.votos || a.created.localeCompare(b.created) || a.id.localeCompare(b.id),
  )
}

export function isSongId(value: string) {
  return /^[0-9a-zA-Z-]{8,80}$/.test(value)
}
