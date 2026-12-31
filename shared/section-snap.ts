/** Phone layout breakpoint already used by the home page stylesheet. */
export const PHONE_MAX_WIDTH_QUERY = '(max-width: 800px)'

/**
 * Home blocks the snap may land on: Inicio, Información útil, and Música.
 * Subsection ids stay in the page, and those boxes must not use this class.
 */
export const PAGE_SECTION_SELECTOR = '.page-section'

/** Movement below this stays on the current section. */
export const TINY_SWIPE_PX = 24

/** A deliberate swipe, even a slow one, moves exactly one section. */
export const SWIPE_THRESHOLD_PX = 64

/** Ignore slop so a tap can still reach links and buttons. */
export const AXIS_LOCK_PX = 10

/** Recent finger speed, in CSS pixels per millisecond, that counts as a flick. */
export const FLICK_VELOCITY_PX_PER_MS = 0.45

const FLICK_WINDOW_MS = 80

export type SectionMove = 'stay' | 'next' | 'previous'
export type GestureAxis = 'undecided' | 'vertical' | 'horizontal'

export interface PointSample {
  y: number
  timeMs: number
}

export interface SwipeDecisionInput {
  deltaX: number
  deltaY: number
  recentVelocityY: number
  startScroll: number
  currentScroll: number
  currentTop: number
  previousTop: number | null
  nextTop: number | null
}

export function gestureAxis(deltaX: number, deltaY: number): GestureAxis {
  if (Math.abs(deltaX) < AXIS_LOCK_PX && Math.abs(deltaY) < AXIS_LOCK_PX) return 'undecided'
  return Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical'
}

export function recentVelocityY(
  samples: readonly PointSample[],
  endY: number,
  endTimeMs: number,
): number {
  let anchor: PointSample | null = null
  const horizon = endTimeMs - FLICK_WINDOW_MS
  for (const sample of samples) {
    if (sample.timeMs > endTimeMs) continue
    if (!anchor || sample.timeMs <= horizon) anchor = sample
  }
  if (!anchor) return 0
  const elapsed = endTimeMs - anchor.timeMs
  if (elapsed <= 0) return 0
  return (endY - anchor.y) / elapsed
}

function nearerThanCurrent(scrollY: number, currentTop: number, candidate: number | null) {
  if (candidate == null) return false
  return Math.abs(scrollY - candidate) + 1 < Math.abs(scrollY - currentTop)
}

/**
 * One vertical gesture moves at most one section.
 * A mostly horizontal move, or a tiny one, stays put.
 * Finger up (negative Y) goes to the next section.
 */
export function decideSectionMove(input: SwipeDecisionInput): SectionMove {
  const distanceY = Math.abs(input.deltaY)
  if (Math.abs(input.deltaX) > distanceY) return 'stay'
  const scrolled = Math.abs(input.currentScroll - input.startScroll)
  if (distanceY < TINY_SWIPE_PX && scrolled < TINY_SWIPE_PX) return 'stay'

  if (Math.abs(input.recentVelocityY) >= FLICK_VELOCITY_PX_PER_MS && distanceY >= TINY_SWIPE_PX) {
    return input.recentVelocityY < 0 ? 'next' : 'previous'
  }

  const towardNext = nearerThanCurrent(input.currentScroll, input.currentTop, input.nextTop)
  const towardPrevious = nearerThanCurrent(input.currentScroll, input.currentTop, input.previousTop)
  if (towardNext && !towardPrevious) return 'next'
  if (towardPrevious && !towardNext) return 'previous'
  if (towardNext && towardPrevious) {
    const nextDistance = Math.abs(input.currentScroll - (input.nextTop ?? input.currentScroll))
    const previousDistance = Math.abs(
      input.currentScroll - (input.previousTop ?? input.currentScroll),
    )
    return nextDistance <= previousDistance ? 'next' : 'previous'
  }

  if (distanceY >= SWIPE_THRESHOLD_PX) return input.deltaY < 0 ? 'next' : 'previous'
  return 'stay'
}

export function sectionIndexAt(scrollY: number, snapTops: readonly number[]) {
  let index = 0
  for (let i = 0; i < snapTops.length; i += 1) {
    const top = snapTops[i] ?? 0
    if (top <= scrollY + 1) index = i
  }
  return index
}

export function clampScroll(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/** Document scroll that places the section top just below the fixed header. */
export function snapTop(viewportTop: number, scrollY: number, scrollMarginTop: number) {
  return Math.max(0, viewportTop + scrollY - scrollMarginTop)
}

/** Finger moving down reduces scroll, so the previous section comes into view. */
export function scrollForFinger(startScroll: number, deltaY: number) {
  return startScroll - deltaY
}

export function neighborScrollRange(index: number, snapTops: readonly number[], maxScroll: number) {
  const limit = Math.max(0, maxScroll)
  if (snapTops.length === 0) return { min: 0, max: limit }
  const currentIndex = Math.min(snapTops.length - 1, Math.max(0, index))
  const current = snapTops[currentIndex] ?? 0
  const previous = snapTops[currentIndex - 1] ?? current
  const next = snapTops[currentIndex + 1] ?? current
  return {
    min: clampScroll(Math.min(previous, current), 0, limit),
    max: clampScroll(Math.max(next, current), 0, limit),
  }
}

export function targetIndex(index: number, move: SectionMove, count: number) {
  if (count <= 0) return 0
  const current = Math.min(count - 1, Math.max(0, index))
  if (move === 'next') return Math.min(count - 1, current + 1)
  if (move === 'previous') return Math.max(0, current - 1)
  return current
}

export function settleBehavior(prefersReducedMotion: boolean): 'auto' | 'smooth' {
  return prefersReducedMotion ? 'auto' : 'smooth'
}
