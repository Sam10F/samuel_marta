<script setup lang="ts">
import { actionLinks } from '../../shared/presentation'
import type { Contact } from '../../shared/types'

const props = defineProps<{ contacts: Contact[] }>()
const links = computed(() => actionLinks(props.contacts))
</script>

<template>
  <div v-if="links.length" class="actions contact-actions">
    <UButton
      v-for="link in links"
      :key="link.href + link.kind"
      :to="link.href"
      color="neutral"
      variant="outline"
      class="action"
    >
      <svg
        v-if="link.kind === 'phone'"
        class="action-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M7.2 3.8h2.1l1.1 3.2-1.7 1.1a11.5 11.5 0 0 0 6.2 6.2l1.1-1.7 3.2 1.1v2.1a1.8 1.8 0 0 1-2 1.8A15.2 15.2 0 0 1 5.4 5.8a1.8 1.8 0 0 1 1.8-2z"
        />
      </svg>
      <svg
        v-else-if="link.kind === 'whatsapp'"
        class="action-icon"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
      >
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
          d="M12 4.2a7.3 7.3 0 0 0-6.3 10.9L4.4 19.6l4.6-1.2A7.3 7.3 0 1 0 12 4.2z"
        />
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M9.3 9.2h.7l.5 1.3-.7.4a5 5 0 0 0 2.3 2.3l.4-.7 1.3.5v.7a.8.8 0 0 1-.8.8 6.2 6.2 0 0 1-4.5-4.5.8.8 0 0 1 .8-.8z"
        />
      </svg>
      <svg v-else class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect
          x="3.5"
          y="5.5"
          width="17"
          height="13"
          rx="1.6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
          d="m4.2 7.2 7.8 6 7.8-6"
        />
      </svg>
      <span>{{ link.label }}</span>
    </UButton>
  </div>
</template>
