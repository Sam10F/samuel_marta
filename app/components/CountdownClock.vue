<script setup lang="ts">
import { countdownParts, type CountdownParts } from '../../shared/countdown'

const props = defineProps<{ dateText: string }>()

const parts = ref<CountdownParts | null>(countdownParts(props.dateText, Date.now()))
let timer = 0
let motionQuery: MediaQueryList | null = null

function tick() {
  parts.value = countdownParts(props.dateText, Date.now())
}

function start() {
  window.clearInterval(timer)
  timer = 0
  tick()
  if (motionQuery?.matches) return
  timer = window.setInterval(tick, 1000)
}

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  start()
  motionQuery.addEventListener('change', start)
})

onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', start)
  window.clearInterval(timer)
})

const units = computed(() => {
  const value = parts.value
  if (!value) return []
  return [
    { label: 'Días', text: String(value.days) },
    { label: 'Horas', text: String(value.hours).padStart(2, '0') },
    { label: 'Minutos', text: String(value.minutes).padStart(2, '0') },
    { label: 'Segundos', text: String(value.seconds).padStart(2, '0') },
  ]
})

const summary = computed(() =>
  units.value.map((unit) => `${unit.text} ${unit.label.toLowerCase()}`).join(', '),
)
</script>

<template>
  <div v-if="units.length" class="clock" role="timer" :aria-label="summary">
    <div v-for="unit in units" :key="unit.label" class="clock-item">
      <div class="clock-num">{{ unit.text }}</div>
      <div class="clock-label">{{ unit.label }}</div>
    </div>
  </div>
</template>
