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
let timer = 0

const photoLabel = computed(() => {
  const total = photos.value.length
  const current = photoIndex.value + 1
  return `Foto ${current} de ${total}. Ver la siguiente.`
})

function nextPhoto() {
  if (photos.value.length < 2) return
  photoIndex.value = (photoIndex.value + 1) % photos.value.length
}

onMounted(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || photos.value.length < 2) return
  timer = window.setInterval(nextPhoto, 7000)
})

onBeforeUnmount(() => window.clearInterval(timer))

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
        <button
          v-if="photos.length > 1"
          class="hero-hit"
          type="button"
          :aria-label="photoLabel"
          @click="nextPhoto"
        >
          <img
            v-for="(photo, index) in photos"
            :key="photo.src"
            :src="photo.src"
            :alt="index === photoIndex ? photo.alt : ''"
            :class="{ on: index === photoIndex }"
          />
        </button>
        <div v-else class="hero-still">
          <img v-if="photos[0]" :src="photos[0].src" :alt="photos[0].alt" />
        </div>
        <div class="topbar">
          <div class="topbar-inner">
            <SiteHeader current="inicio" :names="names" />
          </div>
        </div>
        <div class="hero-copy">
          <h1>{{ script }}</h1>
          <p v-if="line.date || line.place" class="when">
            <LineOrnament />
            <span v-if="line.date" class="when-date">{{ line.date }}</span>
            <span v-if="line.date && line.place" class="when-dot">·</span>
            <a v-if="line.place" class="when-place" :href="mapUrl(line.place)">{{ line.place }}</a>
            <LineOrnament />
          </p>
          <CountdownClock v-if="doc.dateText" :date-text="doc.dateText" />
        </div>
      </section>
    </main>
  </div>
</template>
