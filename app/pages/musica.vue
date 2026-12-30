<script setup lang="ts">
import { displayNames } from '../../shared/names'
import type { Song } from '../../shared/songs'

const { doc, loadError } = await useWeddingDoc()
const playlist = usePlaylistStore()
const names = computed(() => (doc.value ? displayNames(doc.value) : []))
const artista = ref('')
const cancion = ref('')
const { data, error } = await useAsyncData('canciones', () => $fetch<Song[]>('/api/canciones'))
if (data.value) playlist.replace(data.value)
const listError = computed(() =>
  error.value ? 'Ahora no podemos mostrar la lista de canciones.' : playlist.error,
)

async function onSubmit() {
  const saved = await playlist.add(artista.value, cancion.value)
  if (!saved) return
  artista.value = ''
  cancion.value = ''
}

function voteLabel(count: number) {
  return count === 1 ? 'voto' : 'votos'
}

useSeoMeta({
  title: () => (doc.value?.title ? `Música · ${doc.value.title}` : 'Música'),
  description: 'Sugerid canciones y votad las que ya están en la lista.',
})
</script>

<template>
  <div>
    <a class="skip" href="#contenido">Ir al contenido</a>
    <InvitationMissing v-if="loadError" :message="loadError" />
    <div v-else-if="doc" class="frame">
      <header class="band">
        <div class="band-inner">
          <SiteHeader current="musica" :names="names" />
        </div>
      </header>
      <main id="contenido" class="music">
        <div class="music-title">
          <LineOrnament />
          <h1>Hagamos juntos la playlist perfecta!!!</h1>
          <LineOrnament />
        </div>
        <p class="music-lead">
          Queremos que nuestra boda sea la mejor fiesta posible para todos. Por eso os invitamos a
          que propongáis canciones que os gustaría escuchar y al mismo tiempo votéis las canciones
          ya propuestas.
        </p>
        <form class="music-form" @submit.prevent="onSubmit">
          <label>
            <span class="sr-only">Artista</span>
            <input
              v-model="artista"
              name="artista"
              placeholder="Artista"
              maxlength="120"
              required
            />
          </label>
          <label>
            <span class="sr-only">Canción</span>
            <input
              v-model="cancion"
              name="cancion"
              placeholder="Canción"
              maxlength="160"
              required
            />
          </label>
          <UButton type="submit" color="neutral" class="add-song" :disabled="playlist.sending">
            Añadir canción
          </UButton>
          <p v-if="listError" class="music-error" role="alert">{{ listError }}</p>
        </form>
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
              :disabled="playlist.voting === song.id"
              @click="playlist.vote(song.id)"
            >
              +
            </UButton>
          </li>
        </ol>
      </main>
    </div>
  </div>
</template>
