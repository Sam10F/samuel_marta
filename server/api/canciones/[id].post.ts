import { SongStoreError, voteSong } from '../../utils/songs'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') || ''
  try {
    const songs = await voteSong(id)
    if (!songs) throw new SongStoreError(404, 'Esa canción no está en la lista.')
    return songs
  } catch (error) {
    if (error instanceof SongStoreError) {
      throw createError({ statusCode: error.statusCode, message: error.message })
    }
    console.error(error instanceof Error ? error.message : 'No se pudo registrar el voto.')
    throw createError({
      statusCode: 503,
      message: 'Ahora no podemos guardar la lista de canciones.',
    })
  }
})
