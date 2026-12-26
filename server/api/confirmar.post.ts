import { thanksActions } from '../../shared/presentation'
import { loadWeddingFromEnv } from '../utils/load-wedding'
import { appendRsvp, parseRsvp, rsvpStorePath } from '../utils/rsvp'

export default defineEventHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown> | null
  const parsed = parseRsvp(body)
  if (!parsed.ok) {
    throw createError({
      statusCode: 400,
      message: 'Revisa el nombre, la asistencia y el número de personas.',
    })
  }
  if (parsed.honeypot) return { honeypot: true }
  const doc = await loadWeddingFromEnv()
  const rsvp = { at: new Date().toISOString(), ...parsed.rsvp }
  await appendRsvp(rsvpStorePath(), rsvp)
  return { honeypot: false, rsvp, actions: thanksActions(doc, rsvp) }
})
