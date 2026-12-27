import { supabase } from '@/lib/supabase'

// Event photos live in the `photos` storage bucket, inside the events folder
const BUCKET = 'photos'

export type ChapterEvent = {
  id: string
  title: string
  // Newark date and time with no time zone, like "2027-02-03T18:00:00"
  starts_at: string
  location: string | null
  description: string | null
  link: string | null
  // file path inside the photos bucket
  photo_path: string | null
}

// The photo is saved separately, with replaceEventPhoto() and removeEventPhoto()
export type EventDetails = Omit<ChapterEvent, 'id' | 'photo_path'>

/** Today's date in Newark, like "2027-02-03". */
function todayInNewark(): string {
  // The Canadian format happens to be year-month-day
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
}

/** An event stays upcoming until its day is over. */
export function isPast(event: ChapterEvent): boolean {
  const eventDay = event.starts_at.slice(0, 10)
  return eventDay < todayInNewark()
}

/** Split events into upcoming (soonest first) and past (latest first). */
export function splitEvents(events: ChapterEvent[]) {
  return {
    upcoming: events.filter((event) => !isPast(event)),
    past: events.filter(isPast).reverse(),
  }
}

/** "2027-02-03T18:00:00" → "Wed, Feb 3, 2027, 6:00 PM" */
export function formatEventDate(startsAt: string): string {
  // Read and print it as UTC, so the time never shifts with the visitor's time zone
  return new Date(`${startsAt}Z`).toLocaleString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Load every event, earliest first. */
export async function loadEvents(): Promise<{ events: ChapterEvent[]; error?: string }> {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .order('starts_at', { ascending: true })
  if (error) return { events: [], error: error.message }
  return { events: data as ChapterEvent[] }
}

/** Add an event, or update one when an id is given. Returns the saved event. */
export async function saveEvent(
  details: EventDetails,
  id?: string
): Promise<{ event?: ChapterEvent; error?: string }> {
  // .select() returns the saved row. No rows means Supabase blocked the change.
  const { data, error } = id
    ? await supabase.from('events').update(details).eq('id', id).select()
    : await supabase.from('events').insert(details).select()
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "it was deleted, or you don't have permission." }
  return { event: data[0] as ChapterEvent }
}

/** Save the photo path on an event, or clear it with null. */
async function savePhotoPath(eventId: string, path: string | null): Promise<{ error?: string }> {
  const { data, error } = await supabase
    .from('events')
    .update({ photo_path: path })
    .eq('id', eventId)
    .select('id')
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "the event was deleted, or you don't have permission." }
  return {}
}

/**
 * Add or replace an event's photo. Check the file with validatePhoto() first.
 * The old file is deleted last, so a failed upload never leaves a broken photo.
 */
export async function replaceEventPhoto(event: ChapterEvent, file: File): Promise<{ error?: string }> {
  const extension = file.type.replace('image/', '') // jpeg, png or webp
  const path = `events/${crypto.randomUUID()}.${extension}`

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type })
  if (uploadError) return { error: uploadError.message }

  const { error } = await savePhotoPath(event.id, path)
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]) // don't leave the new file behind
    return { error }
  }

  // If this fails, it only leaves an unused file
  if (event.photo_path) await supabase.storage.from(BUCKET).remove([event.photo_path])
  return {}
}

/** Take the photo off an event, then delete its file. */
export async function removeEventPhoto(event: ChapterEvent): Promise<{ error?: string }> {
  if (!event.photo_path) return {}
  const { error } = await savePhotoPath(event.id, null)
  if (error) return { error }
  await supabase.storage.from(BUCKET).remove([event.photo_path])
  return {}
}

/** Delete an event, then its photo. */
export async function deleteEvent(id: string): Promise<{ error?: string }> {
  const { data, error } = await supabase.from('events').delete().eq('id', id).select('photo_path')
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "It was already deleted, or you don't have permission." }
  const photoPath = data[0].photo_path
  if (photoPath) await supabase.storage.from(BUCKET).remove([photoPath])
  return {}
}
