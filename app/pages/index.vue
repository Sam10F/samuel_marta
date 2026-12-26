<script setup lang="ts">
import {
  confirmationUsesForm,
  mapUrl,
  orphanConfirmation,
  orphanContacts,
  visibleSections,
} from '../../shared/presentation'
import type { WeddingDocument } from '../../shared/types'

const store = useWeddingStore()
const { data, error } = await useAsyncData('wedding', () => $fetch<WeddingDocument>('/api/wedding'))
if (data.value) store.doc = data.value
if (error.value)
  store.loadError = 'Ahora no podemos mostrar la invitación. Prueba de nuevo en unos minutos.'

const doc = computed(() => store.doc)
const sections = computed(() => (doc.value ? visibleSections(doc.value) : []))
const showOrphanContacts = computed(() => (doc.value ? orphanContacts(doc.value) : false))
const showOrphanConfirmation = computed(() => (doc.value ? orphanConfirmation(doc.value) : false))

useSeoMeta({
  title: () => doc.value?.title || 'Boda',
  description: () =>
    [doc.value?.dateText, doc.value?.placeText].filter(Boolean).join(' · ') || 'Invitación',
})

function lines(value: string) {
  return value.split('\n').filter(Boolean)
}
</script>

<template>
  <div>
    <a class="skip" href="#contenido">Ir al contenido</a>
    <main v-if="store.loadError" id="contenido" class="wrap missing">
      <section>
        <h1>Ahora no podemos mostrar la invitación</h1>
        <p>{{ store.loadError }}</p>
      </section>
    </main>
    <template v-else-if="doc">
      <img v-if="doc.coverUrl" class="cover" :src="doc.coverUrl" alt="" />
      <header class="hero wrap">
        <div class="sun" aria-hidden="true" />
        <h1>{{ doc.title || 'Boda' }}</h1>
        <p v-if="doc.dateText" class="when">
          <template v-for="(line, index) in lines(doc.dateText)" :key="line">
            <br v-if="index" />
            {{ line }}
          </template>
        </p>
        <p v-if="doc.placeText" class="where">
          <template v-for="(line, index) in lines(doc.placeText)" :key="line">
            <br v-if="index" />
            {{ line }}
          </template>
        </p>
        <div v-if="doc.placeText" class="actions">
          <UButton :to="mapUrl(doc.placeText)" color="neutral" variant="outline" class="action">
            Cómo llegar
          </UButton>
        </div>
      </header>
      <nav v-if="sections.length > 1" class="nav wrap" aria-label="Secciones">
        <UButton
          v-for="section in sections"
          :key="section.id"
          :to="`#${section.id}`"
          color="neutral"
          variant="outline"
          class="action"
        >
          {{ section.heading || 'Inicio' }}
        </UButton>
      </nav>
      <main id="contenido" class="wrap">
        <div v-if="doc.introHtml" class="panel rich" v-html="doc.introHtml" />
        <section v-for="section in sections" :id="section.id" :key="section.id">
          <h2 v-if="section.heading">{{ section.heading }}</h2>
          <div v-if="section.html" class="rich" v-html="section.html" />
          <ContactActions
            v-if="section.role === 'contact'"
            :contacts="section.contacts.length ? section.contacts : doc.contacts"
          />
          <template v-if="section.role === 'confirmation'">
            <div v-if="!confirmationUsesForm(section) && section.links[0]" class="actions">
              <UButton :to="section.links[0]" color="primary" class="action"
                >Confirmar asistencia</UButton
              >
            </div>
            <ContactActions v-if="!confirmationUsesForm(section)" :contacts="section.contacts" />
            <RsvpForm v-if="confirmationUsesForm(section)" />
          </template>
        </section>
        <section v-if="showOrphanContacts" id="contacto">
          <h2>Contacto</h2>
          <ContactActions :contacts="doc.contacts" />
        </section>
        <section v-if="showOrphanConfirmation" id="confirmar">
          <h2>Confirmar asistencia</h2>
          <RsvpForm />
        </section>
      </main>
    </template>
  </div>
</template>
