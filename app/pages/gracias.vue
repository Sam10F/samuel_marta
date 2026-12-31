<script setup lang="ts">
const store = useWeddingStore()
store.restoreThanks()
const { doc } = await useWeddingDoc()

const named = computed(() => store.thanks?.rsvp?.nombre || '')

useSeoMeta({
  title: () => (store.doc?.title ? `Gracias · ${store.doc.title}` : 'Gracias'),
  description: 'Confirmación de asistencia',
})
</script>

<template>
  <div class="sheet">
    <a class="skip" href="#contenido">Ir al contenido</a>
    <main id="contenido" class="wrap thanks">
      <section>
        <h1>Gracias</h1>
        <template v-if="store.thanks?.rsvp">
          <p>
            Hemos anotado la confirmación de {{ named }}. Envíala también desde aquí para que les
            llegue.
          </p>
          <div class="actions">
            <UButton
              v-for="action in store.thanks.actions || []"
              :key="action.href"
              :to="action.href"
              :color="action.kind === 'mail' ? 'primary' : 'neutral'"
              :variant="action.kind === 'mail' ? 'solid' : 'outline'"
              class="action"
            >
              {{ action.label }}
            </UButton>
            <UButton to="/" color="neutral" variant="outline" class="action"
              >Volver a la invitación</UButton
            >
          </div>
        </template>
        <template v-else-if="store.thanks?.honeypot">
          <p>Hemos recibido el formulario.</p>
          <div class="actions">
            <UButton to="/" color="neutral" variant="outline" class="action"
              >Volver a la invitación</UButton
            >
          </div>
        </template>
        <template v-else>
          <p>No hay una confirmación reciente.</p>
          <div class="actions">
            <UButton to="/" color="primary" class="action">Volver a la invitación</UButton>
          </div>
        </template>
      </section>
    </main>
    <SiteFooter :doc="doc" />
  </div>
</template>
