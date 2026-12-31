<script setup lang="ts">
import { musicCopy } from '../../shared/presentation'
import type { Song } from '../../shared/songs'
import {
  parseVoteLocks,
  rememberVote,
  VOTE_LOCK_STORAGE_KEY,
  voteIsActive,
  type VoteLocks,
} from '../../shared/vote-lock'

const playlist = usePlaylistStore()
const { doc } = await useWeddingDoc()
const copy = computed(() => musicCopy(doc.value))
const songOpen = ref(false)
const artista = ref('')
const cancion = ref('')
const artistaError = ref('')
const cancionError = ref('')
const submitError = ref('')
const voteErrorFor = ref('')
const voteLocks = ref<VoteLocks>({})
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

async function focusDialog() {
  await nextTick()
  const field = document.getElementById('artista')
  if (field) {
    field.focus()
    return
  }
  document.querySelector<HTMLElement>('[role="dialog"]')?.focus()
}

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
  artistaError.value = ''
  cancionError.value = ''
  submitError.value = ''
  songOpen.value = false
}

function hasVoted(id: string) {
  return voteIsActive(voteLocks.value[id], new Date())
}

function readVoteLocks() {
  try {
    voteLocks.value = parseVoteLocks(localStorage.getItem(VOTE_LOCK_STORAGE_KEY))
  } catch {
    voteLocks.value = {}
  }
}

function saveVoteLocks(next: VoteLocks) {
  voteLocks.value = next
  try {
    localStorage.setItem(VOTE_LOCK_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // The vote is already saved. This visit still shows the tick.
  }
}

onMounted(readVoteLocks)

async function onVote(id: string) {
  if (hasVoted(id) || playlist.voting.includes(id)) return
  voteErrorFor.value = ''
  submitError.value = ''
  const saved = await playlist.vote(id)
  if (!saved) {
    if (playlist.error) voteErrorFor.value = id
    return
  }
  saveVoteLocks(rememberVote(voteLocks.value, id, new Date()))
}

function voteLabel(count: number) {
  return count === 1 ? 'voto' : 'votos'
}
</script>

<template>
  <section id="musica" class="music page-section" aria-labelledby="musica-title">
    <div class="music-title">
      <LineOrnament />
      <h2 id="musica-title">{{ copy.title }}</h2>
      <LineOrnament />
    </div>
    <p v-if="copy.description" class="music-lead">{{ copy.description }}</p>
    <UModal v-model:open="songOpen" title="Añadir canción" scrollable @after:enter="focusDialog">
      <UButton type="button" color="neutral" class="add-song">Añadir canción</UButton>
      <template #close="{ ui }">
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          aria-label="Cerrar"
          data-slot="close"
          :class="ui.close({ class: 'min-h-6 min-w-6' })"
        />
      </template>
      <template #body>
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
          <UButton
            type="submit"
            color="neutral"
            class="add-song-submit"
            :disabled="playlist.sending"
          >
            Añadir canción
          </UButton>
          <p v-if="submitError" id="musica-error" class="music-error" role="alert">
            {{ submitError }}
          </p>
        </form>
      </template>
    </UModal>
    <p v-if="loadErrorMessage" class="music-error" role="alert">{{ loadErrorMessage }}</p>
    <p id="musica-list-label" class="music-so-far">
      Esta es la lista de canciones hasta el momento:
    </p>
    <div class="song-scroll" role="region" tabindex="0" aria-labelledby="musica-list-label">
      <p v-if="!playlist.songs.length" class="music-empty">Todavía no hay canciones.</p>
      <ol class="songs">
        <li v-for="(song, index) in playlist.songs" :key="song.id" class="song">
          <span class="song-rank" aria-hidden="true">{{ index + 1 }}</span>
          <span class="song-artist">{{ song.artista }}</span>
          <span class="song-title">{{ song.cancion }}</span>
          <span class="song-votes">{{ song.votos }}</span>
          <span class="song-votes-label">{{ voteLabel(song.votos) }}</span>
          <span v-if="hasVoted(song.id)" class="voted">
            <svg class="voted-tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2.6"
                d="M4.5 12.5 9.2 17.2 19.5 6.8"
              />
            </svg>
            <span class="sr-only">Voto registrado</span>
          </span>
          <UButton
            v-else
            type="button"
            class="vote"
            color="neutral"
            :aria-label="`Sumar un voto a ${song.cancion} de ${song.artista}`"
            :aria-invalid="voteErrorFor === song.id ? 'true' : undefined"
            :aria-describedby="voteErrorFor === song.id ? 'voto-error' : undefined"
            :disabled="playlist.voting.includes(song.id)"
            @click="onVote(song.id)"
          >
            +
          </UButton>
        </li>
      </ol>
      <p v-if="voteErrorFor && playlist.error" id="voto-error" class="music-error" role="alert">
        {{ playlist.error }}
      </p>
    </div>
  </section>
</template>
