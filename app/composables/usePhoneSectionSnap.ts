import {
  PAGE_SECTION_SELECTOR,
  PHONE_MAX_WIDTH_QUERY,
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
  type PointSample,
} from '../../shared/section-snap'

interface MeasuredSection {
  el: HTMLElement
  top: number
}

interface Gesture {
  id: number
  startX: number
  startY: number
  startScroll: number
  samples: PointSample[]
  locked: 'none' | 'vertical' | 'horizontal'
  min: number
  max: number
  index: number
  tops: number[]
  sections: HTMLElement[]
}

const CLICK_BLOCK_MS = 400

/**
 * On a phone-width window, a vertical swipe follows the finger and then
 * settles on the next or previous snap section: Inicio, Información útil,
 * or Música. Pinch-zoom, horizontal moves, the wheel, and the keyboard keep
 * their normal scrolling. Highlighting a subsection does not add a snap stop.
 */
export function usePhoneSectionSnap() {
  let gesture: Gesture | null = null
  let blockClicksUntil = 0
  let phoneQuery: MediaQueryList | null = null
  let settleGeneration = 0
  let settleObserver: ResizeObserver | null = null

  function maxScroll() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  }

  function dragRange(index: number, tops: number[]) {
    const range = neighborScrollRange(index, tops, maxScroll())
    // Trailing footer text is not a snap stop. A drag on the last section can reach it.
    if (index >= tops.length - 1) range.max = Math.max(range.max, maxScroll())
    return range
  }

  function measure(): MeasuredSection[] {
    const root = document.getElementById('contenido') ?? document.querySelector('main')
    if (!root) return []
    return [...root.querySelectorAll<HTMLElement>(PAGE_SECTION_SELECTOR)]
      .filter((el) => el.getClientRects().length > 0)
      .map((el) => {
        const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0
        return {
          el,
          top: snapTop(el.getBoundingClientRect().top, window.scrollY, margin),
        }
      })
  }

  function phoneSnapEnabled() {
    return Boolean(phoneQuery?.matches) && measure().length > 1
  }

  function syncMode() {
    const enabled = phoneSnapEnabled()
    document.documentElement.style.touchAction = enabled ? 'pan-x pinch-zoom' : ''
    if (!enabled && gesture?.locked === 'vertical') {
      window.scrollTo({ top: gesture.startScroll, left: 0, behavior: 'auto' })
    }
    if (!enabled) clearGesture()
  }

  function clearGesture() {
    gesture = null
    document.documentElement.style.userSelect = ''
  }

  function blockClick() {
    blockClicksUntil = performance.now() + CLICK_BLOCK_MS
  }

  function stopKineticScroll() {
    const top = window.scrollY
    window.scrollTo({ top, left: 0, behavior: 'auto' })
  }

  function sectionScrollTop(el: HTMLElement) {
    const margin = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0
    return snapTop(el.getBoundingClientRect().top, window.scrollY, margin)
  }

  function cancelSettle() {
    settleGeneration += 1
    settleObserver?.disconnect()
    settleObserver = null
  }

  function settle(el: HTMLElement) {
    cancelSettle()
    const generation = settleGeneration
    const behavior = settleBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    const planned = sectionScrollTop(el)
    if (Math.abs(window.scrollY - planned) > 1) {
      window.scrollTo({ top: planned, left: 0, behavior })
    }

    // A photo can change the section position while the settle runs.
    const correct = () => {
      if (generation !== settleGeneration || gesture) return
      const top = sectionScrollTop(el)
      if (Math.abs(top - planned) <= 2) return
      window.scrollTo({ top, left: 0, behavior: 'auto' })
    }

    if (behavior === 'smooth') window.addEventListener('scrollend', correct, { once: true })
    const root = document.getElementById('contenido')
    if (!root) return
    const observer = new ResizeObserver(() => correct())
    settleObserver = observer
    observer.observe(root)
    window.setTimeout(() => {
      if (settleObserver !== observer) return
      observer.disconnect()
      settleObserver = null
    }, 1000)
  }

  function onTouchStart(event: TouchEvent) {
    if (event.touches.length !== 1) {
      if (gesture?.locked === 'vertical') {
        window.scrollTo({ top: gesture.startScroll, left: 0, behavior: 'auto' })
        blockClick()
      }
      clearGesture()
      return
    }
    const touch = event.touches[0]
    if (!touch || !phoneSnapEnabled()) return
    const sections = measure()
    if (sections.length < 2) return
    const tops = sections.map((section) => section.top)
    const index = sectionIndexAt(window.scrollY, tops)
    const range = dragRange(index, tops)
    gesture = {
      id: touch.identifier,
      startX: touch.clientX,
      startY: touch.clientY,
      startScroll: window.scrollY,
      samples: [{ y: touch.clientY, timeMs: performance.now() }],
      locked: 'none',
      min: range.min,
      max: range.max,
      index,
      tops,
      sections: sections.map((section) => section.el),
    }
  }

  function onTouchMove(event: TouchEvent) {
    const active = gesture
    if (!active) return
    const touch = [...event.touches].find((item) => item.identifier === active.id)
    if (!touch) return
    const deltaX = touch.clientX - active.startX
    const deltaY = touch.clientY - active.startY
    if (active.locked === 'none') {
      const axis = gestureAxis(deltaX, deltaY)
      if (axis === 'undecided') return
      active.locked = axis
      if (axis === 'horizontal') return
      cancelSettle()
      stopKineticScroll()
      const sections = measure()
      if (sections.length > 1) {
        const tops = sections.map((section) => section.top)
        const index = sectionIndexAt(window.scrollY, tops)
        const range = dragRange(index, tops)
        active.min = range.min
        active.max = range.max
        active.index = index
        active.tops = tops
        active.sections = sections.map((section) => section.el)
      }
      document.documentElement.style.userSelect = 'none'
    }
    if (active.locked !== 'vertical') return
    if (event.cancelable) event.preventDefault()
    active.samples.push({ y: touch.clientY, timeMs: performance.now() })
    const top = clampScroll(scrollForFinger(active.startScroll, deltaY), active.min, active.max)
    if (Math.abs(window.scrollY - top) > 0.5) {
      window.scrollTo({ top, left: 0, behavior: 'auto' })
    }
  }

  function finishGesture(event: TouchEvent) {
    const active = gesture
    if (!active) return
    const touch = [...event.changedTouches].find((item) => item.identifier === active.id)
    if (!touch) return
    if (event.touches.length > 0) {
      if (active.locked === 'vertical') {
        window.scrollTo({ top: active.startScroll, left: 0, behavior: 'auto' })
        blockClick()
      }
      clearGesture()
      return
    }

    const deltaX = touch.clientX - active.startX
    const deltaY = touch.clientY - active.startY
    const vertical = active.locked === 'vertical'
    const move = vertical
      ? decideSectionMove({
          deltaX,
          deltaY,
          recentVelocityY: recentVelocityY(active.samples, touch.clientY, performance.now()),
          startScroll: active.startScroll,
          currentScroll: window.scrollY,
          currentTop: active.tops[active.index] ?? active.startScroll,
          previousTop: active.tops[active.index - 1] ?? null,
          nextTop: active.tops[active.index + 1] ?? null,
        })
      : 'stay'

    if (vertical) blockClick()
    const sections = active.sections
    const index = active.index
    const startScroll = active.startScroll
    clearGesture()

    if (move === 'stay') {
      if (vertical) window.scrollTo({ top: startScroll, left: 0, behavior: 'auto' })
      return
    }
    if (move === 'next' && index >= sections.length - 1) {
      const end = maxScroll()
      const top = active.tops[index] ?? startScroll
      if (end > top + 2) {
        window.scrollTo({
          top: end,
          left: 0,
          behavior: settleBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches),
        })
        return
      }
    }
    const el = sections[targetIndex(index, move, sections.length)]
    if (!el) return
    settle(el)
  }

  function onTouchCancel(event: TouchEvent) {
    const active = gesture
    if (!active) return
    const touch = [...event.changedTouches].find((item) => item.identifier === active.id)
    if (!touch) return
    if (active.locked === 'vertical') {
      window.scrollTo({ top: active.startScroll, left: 0, behavior: 'auto' })
      blockClick()
    }
    clearGesture()
  }

  function onClickCapture(event: MouseEvent) {
    if (performance.now() > blockClicksUntil) return
    event.preventDefault()
    event.stopPropagation()
  }

  onMounted(() => {
    phoneQuery = window.matchMedia(PHONE_MAX_WIDTH_QUERY)
    syncMode()
    phoneQuery.addEventListener('change', syncMode)
    window.addEventListener('resize', syncMode)
    window.addEventListener('touchstart', onTouchStart, { passive: false })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', finishGesture, { passive: true })
    window.addEventListener('touchcancel', onTouchCancel, { passive: true })
    window.addEventListener('click', onClickCapture, true)
  })

  onBeforeUnmount(() => {
    phoneQuery?.removeEventListener('change', syncMode)
    window.removeEventListener('resize', syncMode)
    window.removeEventListener('touchstart', onTouchStart)
    window.removeEventListener('touchmove', onTouchMove)
    window.removeEventListener('touchend', finishGesture)
    window.removeEventListener('touchcancel', onTouchCancel)
    window.removeEventListener('click', onClickCapture, true)
    document.documentElement.style.touchAction = ''
    document.documentElement.style.userSelect = ''
    cancelSettle()
    gesture = null
  })
}
