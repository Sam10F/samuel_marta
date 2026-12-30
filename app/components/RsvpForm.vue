<script setup lang="ts">
const store = useWeddingStore()
const choices = [
  { label: 'Sí, allí estaré', value: 'si' },
  { label: 'No podré ir', value: 'no' },
]
const errors = reactive({
  nombre: '',
  asistencia: '',
  personas: '',
})

function personasOk(value: unknown) {
  const personas = typeof value === 'number' ? value : Number(value)
  return Number.isInteger(personas) && personas >= 0 && personas <= 30
}

function validate() {
  errors.nombre = store.draft.nombre.trim() ? '' : 'Escribe tu nombre.'
  errors.asistencia =
    store.draft.asistencia === 'si' || store.draft.asistencia === 'no'
      ? ''
      : 'Elige si vas a asistir.'
  errors.personas = personasOk(store.draft.personas)
    ? ''
    : 'Indica un número de personas entre 0 y 30.'
  return !errors.nombre && !errors.asistencia && !errors.personas
}

const serverError = computed(() =>
  store.formError && !errors.nombre && !errors.asistencia && !errors.personas
    ? store.formError
    : '',
)

async function focusFirstInvalid() {
  await nextTick()
  const invalid = document.querySelector<HTMLElement>('.rsvp [aria-invalid="true"]')
  if (!invalid) return
  const target = invalid.matches('input, textarea, button, [role="radio"]')
    ? invalid
    : invalid.querySelector<HTMLElement>('input, textarea, button, [role="radio"]')
  ;(target || invalid).focus()
}

async function onSubmit() {
  if (!validate()) {
    await focusFirstInvalid()
    return
  }
  await store.submitRsvp()
  if (store.formError) await focusFirstInvalid()
}
</script>

<template>
  <UForm
    :state="store.draft"
    class="rsvp"
    novalidate
    :aria-describedby="serverError ? 'rsvp-error' : undefined"
    @submit="onSubmit"
  >
    <UFormField
      label="Nombre"
      name="nombre"
      :error="errors.nombre || undefined"
      required
      class="field"
    >
      <UInput
        v-model="store.draft.nombre"
        name="nombre"
        autocomplete="name"
        maxlength="120"
        required
        size="xl"
        class="w-full"
        :aria-describedby="serverError ? 'rsvp-error' : undefined"
      />
      <template #error="{ error }">
        <span role="alert">{{ error }}</span>
      </template>
    </UFormField>
    <UFormField name="asistencia" :error="errors.asistencia || undefined" required>
      <URadioGroup
        v-model="store.draft.asistencia"
        name="asistencia"
        legend="Asistencia"
        :items="choices"
        variant="card"
        required
        class="w-full"
        :aria-describedby="serverError ? 'rsvp-error' : undefined"
        :ui="{
          fieldset: 'grid w-full grid-cols-1 gap-3 min-[520px]:grid-cols-2',
          item: 'w-full min-h-12',
        }"
      />
      <template #error="{ error }">
        <span role="alert">{{ error }}</span>
      </template>
    </UFormField>
    <UFormField
      label="Personas"
      name="personas"
      :error="errors.personas || undefined"
      required
      class="field"
    >
      <UInput
        v-model.number="store.draft.personas"
        name="personas"
        type="number"
        min="0"
        max="30"
        inputmode="numeric"
        required
        size="xl"
        class="w-full"
        :aria-describedby="serverError ? 'rsvp-error' : undefined"
      />
      <template #error="{ error }">
        <span role="alert">{{ error }}</span>
      </template>
    </UFormField>
    <UFormField label="Mensaje" name="mensaje" class="field">
      <UTextarea v-model="store.draft.mensaje" name="mensaje" maxlength="1000" class="w-full" />
    </UFormField>
    <label class="hp" aria-hidden="true">
      Empresa
      <input v-model="store.draft.empresa" name="empresa" tabindex="-1" autocomplete="off" />
    </label>
    <p v-if="serverError" id="rsvp-error" class="field-error" role="alert">{{ serverError }}</p>
    <UButton type="submit" color="primary" class="action" :loading="store.sending">
      Enviar confirmación
    </UButton>
  </UForm>
</template>
