import { defineStore } from 'pinia'
import type { ThanksPayload, WeddingDocument } from '../../shared/types'

export const useWeddingStore = defineStore('wedding', () => {
  const doc = ref<WeddingDocument | null>(null)
  const loadError = ref('')
  const formError = ref('')
  const sending = ref(false)
  const thanks = ref<ThanksPayload | null>(null)
  const draft = reactive({
    nombre: '',
    asistencia: '' as '' | 'si' | 'no',
    personas: 1,
    mensaje: '',
    empresa: '',
  })

  function rememberThanks(payload: ThanksPayload) {
    thanks.value = payload
    if (import.meta.client) sessionStorage.setItem('rsvp-thanks', JSON.stringify(payload))
  }

  function restoreThanks() {
    if (thanks.value || !import.meta.client) return
    const raw = sessionStorage.getItem('rsvp-thanks')
    if (!raw) return
    try {
      thanks.value = JSON.parse(raw) as ThanksPayload
    } catch {
      sessionStorage.removeItem('rsvp-thanks')
    }
  }

  async function submitRsvp() {
    formError.value = ''
    sending.value = true
    try {
      const payload = await $fetch<ThanksPayload>('/api/confirmar', {
        method: 'POST',
        body: {
          nombre: draft.nombre,
          asistencia: draft.asistencia,
          personas: draft.personas,
          mensaje: draft.mensaje,
          empresa: draft.empresa,
        },
      })
      rememberThanks(payload)
      await navigateTo('/gracias')
    } catch {
      formError.value = 'Revisa el nombre, la asistencia y el número de personas.'
    } finally {
      sending.value = false
    }
  }

  return {
    doc,
    loadError,
    formError,
    sending,
    thanks,
    draft,
    rememberThanks,
    restoreThanks,
    submitRsvp,
  }
})
