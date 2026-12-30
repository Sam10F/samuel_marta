<script setup lang="ts">
import type { Song } from '../../shared/songs'

const playlist = usePlaylistStore()
const artista = ref('')
const cancion = ref('')
const artistaError = ref('')
const cancionError = ref('')
const submitError = ref('')
const voteErrorFor = ref('')
const { data, error } = await useAsyncData('canciones', () => $fetch<Song[]>('/api/canciones'))
if (data.value) playlist.replace(data.value)
const loadErrorMessage = computed(() =>
  error.value ? 'Ahora no podemos mostrar la lista de canciones.' : '',
)

function describedBy(fieldError: string, fieldId: string) {
  return [fieldError ? fieldId : '', submitError.value ? 'musica-error' : '']
    .filter(Boolean)
    .join(' ')
}

const artistaDescribedBy = computed(() => describedBy(artistaError.value, 'artista-error'))
const cancionDescribedBy = computed(() => describedBy(cancionError.value, 'cancion-error'))

async function focusInvalid() {
  await nextTick()
  const invalid = document.querySelector<HTMLElement>('.music-form [aria-invalid="true"]')
  invalid?.focus()
}

async function onSubmit() {
  artistaError.value = artista.value.trim() ? '' : 'Escribe el artista.'
  cancionError.value = cancion.value.trim() ? '' : 'Escribe la canción.'
  submitError.value = ''
  voteErrorFor.value = ''
  if (artistaError.value || cancionError.value) {
    await focusInvalid()
    return
  }
  const saved = await playlist.add(artista.value, cancion.value)
  if (!saved) {
    submitError.value = playlist.error
    await nextTick()
    document.getElementById('artista')?.focus()
    return
  }
  artista.value = ''
  cancion.value = ''
}

async function onVote(id: string) {
  voteErrorFor.value = ''
  submitError.value = ''
  await playlist.vote(id)
  if (playlist.error) voteErrorFor.value = id
}

function voteLabel(count: number) {
  return count === 1 ? 'voto' : 'votos'
}
</script>

<template>
  <section id="musica" class="music page-section" aria-labelledby="musica-title">
    <div class="music-title">
      <LineOrnament />
      <h2 id="musica-title">Hagamos juntos la playlist perfecta!!!</h2>
      <LineOrnament />
    </div>
    <p class="music-lead">
      Queremos que nuestra boda sea la mejor fiesta posible para todos. Por eso os invitamos a que
      propongáis canciones que os gustaría escuchar y al mismo tiempo votéis las canciones ya
      propuestas.
    </p>
    <form class="music-form" novalidate @submit.prevent="onSubmit">
      <label for="artista">
        <span class="sr-only">Artista</span>
        <input
          id="artista"
          v-model="artista"
          name="artista"
          placeholder="Artista"
          maxlength="120"
          required
          :aria-invalid="artistaError || submitError ? 'true' : undefined"
          :aria-describedby="artistaDescribedBy || undefined"
        />
      </label>
      <p v-if="artistaError" id="artista-error" class="field-error" role="alert">
        {{ artistaError }}
      </p>
      <label for="cancion">
        <span class="sr-only">Canción</span>
        <input
          id="cancion"
          v-model="cancion"
          name="cancion"
          placeholder="Canción"
          maxlength="160"
          required
          :aria-invalid="cancionError || submitError ? 'true' : undefined"
          :aria-describedby="cancionDescribedBy || undefined"
        />
      </label>
      <p v-if="cancionError" id="cancion-error" class="field-error" role="alert">
        {{ cancionError }}
      </p>
      <UButton type="submit" color="neutral" class="add-song" :disabled="playlist.sending">
        Añadir canción
      </UButton>
      <p v-if="submitError" id="musica-error" class="music-error" role="alert">
        {{ submitError }}
      </p>
    </form>
    <p v-if="loadErrorMessage" class="music-error" role="alert">{{ loadErrorMessage }}</p>
    <p class="music-so-far">Esta es la lista de canciones hasta el momento:</p>
    <p v-if="!playlist.songs.length" class="music-empty">Todavía no hay canciones.</p>
    <ol class="songs">
      <li v-for="song in playlist.songs" :key="song.id" class="song">
        <span class="song-artist">{{ song.artista }}</span>
        <span class="song-title">{{ song.cancion }}</span>
        <span class="song-votes">{{ song.votos }}</span>
        <span class="song-votes-label">{{ voteLabel(song.votos) }}</span>
        <UButton
          class="vote"
          color="neutral"
          :aria-label="`Sumar un voto a ${song.cancion} de ${song.artista}`"
          :aria-invalid="voteErrorFor === song.id ? 'true' : undefined"
          :aria-describedby="voteErrorFor === song.id ? 'voto-error' : undefined"
          :disabled="playlist.voting === song.id"
          @click="onVote(song.id)"
        >
          +
        </UButton>
      </li>
    </ol>
    <p v-if="voteErrorFor && playlist.error" id="voto-error" class="music-error" role="alert">
      {{ playlist.error }}
    </p>
  </section>
</template>
