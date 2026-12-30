<script setup lang="ts">
import { monogramParts } from '../../shared/names'

const props = defineProps<{
  current: 'inicio' | 'informacion' | 'musica'
  names: string[]
}>()

const letters = computed(() => monogramParts(props.names))
const items = [
  { key: 'inicio', hash: '#inicio', label: 'Inicio' },
  { key: 'informacion', hash: '#informacion-util', label: 'Información útil' },
  { key: 'musica', hash: '#musica', label: 'Música' },
] as const
</script>

<template>
  <div class="mast">
    <NuxtLink :to="{ hash: '#inicio' }" class="monogram">
      <template v-for="(letter, index) in letters" :key="`${letter}-${index}`">
        <span v-if="index" class="amp">&</span>{{ letter }}
      </template>
    </NuxtLink>
    <nav class="menu" aria-label="Secciones">
      <template v-for="(item, index) in items" :key="item.key">
        <span v-if="index" class="sep" aria-hidden="true" />
        <NuxtLink
          :to="{ hash: item.hash }"
          :aria-current="item.key === current ? 'location' : undefined"
        >
          {{ item.label }}
        </NuxtLink>
      </template>
    </nav>
  </div>
</template>
