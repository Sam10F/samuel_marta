import { defineStore } from 'pinia'
import type { Song } from '../../shared/songs'

export const usePlaylistStore = defineStore('playlist', () => {
  const songs = ref<Song[]>([])
  const error = ref('')
  const sending = ref(false)
  const voting = ref('')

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
    error.value = ''
    voting.value = id
    try {
      songs.value = await $fetch<Song[]>(`/api/canciones/${encodeURIComponent(id)}`, {
        method: 'POST',
      })
    } catch {
      error.value = 'No se ha podido registrar el voto. Prueba de nuevo.'
    } finally {
      voting.value = ''
    }
  }

  return { songs, error, sending, voting, replace, add, vote }
})
