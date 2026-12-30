<script setup lang="ts">
defineProps<{ message: string }>()
</script>

<template>
  <main id="contenido" class="wrap missing">
    <section>
      <h1>Ahora no podemos mostrar la invitación</h1>
      <p>{{ message }}</p>
    </section>
  </main>
</template>
