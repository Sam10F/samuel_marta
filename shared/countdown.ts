const MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
}

export interface WeddingMoment {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
}

function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function parseWeddingDate(value: string): WeddingMoment | null {
  const text = fold(value)
  if (!text) return null
  let year: number
  let month: number
  let day: number
  const named = text.match(/(\d{1,2}) de ([a-z]+) de (\d{4})/)
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  const numeric = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/)
  if (named) {
    day = Number(named[1])
    month = MONTHS[named[2] || ''] || 0
    year = Number(named[3])
  } else if (iso) {
    year = Number(iso[1])
    month = Number(iso[2])
    day = Number(iso[3])
  } else if (numeric) {
    day = Number(numeric[1])
    month = Number(numeric[2])
    year = Number(numeric[3])
  } else return null
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null
  let hour = 0
  let minute = 0
  const time = text.match(/(?:^|\s)(\d{1,2})[:.](\d{2})(?:\s|$)/)
  if (time) {
    hour = Number(time[1])
    minute = Number(time[2])
    if (hour > 23 || minute > 59) return null
  }
  return { year, month, day, hour, minute }
}

export function zonedInstant(moment: WeddingMoment, timeZone = 'Europe/Madrid') {
  let utc = Date.UTC(moment.year, moment.month - 1, moment.day, moment.hour, moment.minute, 0)
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const target = Date.UTC(moment.year, moment.month - 1, moment.day, moment.hour, moment.minute, 0)
  for (let step = 0; step < 4; step += 1) {
    const parts = Object.fromEntries(
      format.formatToParts(new Date(utc)).map((part) => [part.type, part.value]),
    )
    let hour = Number(parts.hour)
    let day = Number(parts.day)
    if (hour === 24) {
      hour = 0
      day += 1
    }
    const asUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      day,
      hour,
      Number(parts.minute),
      Number(parts.second),
    )
    const delta = target - asUtc
    if (delta === 0) return utc
    utc += delta
  }
  return utc
}

export function madridTarget(dateText: string) {
  const moment = parseWeddingDate(dateText)
  if (!moment) return null
  return zonedInstant(moment)
}

export function countdownParts(dateText: string, now: number): CountdownParts | null {
  const target = madridTarget(dateText)
  if (target == null) return null
  const seconds = Math.floor(Math.max(0, target - now) / 1000)
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60,
    seconds: seconds % 60,
  }
}
