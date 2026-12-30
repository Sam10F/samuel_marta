<script setup lang="ts">
const props = defineProps<{ error: { statusCode?: number; statusMessage?: string } }>()

const pageTitle = computed(() =>
  props.error.statusCode === 404 ? 'No está aquí' : 'Ahora no podemos mostrar la invitación',
)

useSeoMeta({
  title: pageTitle,
})
</script>

<template>
  <div>
    <a class="skip" href="#contenido">Ir al contenido</a>
    <main id="contenido" class="wrap missing">
      <section>
        <h1>
          {{ error.statusCode === 404 ? 'No está aquí' : 'Ahora no podemos mostrar la invitación' }}
        </h1>
        <p>
          {{
            error.statusCode === 404 ? 'Esa página no existe.' : 'Prueba de nuevo en unos minutos.'
          }}
        </p>
        <div class="actions">
          <UButton to="/" color="primary" class="action">Volver a la invitación</UButton>
        </div>
      </section>
    </main>
  </div>
</template>
