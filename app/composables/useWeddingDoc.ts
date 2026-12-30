import type { WeddingDocument } from '../../shared/types'

export async function useWeddingDoc() {
  const store = useWeddingStore()
  const { data, error } = await useAsyncData('wedding', () =>
    $fetch<WeddingDocument>('/api/wedding'),
  )
  if (data.value) store.doc = data.value
  if (error.value) {
    store.loadError = 'Ahora no podemos mostrar la invitación. Prueba de nuevo en unos minutos.'
  } else if (data.value) store.loadError = ''
  return {
    doc: computed(() => store.doc),
    loadError: computed(() => store.loadError),
  }
}
