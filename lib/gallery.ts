import { supabase } from '@/lib/supabase'

// Camera roll photos. The image files live in the `photos` storage bucket,
// and the `resources` table holds each photo's title, album and file path.
const BUCKET = 'photos'

export type GalleryPhoto = {
  id: string
  title: string
  // the album name
  category: string
  description: string | null
  // file name inside the photos bucket
  url: string
}

export type Album = { name: string; photos: GalleryPhoto[] }

/** Load every photo, newest first. */
export async function loadPhotos(): Promise<{ photos: GalleryPhoto[]; error?: string }> {
  const { data, error } = await supabase
    .from('resources')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return { photos: [], error: error.message }

  const photos: GalleryPhoto[] = []
  for (const row of data) {
    if (!row.url) continue // no file, so there's nothing to show
    photos.push({ ...row, title: row.title || 'untitled', category: row.category || 'other' })
  }
  return { photos }
}

/** Group photos by album. The album with the newest photo comes first. */
export function groupByAlbum(photos: GalleryPhoto[]): Album[] {
  const albums: Album[] = []
  for (const photo of photos) {
    const album = albums.find((a) => a.name === photo.category)
    if (album) album.photos.push(photo)
    else albums.push({ name: photo.category, photos: [photo] })
  }
  return albums
}

/** If the album already exists with different capitals, use the existing name. */
export function matchAlbumName(typed: string, albums: Album[]): string {
  const name = typed.trim()
  const existing = albums.find((a) => a.name.toLowerCase() === name.toLowerCase())
  return existing ? existing.name : name
}

/** Turn a stored file path into an image URL. */
export function galleryUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** Upload a photo, then save its details. Check the file with validatePhoto() first. */
export async function uploadPhoto(
  file: File,
  details: { title: string; category: string; description: string }
): Promise<{ error?: string }> {
  const extension = file.type.replace('image/', '') // jpeg, png or webp
  const path = `${crypto.randomUUID()}.${extension}`

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type })
  if (uploadError) return { error: uploadError.message }

  const { error } = await supabase.from('resources').insert({ ...details, url: path })
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]) // don't leave the file behind
    return { error: error.message }
  }
  return {}
}

/** Delete a photo's details, then its file. */
export async function deletePhoto(photo: GalleryPhoto): Promise<{ error?: string }> {
  // .select() returns the deleted row. No rows means Supabase blocked it.
  const { data, error } = await supabase.from('resources').delete().eq('id', photo.id).select('id')
  if (error || !data?.length) {
    return { error: error?.message ?? 'You do not have permission to delete this photo.' }
  }
  await supabase.storage.from(BUCKET).remove([photo.url])
  return {}
}
