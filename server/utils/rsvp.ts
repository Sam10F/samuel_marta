import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import type { Rsvp } from '../../shared/types'

export type RsvpParse =
  { ok: true; honeypot: true } | { ok: true; honeypot: false; rsvp: Rsvp } | { ok: false }

function text(value: unknown, max: number) {
  return String(value ?? '')
    .trim()
    .slice(0, max)
}

export function parseRsvp(input: Record<string, unknown> | null | undefined): RsvpParse {
  const fields = input || {}
  if (text(fields.empresa, 200)) return { ok: true, honeypot: true }
  const nombre = text(fields.nombre, 120)
  const asistencia = fields.asistencia === 'no' ? 'no' : fields.asistencia === 'si' ? 'si' : ''
  const personas = Number(fields.personas ?? '1')
  const mensaje = text(fields.mensaje, 1000)
  if (!nombre || !asistencia || !Number.isInteger(personas) || personas < 0 || personas > 30) {
    return { ok: false }
  }
  return { ok: true, honeypot: false, rsvp: { nombre, asistencia, personas, mensaje } }
}

export async function appendRsvp(storePath: string, rsvp: Rsvp & { at: string }) {
  await mkdir(path.dirname(storePath), { recursive: true })
  await appendFile(storePath, `${JSON.stringify(rsvp)}\n`)
}

export function rsvpStorePath() {
  return path.resolve(process.env.RSVP_STORE || 'data/confirmaciones.jsonl')
}
