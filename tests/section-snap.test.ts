import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import {
  FLICK_VELOCITY_PX_PER_MS,
  PHONE_MAX_WIDTH_QUERY,
  SWIPE_THRESHOLD_PX,
  TINY_SWIPE_PX,
  clampScroll,
  decideSectionMove,
  gestureAxis,
  neighborScrollRange,
  recentVelocityY,
  scrollForFinger,
  sectionIndexAt,
  settleBehavior,
  snapTop,
  targetIndex,
  type SwipeDecisionInput,
} from '../shared/section-snap'

function swipe(overrides: Partial<SwipeDecisionInput> = {}): SwipeDecisionInput {
  return {
    deltaX: 0,
    deltaY: 0,
    recentVelocityY: 0,
    startScroll: 0,
    currentScroll: 0,
    currentTop: 0,
    previousTop: null,
    nextTop: 900,
    ...overrides,
  }
}

describe('phone section snap', () => {
  it('uses the home page phone breakpoint', () => {
    const scss = readFileSync(new URL('../app/assets/css/wedding.scss', import.meta.url), 'utf8')
    assert.match(scss, /@media \(max-width: 800px\)/)
    assert.equal(PHONE_MAX_WIDTH_QUERY, '(max-width: 800px)')
  })

  it('snaps only Inicio, Información útil, and Música', () => {
    const info = readFileSync(new URL('../app/components/UsefulInfo.vue', import.meta.url), 'utf8')
    const home = readFileSync(new URL('../app/pages/index.vue', import.meta.url), 'utf8')
    const music = readFileSync(
      new URL('../app/components/MusicPlaylist.vue', import.meta.url),
      'utf8',
    )
    assert.match(home, /id="inicio"[^>]*page-section/)
    assert.match(info, /id="informacion-util"[\s\S]{0,80}page-section/)
    assert.match(music, /id="musica"[^>]*page-section/)
    assert.match(info, /class="info-card venue-block"/)
    assert.equal(/id="ubicacion"[\s\S]{0,180}page-section/.test(info), false)
    assert.equal(/id="contacto"[\s\S]{0,180}page-section/.test(info), false)
    assert.match(info, /id="ubicacion"/)
    assert.match(info, /id="contacto"/)
  })

  it('treats a short or sideways move as undecided or horizontal', () => {
    assert.equal(gestureAxis(2, 4), 'undecided')
    assert.equal(gestureAxis(40, 8), 'horizontal')
    assert.equal(gestureAxis(8, 40), 'vertical')
    assert.equal(gestureAxis(20, 20), 'vertical')
  })

  it('keeps a tiny or mostly horizontal swipe on the current section', () => {
    assert.equal(decideSectionMove(swipe({ deltaY: -(TINY_SWIPE_PX - 1) })), 'stay')
    assert.equal(
      decideSectionMove(
        swipe({
          deltaX: 80,
          deltaY: -20,
          recentVelocityY: -2,
          currentScroll: 20,
        }),
      ),
      'stay',
    )
  })

  it('moves one section for a swipe or a flick, and never more than one', () => {
    assert.equal(decideSectionMove(swipe({ deltaY: -SWIPE_THRESHOLD_PX })), 'next')
    assert.equal(decideSectionMove(swipe({ deltaY: SWIPE_THRESHOLD_PX })), 'previous')
    assert.equal(
      decideSectionMove(
        swipe({
          deltaY: -TINY_SWIPE_PX,
          recentVelocityY: -FLICK_VELOCITY_PX_PER_MS,
          currentScroll: TINY_SWIPE_PX,
        }),
      ),
      'next',
    )
    assert.equal(
      decideSectionMove(
        swipe({
          deltaY: -(SWIPE_THRESHOLD_PX + 400),
          recentVelocityY: -3,
          currentScroll: 200,
        }),
      ),
      'next',
    )
    assert.equal(targetIndex(1, 'next', 6), 2)
    assert.equal(targetIndex(0, 'previous', 6), 0)
    assert.equal(targetIndex(5, 'next', 6), 5)
  })

  it('commits when the finger has crossed halfway toward a close section', () => {
    assert.equal(
      decideSectionMove(
        swipe({
          deltaY: -40,
          startScroll: 0,
          currentScroll: 70,
          currentTop: 0,
          previousTop: null,
          nextTop: 100,
        }),
      ),
      'next',
    )
    assert.equal(
      decideSectionMove(
        swipe({
          deltaY: -40,
          startScroll: 0,
          currentScroll: 40,
          currentTop: 0,
          nextTop: 2000,
        }),
      ),
      'stay',
    )
  })

  it('measures the recent flick instead of the whole slow drag', () => {
    const velocity = recentVelocityY(
      [
        { y: 0, timeMs: 0 },
        { y: -10, timeMs: 20 },
        { y: -40, timeMs: 100 },
      ],
      -80,
      120,
    )
    assert.ok(velocity < -FLICK_VELOCITY_PX_PER_MS)
    assert.equal(recentVelocityY([], 0, 10), 0)
  })

  it('lands the section under the header and clamps a drag to the neighbor', () => {
    assert.equal(snapTop(120, 400, 80), 440)
    assert.equal(snapTop(10, 0, 80), 0)
    assert.equal(scrollForFinger(500, 40), 460)
    assert.equal(scrollForFinger(500, -40), 540)
    assert.deepEqual(sectionIndexAt(450, [0, 400, 900]), 1)
    assert.deepEqual(neighborScrollRange(1, [0, 400, 900], 2000), { min: 0, max: 900 })
    assert.deepEqual(neighborScrollRange(0, [0, 400, 900], 120), { min: 0, max: 120 })
    assert.equal(clampScroll(50, 0, 40), 40)
  })

  it('skips the long settle when reduced motion is on', () => {
    assert.equal(settleBehavior(true), 'auto')
    assert.equal(settleBehavior(false), 'smooth')
  })
})
