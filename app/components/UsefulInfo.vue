<script setup lang="ts">
import { mapUrl } from '../../shared/presentation'
import type { WeddingDocument } from '../../shared/types'
import type { VenueKind } from '../../shared/venues'
import { venueViews } from '../../shared/venues'

const props = defineProps<{
  doc: WeddingDocument
  activeVenue: VenueKind | null
}>()

const items = [
  { kind: 'ceremonia', label: 'Ceremonia' },
  { kind: 'banquete', label: 'Banquete' },
  { kind: 'hoteles', label: 'Hoteles' },
] as const

const groups = computed(() =>
  items.map((item) => ({
    ...item,
    venues: venueViews(props.doc, item.kind),
  })),
)
</script>

<template>
  <section id="informacion-util" class="page-section" aria-labelledby="informacion-util-title">
    <h2 id="informacion-util-title" class="sr-only">Información útil</h2>
    <div class="info-layout">
      <nav class="side" aria-label="Información útil">
        <NuxtLink
          v-for="item in items"
          :key="item.kind"
          :to="{ hash: `#${item.kind}` }"
          :aria-current="item.kind === activeVenue ? 'location' : undefined"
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
          class="venue-block page-section"
          :aria-labelledby="`${group.kind}-title`"
        >
          <article v-for="(venue, index) in group.venues" :key="`${group.kind}-${index}`">
            <h2
              v-if="index === 0"
              :id="`${group.kind}-title`"
              class="info-title"
              :class="{ empty: !venue.title }"
            >
              <span v-if="!venue.title" class="sr-only">{{ group.label }}</span>
              {{ venue.title }}
            </h2>
            <h3 v-else class="info-title" :class="{ empty: !venue.title }">{{ venue.title }}</h3>
            <div class="info-text">
              <p>
                Web:&nbsp;<a
                  v-if="venue.webHref"
                  :href="venue.webHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  >{{ venue.web }}</a
                ><template v-else>{{ venue.web }}</template>
              </p>
              <template v-if="group.kind !== 'hoteles'">
                <p>
                  Fecha:&nbsp;<strong>{{ venue.date }}</strong>
                </p>
                <p>
                  Hora:&nbsp;<strong>{{ venue.time }}</strong>
                </p>
              </template>
              <p v-else>
                Teléfono:&nbsp;<strong>{{ venue.phone }}</strong>
              </p>
              <img
                v-for="image in venue.images"
                :key="image.src"
                class="info-photo"
                :src="image.src"
                :alt="image.alt"
              />
              <template v-if="group.kind !== 'hoteles' || venue.location">
                <h3 class="place-heading">Ubicación</h3>
                <p>
                  <strong>{{ venue.location }}</strong>
                </p>
                <p v-if="venue.location" class="actions">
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
        <section v-if="doc.contacts.length" class="contacts" aria-labelledby="contacto-title">
          <h2 id="contacto-title" class="place-heading">Contacto</h2>
          <article v-for="contact in doc.contacts" :key="contact.label" class="contact">
            <h3>{{ contact.label }}</h3>
            <ContactActions :contacts="[contact]" />
          </article>
        </section>
      </div>
    </div>
  </section>
</template>
