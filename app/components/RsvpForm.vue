<script setup lang="ts">
const store = useWeddingStore()
const choices = [
  { label: 'Sí, allí estaré', value: 'si' },
  { label: 'No podré ir', value: 'no' },
]

async function onSubmit() {
  await store.submitRsvp()
}
</script>

<template>
  <UForm :state="store.draft" class="rsvp" @submit="onSubmit">
    <UFormField label="Nombre" name="nombre" class="field">
      <UInput
        v-model="store.draft.nombre"
        name="nombre"
        autocomplete="name"
        maxlength="120"
        required
        size="xl"
        class="w-full"
      />
    </UFormField>
    <URadioGroup
      v-model="store.draft.asistencia"
      name="asistencia"
      :items="choices"
      variant="card"
      required
      class="w-full"
      :ui="{
        fieldset: 'grid w-full grid-cols-1 gap-3 min-[520px]:grid-cols-2',
        item: 'w-full min-h-12',
      }"
    />
    <UFormField label="Personas" name="personas" class="field">
      <UInput
        v-model.number="store.draft.personas"
        name="personas"
        type="number"
        min="0"
        max="30"
        inputmode="numeric"
        size="xl"
        class="w-full"
      />
    </UFormField>
    <UFormField label="Mensaje" name="mensaje" class="field">
      <UTextarea v-model="store.draft.mensaje" name="mensaje" maxlength="1000" class="w-full" />
    </UFormField>
    <label class="hp">
      Empresa
      <input v-model="store.draft.empresa" name="empresa" tabindex="-1" autocomplete="off" />
    </label>
    <p v-if="store.formError" class="form-error" role="alert">{{ store.formError }}</p>
    <UButton type="submit" color="primary" class="action" :loading="store.sending">
      Enviar confirmación
    </UButton>
  </UForm>
</template>
