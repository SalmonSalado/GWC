import { supabase } from '@/lib/supabase'

export type ChapterEvent = {
  id: string
  title: string
  // Newark date and time with no time zone, like "2027-02-03T18:00:00"
  starts_at: string
  location: string | null
  description: string | null
  link: string | null
}

export type EventDetails = Omit<ChapterEvent, 'id'>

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

/** Add an event, or update one when an id is given. */
export async function saveEvent(details: EventDetails, id?: string): Promise<{ error?: string }> {
  // .select() returns the saved row. No rows means Supabase blocked the change.
  const { data, error } = id
    ? await supabase.from('events').update(details).eq('id', id).select('id')
    : await supabase.from('events').insert(details).select('id')
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "it was deleted, or you don't have permission." }
  return {}
}

export async function deleteEvent(id: string): Promise<{ error?: string }> {
  const { data, error } = await supabase.from('events').delete().eq('id', id).select('id')
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "It was already deleted, or you don't have permission." }
  return {}
}
