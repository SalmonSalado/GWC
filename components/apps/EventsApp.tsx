'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import styles from './Apps.module.css'
import explorer from './Explorer.module.css'
import ExternalButton from './ExternalButton'
import { CalendarIcon } from '../os/icons'
import { formatEventDate, loadEvents, splitEvents, type ChapterEvent } from '@/lib/events'
import { galleryUrl } from '@/lib/gallery'

export default function EventsApp() {
  const [events, setEvents] = useState<ChapterEvent[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadEvents().then((result) => {
      if (cancelled) return
      setEvents(result.events)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => { cancelled = true }
  }, [attempt])

  function retry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  if (status === 'loading') {
    return <div className={styles.pane}><p>Loading events…</p></div>
  }

  if (status === 'error') {
    return (
      <div className={styles.pane}>
        <p>The events couldn&apos;t be loaded. Check your connection and try again.</p>
        <button type="button" className={explorer.retry} onClick={retry}>Try again</button>
      </div>
    )
  }

  if (events.length === 0) {
    return (
      <div className={styles.pane}>
        <div className={styles.empty}>
          <CalendarIcon size={64} />
          <p>No events yet. Check back soon.</p>
        </div>
      </div>
    )
  }

  const { upcoming, past } = splitEvents(events)

  return (
    <div className={styles.pane}>
      <h3>Upcoming</h3>
      {upcoming.length === 0 && <p>Nothing scheduled right now. Check back soon.</p>}
      {upcoming.map((event) => <EventCard key={event.id} event={event} showLink />)}

      {past.length > 0 && (
        <section className={styles.pastEvents}>
          <h3>Past</h3>
          {past.map((event) => <EventCard key={event.id} event={event} />)}
        </section>
      )}
    </div>
  )
}

// Past events leave out the sign-up link
function EventCard({ event, showLink = false }: { event: ChapterEvent; showLink?: boolean }) {
  return (
    <article className={styles.event}>
      <h4>{event.title}</h4>
      <p className={styles.eventWhen}>{formatEventDate(event.starts_at)}</p>
      {event.location && <p>{event.location}</p>}
      {event.description && <p className={styles.eventText}>{event.description}</p>}
      {event.photo_path && (
        <Image
          className={styles.eventPhoto}
          src={galleryUrl(event.photo_path)}
          alt={`Photo for ${event.title}`}
          width={600}
          height={600}
        />
      )}
      {showLink && event.link && (
        <div className={styles.actions}>
          <ExternalButton href={event.link} missing="" primary>Sign up</ExternalButton>
        </div>
      )}
    </article>
  )
}
