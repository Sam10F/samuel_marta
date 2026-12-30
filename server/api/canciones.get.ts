import { listSongs, SongStoreError } from '../utils/songs'

export default defineEventHandler(async () => {
  try {
    return await listSongs()
  } catch (error) {
    if (error instanceof SongStoreError) {
      throw createError({ statusCode: error.statusCode, message: error.message })
    }
    console.error(error instanceof Error ? error.message : 'No se pudo leer la lista de canciones.')
    throw createError({
      statusCode: 503,
      message: 'Ahora no podemos mostrar la lista de canciones.',
    })
  }
})
