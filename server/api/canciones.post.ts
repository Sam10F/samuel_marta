import { addSong, SongStoreError } from '../utils/songs'

export default defineEventHandler(async (event) => {
  try {
    return await addSong(await readBody(event))
  } catch (error) {
    if (error instanceof SongStoreError) {
      throw createError({ statusCode: error.statusCode, message: error.message })
    }
    console.error(error instanceof Error ? error.message : 'No se pudo guardar la canción.')
    throw createError({
      statusCode: 503,
      message: 'Ahora no podemos guardar la lista de canciones.',
    })
  }
})
