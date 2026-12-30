<script setup lang="ts">
import { monogramParts } from '../../shared/names'

const props = defineProps<{
  current: 'inicio' | 'informacion' | 'musica'
  names: string[]
}>()

const letters = computed(() => monogramParts(props.names))
const items = [
  { key: 'inicio', to: '/', label: 'Inicio' },
  { key: 'informacion', to: '/informacion-util', label: 'Información útil' },
  { key: 'musica', to: '/musica', label: 'Música' },
] as const
</script>

<template>
  <div class="mast">
    <NuxtLink to="/" class="monogram">
      <template v-for="(letter, index) in letters" :key="`${letter}-${index}`">
        <span v-if="index" class="amp">&</span>{{ letter }}
      </template>
    </NuxtLink>
    <nav class="menu" aria-label="Secciones">
      <template v-for="(item, index) in items" :key="item.key">
        <span v-if="index" class="sep" aria-hidden="true" />
        <NuxtLink :to="item.to" :aria-current="item.key === current ? 'page' : undefined">
          {{ item.label }}
        </NuxtLink>
      </template>
    </nav>
  </div>
</template>
