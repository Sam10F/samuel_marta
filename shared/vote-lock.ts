export const VOTE_LOCK_STORAGE_KEY = 'samuel-marta-playlist-votes'

export interface VoteLocks {
  [songId: string]: string
}

export function voteExpiry(from: Date) {
  const expiry = new Date(from.getTime())
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1)
  return expiry.toISOString()
}

export function voteIsActive(expiry: string | undefined, now: Date) {
  if (!expiry) return false
  const time = Date.parse(expiry)
  return Number.isFinite(time) && time > now.getTime()
}

export function parseVoteLocks(raw: string | null): VoteLocks {
  if (!raw) return {}
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    const locks: VoteLocks = {}
    for (const [id, expiry] of Object.entries(value)) {
      if (typeof expiry === 'string' && expiry.trim()) locks[id] = expiry
    }
    return locks
  } catch {
    return {}
  }
}

export function rememberVote(locks: VoteLocks, songId: string, now: Date): VoteLocks {
  const next: VoteLocks = {}
  for (const [id, expiry] of Object.entries(locks)) {
    if (id !== songId && voteIsActive(expiry, now)) next[id] = expiry
  }
  next[songId] = voteExpiry(now)
  return next
}
