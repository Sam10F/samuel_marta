import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { parseVoteLocks, rememberVote, voteExpiry, voteIsActive } from '../shared/vote-lock'

const now = new Date('2026-06-15T10:00:00.000Z')

describe('one vote per browser', () => {
  it('expires one year after the vote', () => {
    assert.equal(voteExpiry(now), '2027-06-15T10:00:00.000Z')
    assert.equal(voteExpiry(new Date('2024-02-29T12:00:00.000Z')), '2025-03-01T12:00:00.000Z')
  })

  it('keeps a lock only while the expiry is still in the future', () => {
    const expiry = voteExpiry(now)
    assert.equal(voteIsActive(expiry, new Date(Date.parse(expiry) - 1)), true)
    assert.equal(voteIsActive(expiry, new Date(expiry)), false)
    assert.equal(voteIsActive(expiry, new Date(Date.parse(expiry) + 1)), false)
    assert.equal(voteIsActive('not-a-date', now), false)
    assert.equal(voteIsActive(undefined, now), false)
  })

  it('ignores a missing, broken, or expired stored entry', () => {
    assert.deepEqual(parseVoteLocks(null), {})
    assert.deepEqual(parseVoteLocks('not json'), {})
    assert.deepEqual(parseVoteLocks('[]'), {})
    assert.deepEqual(parseVoteLocks('{"song-1":1,"song-2":"  "}'), {})
    const raw = JSON.stringify({
      'song-fresh': voteExpiry(now),
      'song-old': '2025-06-15T10:00:00.000Z',
      'song-bad': 'yesterday',
    })
    const locks = parseVoteLocks(raw)
    assert.equal(voteIsActive(locks['song-fresh'], now), true)
    assert.equal(voteIsActive(locks['song-old'], now), false)
    assert.equal(voteIsActive(locks['song-bad'], now), false)
  })

  it('stores the song from this vote and drops locks that are already over', () => {
    const next = rememberVote(
      {
        'song-fresh': voteExpiry(now),
        'song-old': '2025-06-15T10:00:00.000Z',
        'song-again': '2026-01-01T00:00:00.000Z',
      },
      'song-again',
      now,
    )
    assert.equal(next['song-again'], voteExpiry(now))
    assert.equal(next['song-fresh'], voteExpiry(now))
    assert.equal(next['song-old'], undefined)
  })
})

describe('playlist row', () => {
  it('keeps every song on one line and shows a decorative rank', () => {
    const music = readFileSync(
      new URL('../app/components/MusicPlaylist.vue', import.meta.url),
      'utf8',
    )
    const scss = readFileSync(new URL('../app/assets/css/wedding.scss', import.meta.url), 'utf8')
    const mobile = scss.slice(scss.indexOf('@media (max-width: 800px)'))
    assert.match(music, /<ol class="songs">/)
    assert.match(music, /class="song-rank" aria-hidden="true"/)
    assert.match(music, /class="voted-tick"/)
    assert.doesNotMatch(music, /voted!/)
    assert.match(scss, /\.voted\s*\{[^}]*color:\s*var\(--current\)/s)
    assert.equal(mobile.includes('.song'), false)
    assert.match(scss, /\.song-artist,\s*\.song-title\s*\{[^}]*text-overflow:\s*ellipsis/s)
  })
})
