<script setup lang="ts">
import { heroPhotos } from '../../shared/hero'
import { displayNames, homeLine, scriptNames } from '../../shared/names'
import { mapUrl } from '../../shared/presentation'
import { placeTitle } from '../../shared/venues'

usePhoneSectionSnap()

const { doc, loadError } = await useWeddingDoc()
const names = computed(() => (doc.value ? displayNames(doc.value) : []))
const script = computed(() => scriptNames(names.value))
const line = computed(() => {
  if (!doc.value) return { date: '', place: '' }
  return {
    date: homeLine(doc.value.dateText, '').date,
    place: placeTitle(doc.value.placeText),
  }
})
const photos = computed(() => heroPhotos(doc.value))
const photoIndex = ref(0)
// Later photos stay without src until they are the visible slide.
const shown = ref<Record<number, true>>({ 0: true })
const rotationMs = 7000
let timer = 0
let reduceMotion = false
let motionQuery: MediaQueryList | null = null
let scrollFrame = 0
let menuObserver: ResizeObserver | null = null

const sectionOrder = [
  'inicio',
  'informacion-util',
  'ceremonia',
  'banquete',
  'ubicacion',
  'contacto',
  'musica',
] as const

const headerCurrent = ref<'inicio' | 'informacion' | 'musica'>('inicio')
const sectionCurrent = ref<string | null>(null)
const topbar = ref<HTMLElement | null>(null)

const photoLabel = computed(() => {
  const total = photos.value.length
  if (total < 2) return ''
  const photo = photos.value[photoIndex.value]
  const place = `Foto ${photoIndex.value + 1} de ${total}`
  return photo?.alt ? `${place}. ${photo.alt}` : place
})

function heroSrc(index: number) {
  const photo = photos.value[index]
  if (!photo || (index !== 0 && !shown.value[index])) return undefined
  return photo.src
}

function changePhoto(delta: number) {
  const total = photos.value.length
  if (total < 2) return
  const next = (photoIndex.value + delta + total) % total
  shown.value[next] = true
  photoIndex.value = next
}

function startRotation() {
  window.clearInterval(timer)
  timer = 0
  if (reduceMotion || photos.value.length < 2) return
  timer = window.setInterval(() => changePhoto(1), rotationMs)
}

function showPrevious() {
  changePhoto(-1)
  startRotation()
}

function showNext() {
  changePhoto(1)
  startRotation()
}

function syncMotion() {
  reduceMotion = Boolean(motionQuery?.matches)
  startRotation()
}

function headerFor(id: string) {
  if (id === 'musica') return 'musica' as const
  if (id === 'inicio') return 'inicio' as const
  return 'informacion' as const
}

function sectionFor(id: string) {
  if (
    id === 'informacion-util' ||
    id === 'ceremonia' ||
    id === 'banquete' ||
    id === 'ubicacion' ||
    id === 'contacto'
  ) {
    return id
  }
  return null
}

function syncMenuHeight() {
  const height = topbar.value?.offsetHeight ?? 0
  if (height > 0) document.documentElement.style.setProperty('--menu-height', `${height}px`)
}

function syncFromScroll() {
  syncMenuHeight()
  const bar = topbar.value?.offsetHeight ?? 0
  const line = bar + 1
  let active: string = 'inicio'
  for (const id of sectionOrder) {
    const el = document.getElementById(id)
    if (!el) continue
    if (el.getBoundingClientRect().top <= line) active = id
  }
  const root = document.documentElement
  const scrolling = root.scrollHeight > window.innerHeight + 2
  const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 2
  if (scrolling && atBottom) {
    const mark = window.innerHeight * 0.6
    for (const id of sectionOrder) {
      const el = document.getElementById(id)
      if (!el) continue
      if (el.getBoundingClientRect().top < mark) active = id
    }
  }
  headerCurrent.value = headerFor(active)
  sectionCurrent.value = sectionFor(active)
}

function onScroll() {
  if (scrollFrame) return
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0
    syncFromScroll()
  })
}

function revealHash() {
  const id = decodeURIComponent(window.location.hash.replace(/^#/, ''))
  if (!id) return
  document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'auto' })
}

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotion()
  motionQuery.addEventListener('change', syncMotion)
  if (topbar.value) {
    menuObserver = new ResizeObserver(() => {
      syncMenuHeight()
    })
    menuObserver.observe(topbar.value)
  }
  syncMenuHeight()
  revealHash()
  syncFromScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', syncMotion)
  window.clearInterval(timer)
  window.removeEventListener('scroll', onScroll)
  menuObserver?.disconnect()
  if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
})

useSeoMeta({
  title: () => doc.value?.title || 'Boda',
  description: () =>
    [line.value.date, line.value.place].filter(Boolean).join(' · ') || 'Invitación',
})
</script>

<template>
  <div>
    <a class="skip" href="#contenido">Ir al contenido</a>
    <InvitationMissing v-if="loadError" :message="loadError" />
    <div v-else-if="doc" class="frame">
      <header ref="topbar" class="topbar">
        <div class="topbar-inner">
          <SiteHeader :current="headerCurrent" :names="names" />
        </div>
      </header>
      <main id="contenido">
        <section id="inicio" class="hero page-section" aria-labelledby="inicio-title">
          <div class="hero-still">
            <img
              v-for="(photo, index) in photos"
              :key="photo.src"
              :src="heroSrc(index)"
              :alt="index === photoIndex ? photo.alt : ''"
              :class="{ on: index === photoIndex }"
            />
          </div>
          <p v-if="photos.length > 1" class="sr-only" aria-live="polite" aria-atomic="true">
            {{ photoLabel }}
          </p>
          <div v-if="photos.length > 1" class="hero-controls">
            <button class="hero-nav" type="button" aria-label="Foto anterior" @click="showPrevious">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M14.5 5.5 8 12l6.5 6.5" />
              </svg>
            </button>
            <button class="hero-nav" type="button" aria-label="Foto siguiente" @click="showNext">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M9.5 5.5 16 12l-6.5 6.5" />
              </svg>
            </button>
          </div>
          <div class="hero-copy">
            <div class="hero-panel">
              <h1 id="inicio-title">{{ script }}</h1>
              <p v-if="line.date || line.place" class="when">
                <LineOrnament />
                <span v-if="line.date" class="when-date">{{ line.date }}</span>
                <span v-if="line.date && line.place" class="when-dot">·</span>
                <a v-if="line.place" class="when-place" :href="mapUrl(line.place)">{{
                  line.place
                }}</a>
                <LineOrnament />
              </p>
              <CountdownClock v-if="doc.dateText" :date-text="doc.dateText" />
            </div>
          </div>
        </section>
        <UsefulInfo :doc="doc" :active-section="sectionCurrent" />
        <div class="closing">
          <MusicPlaylist />
          <SiteFooter :doc="doc" />
        </div>
      </main>
    </div>
  </div>
</template>
