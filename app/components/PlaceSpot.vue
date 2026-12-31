<script setup lang="ts">
import { mapUrl } from '../../shared/presentation'

defineProps<{
  name: string
  instagram: string
}>()
</script>

<template>
  <p class="place-line">
    <svg class="place-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linejoin="round"
        d="M12 21s6.5-5.6 6.5-10.2a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21z"
      />
      <circle cx="12" cy="10.6" r="2.1" fill="none" stroke="currentColor" stroke-width="1.8" />
    </svg>
    <strong>{{ name }}</strong>
  </p>
  <p class="actions">
    <UButton :to="mapUrl(name)" target="_blank" color="neutral" variant="outline" class="action">
      Cómo llegar
    </UButton>
    <UButton
      v-if="instagram"
      :to="instagram"
      target="_blank"
      rel="noopener noreferrer"
      color="neutral"
      variant="outline"
      class="action"
    >
      <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <rect
          x="4"
          y="4"
          width="16"
          height="16"
          rx="4.5"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="16.4" cy="7.6" r="0.9" fill="currentColor" />
      </svg>
      Instagram
    </UButton>
  </p>
</template>
