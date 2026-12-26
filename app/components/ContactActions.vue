<script setup lang="ts">
import { actionLinks } from '../../shared/presentation'
import type { Contact } from '../../shared/types'

const props = defineProps<{ contacts: Contact[] }>()
const links = computed(() => actionLinks(props.contacts))
</script>

<template>
  <div v-if="links.length" class="actions">
    <UButton
      v-for="link in links"
      :key="link.href + link.label"
      :to="link.href"
      color="neutral"
      variant="outline"
      class="action"
    >
      {{ link.label }}
    </UButton>
  </div>
</template>
