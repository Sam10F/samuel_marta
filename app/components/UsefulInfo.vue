<script setup lang="ts">
import { homeLine } from '../../shared/names'
import { mapUrl } from '../../shared/presentation'
import type { WeddingDocument } from '../../shared/types'
import { venueViews, type VenueView } from '../../shared/venues'

const props = defineProps<{
  doc: WeddingDocument
  activeSection: string | null
}>()

const items = [
  { kind: 'ceremonia' as const, label: 'Ceremonia' },
  { kind: 'banquete' as const, label: 'Banquete' },
]

function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function filled(venue: VenueView) {
  return Boolean(
    venue.title ||
    venue.web ||
    venue.date ||
    venue.time ||
    venue.phone ||
    venue.location ||
    venue.notes.length ||
    venue.images.length,
  )
}

const groups = computed(() => {
  const seen = new Set<string>()
  return items
    .map((item) => ({
      ...item,
      venues: venueViews(props.doc, item.kind)
        .filter(filled)
        .map((venue) => {
          const key = fold(venue.location)
          const showLocation = Boolean(key && !seen.has(key))
          if (key) seen.add(key)
          return { ...venue, showLocation }
        }),
    }))
    .filter((group) => group.venues.length)
})

const sharedPlace = computed(() => {
  const place = homeLine('', props.doc.placeText).place
  const key = fold(place)
  if (!key) return ''
  const shown = groups.value.some((group) =>
    group.venues.some((venue) => fold(venue.location) === key),
  )
  return shown ? '' : place
})

const nav = computed(() => {
  const links: { id: string; label: string }[] = groups.value.map((group) => ({
    id: group.kind,
    label: group.label,
  }))
  if (sharedPlace.value) links.push({ id: 'ubicacion', label: 'Ubicación' })
  if (props.doc.contacts.length) links.push({ id: 'contacto', label: 'Contacto' })
  return links
})

function current(id: string) {
  if (props.activeSection === id) return 'location' as const
  if (props.activeSection === 'informacion-util' && nav.value[0]?.id === id) {
    return 'location' as const
  }
  return undefined
}
</script>

<template>
  <section
    id="informacion-util"
    class="page-section info-wrap"
    aria-labelledby="informacion-util-title"
  >
    <div class="info-layout">
      <h2 id="informacion-util-title" class="info-heading">Información útil</h2>
      <nav v-if="groups.length" class="side" aria-label="Información útil">
        <NuxtLink
          v-for="item in nav"
          :key="item.id"
          :to="{ hash: `#${item.id}` }"
          :aria-current="current(item.id)"
        >
          <span class="mark" aria-hidden="true" />
          {{ item.label }}
        </NuxtLink>
      </nav>
      <div class="info-content">
        <section
          v-for="group in groups"
          :id="group.kind"
          :key="group.kind"
          class="info-card venue-block page-section"
          :aria-labelledby="`${group.kind}-title`"
        >
          <article v-for="(venue, index) in group.venues" :key="`${group.kind}-${index}`">
            <h3
              v-if="index === 0"
              :id="`${group.kind}-title`"
              :class="venue.title ? 'info-title' : 'sr-only'"
            >
              {{ venue.title || group.label }}
            </h3>
            <h3 v-else-if="venue.title" class="info-title">{{ venue.title }}</h3>
            <div class="info-text">
              <p v-if="venue.web">
                Web:&nbsp;<a
                  v-if="venue.webHref"
                  :href="venue.webHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  >{{ venue.web }}</a
                ><template v-else>{{ venue.web }}</template>
              </p>
              <p v-if="venue.date">
                Fecha:&nbsp;<strong>{{ venue.date }}</strong>
              </p>
              <p v-if="venue.time">
                Hora:&nbsp;<strong>{{ venue.time }}</strong>
              </p>
              <p v-if="venue.phone">
                Teléfono:&nbsp;<strong>{{ venue.phone }}</strong>
              </p>
              <img
                v-for="image in venue.images"
                :key="image.src"
                class="info-photo"
                :src="image.src"
                :alt="image.alt"
              />
              <template v-if="venue.showLocation">
                <h3 class="place-heading">Ubicación</h3>
                <p>
                  <strong>{{ venue.location }}</strong>
                </p>
                <p class="actions">
                  <UButton
                    :to="mapUrl(venue.location)"
                    target="_blank"
                    color="neutral"
                    variant="outline"
                    class="action"
                  >
                    Cómo llegar
                  </UButton>
                </p>
              </template>
              <p v-for="note in venue.notes" :key="note">{{ note }}</p>
            </div>
          </article>
        </section>
        <section
          v-if="sharedPlace"
          id="ubicacion"
          class="info-card page-section"
          aria-labelledby="ubicacion-title"
        >
          <h3 id="ubicacion-title" class="place-heading">Ubicación</h3>
          <div class="info-text">
            <p>
              <strong>{{ sharedPlace }}</strong>
            </p>
            <p class="actions">
              <UButton
                :to="mapUrl(sharedPlace)"
                target="_blank"
                color="neutral"
                variant="outline"
                class="action"
              >
                Cómo llegar
              </UButton>
            </p>
          </div>
        </section>
        <section
          v-if="doc.contacts.length"
          id="contacto"
          class="contacts info-card page-section"
          aria-labelledby="contacto-title"
        >
          <h3 id="contacto-title" class="place-heading">Contacto</h3>
          <article v-for="contact in doc.contacts" :key="contact.label" class="contact">
            <h4>{{ contact.label }}</h4>
            <ContactActions :contacts="[contact]" />
          </article>
        </section>
      </div>
    </div>
  </section>
</template>
