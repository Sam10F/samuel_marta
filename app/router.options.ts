import type { RouterConfig } from '@nuxt/schema'
import { START_LOCATION } from 'vue-router'

function reducedMotion() {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function hashTarget(hash: string, behavior: ScrollBehavior) {
  if (typeof document === 'undefined') return false
  const id = decodeURIComponent(hash.replace(/^#/, ''))
  const elem = document.getElementById(id)
  if (!elem) return false
  const margin = Number.parseFloat(getComputedStyle(elem).scrollMarginTop) || 0
  return { el: elem, top: margin, behavior }
}

export default {
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition && !to.hash) return savedPosition
    if (to.hash) {
      const behavior: ScrollBehavior =
        from === START_LOCATION || reducedMotion() ? 'auto' : 'smooth'
      return hashTarget(to.hash, behavior)
    }
    if (to.path.replace(/\/$/, '') === from.path.replace(/\/$/, '')) return false
    return { left: 0, top: 0 }
  },
} satisfies RouterConfig
