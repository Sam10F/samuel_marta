import { defineStore } from 'pinia'
import type { Song } from '../../shared/songs'

export const usePlaylistStore = defineStore('playlist', () => {
  const songs = ref<Song[]>([])
  const error = ref('')
  const sending = ref(false)
  const voting = ref<string[]>([])

  function replace(next: Song[]) {
    songs.value = next
  }

  async function add(artista: string, cancion: string) {
    error.value = ''
    sending.value = true
    try {
      songs.value = await $fetch<Song[]>('/api/canciones', {
        method: 'POST',
        body: { artista, cancion },
      })
      return true
    } catch {
      error.value = 'No se ha podido añadir la canción. Prueba de nuevo.'
      return false
    } finally {
      sending.value = false
    }
  }

  async function vote(id: string) {
    if (voting.value.includes(id)) return false
    error.value = ''
    voting.value = [...voting.value, id]
    try {
      songs.value = await $fetch<Song[]>(`/api/canciones/${encodeURIComponent(id)}`, {
        method: 'POST',
      })
      return true
    } catch {
      error.value = 'No se ha podido registrar el voto. Prueba de nuevo.'
      return false
    } finally {
      voting.value = voting.value.filter((item) => item !== id)
    }
  }

  return { songs, error, sending, voting, replace, add, vote }
})
