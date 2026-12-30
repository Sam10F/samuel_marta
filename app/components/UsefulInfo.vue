<script setup lang="ts">
import { displayNames } from '../../shared/names'
import { mapUrl } from '../../shared/presentation'
import type { VenueKind } from '../../shared/venues'
import { venueViews } from '../../shared/venues'

const props = defineProps<{ kind: VenueKind }>()
const { doc, loadError } = await useWeddingDoc()
const names = computed(() => (doc.value ? displayNames(doc.value) : []))
const venues = computed(() => (doc.value ? venueViews(doc.value, props.kind) : []))
const items = [
  { kind: 'ceremonia', to: '/informacion-util', label: 'Ceremonia' },
  { kind: 'banquete', to: '/informacion-util/banquete', label: 'Banquete' },
  { kind: 'hoteles', to: '/informacion-util/hoteles', label: 'Hoteles' },
] as const
const heading = computed(
  () => items.find((item) => item.kind === props.kind)?.label || 'Información útil',
)

useSeoMeta({
  title: () => (doc.value?.title ? `${heading.value} · ${doc.value.title}` : heading.value),
  description: () => 'Información útil',
})
</script>

<template>
  <div>
    <a class="skip" href="#contenido">Ir al contenido</a>
    <InvitationMissing v-if="loadError" :message="loadError" />
    <div v-else-if="doc" class="frame">
      <header class="band">
        <div class="band-inner">
          <SiteHeader current="informacion" :names="names" />
        </div>
      </header>
      <div class="info-layout">
        <nav class="side" aria-label="Información útil">
          <NuxtLink
            v-for="item in items"
            :key="item.kind"
            :to="item.to"
            :aria-current="item.kind === kind ? 'page' : undefined"
          >
            <span class="mark" aria-hidden="true" />
            {{ item.label }}
          </NuxtLink>
        </nav>
        <main id="contenido" class="info-content">
          <article v-for="(venue, index) in venues" :key="`${venue.title}-${index}`" class="venue">
            <h1 v-if="index === 0" class="info-title" :class="{ empty: !venue.title }">
              <span v-if="!venue.title" class="sr-only">{{ heading }}</span>
              {{ venue.title }}
            </h1>
            <h2 v-else class="info-title" :class="{ empty: !venue.title }">{{ venue.title }}</h2>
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
              <template v-if="kind !== 'hoteles'">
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
              <template v-if="kind !== 'hoteles' || venue.location">
                <h2 class="place-heading">Ubicación</h2>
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
          <section v-if="doc.contacts.length" class="contacts">
            <h2 class="place-heading">Contacto</h2>
            <article v-for="contact in doc.contacts" :key="contact.label" class="contact">
              <h3>{{ contact.label }}</h3>
              <ContactActions :contacts="[contact]" />
            </article>
          </section>
        </main>
      </div>
    </div>
  </div>
</template>
