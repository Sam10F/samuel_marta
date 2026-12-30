<script setup lang="ts">
import { heroPhotos } from '../../shared/hero'
import { displayNames, homeLine, scriptNames } from '../../shared/names'
import { mapUrl } from '../../shared/presentation'

const { doc, loadError } = await useWeddingDoc()
const names = computed(() => (doc.value ? displayNames(doc.value) : []))
const script = computed(() => scriptNames(names.value))
const line = computed(() =>
  doc.value ? homeLine(doc.value.dateText, doc.value.placeText) : { date: '', place: '' },
)
const photos = computed(() => heroPhotos(doc.value))
const photoIndex = ref(0)
const rotationMs = 7000
let timer = 0
let reduceMotion = false
let motionQuery: MediaQueryList | null = null

const photoLabel = computed(() => {
  const total = photos.value.length
  if (total < 2) return ''
  const photo = photos.value[photoIndex.value]
  const place = `Foto ${photoIndex.value + 1} de ${total}`
  return photo?.alt ? `${place}. ${photo.alt}` : place
})

function changePhoto(delta: number) {
  const total = photos.value.length
  if (total < 2) return
  photoIndex.value = (photoIndex.value + delta + total) % total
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

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotion()
  motionQuery.addEventListener('change', syncMotion)
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', syncMotion)
  window.clearInterval(timer)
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
    <main v-else-if="doc" id="contenido" class="frame">
      <section class="hero">
        <div class="hero-still">
          <img
            v-for="(photo, index) in photos"
            :key="photo.src"
            :src="photo.src"
            :alt="index === photoIndex ? photo.alt : ''"
            :class="{ on: index === photoIndex }"
          />
        </div>
        <div class="topbar">
          <div class="topbar-inner">
            <SiteHeader current="inicio" :names="names" />
          </div>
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
            <h1>{{ script }}</h1>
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
    </main>
  </div>
</template>
