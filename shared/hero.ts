import type { SectionImage, WeddingDocument } from './types'

export function heroPhotos(doc: WeddingDocument | null): SectionImage[] {
  if (!doc) return []
  const photos = doc.sections
    .filter((section) => section.role === 'photos')
    .flatMap((section) => section.images)
  if (photos.length) return photos
  if (doc.coverUrl) return [{ src: doc.coverUrl, alt: doc.title || 'Foto' }]
  return []
}
