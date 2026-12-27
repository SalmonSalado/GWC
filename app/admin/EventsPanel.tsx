'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { TbPencil, TbPlus, TbTrash } from 'react-icons/tb'
import FormField from './FormField'
import {
  deleteEvent, formatEventDate, loadEvents, removeEventPhoto, replaceEventPhoto, saveEvent, splitEvents,
  type ChapterEvent,
} from '@/lib/events'
import { validatePhoto } from '@/lib/eboardPhotos'
import { galleryUrl } from '@/lib/gallery'

// These match the limits in the events table
const MAX_TITLE = 120
const MAX_LOCATION = 120
const MAX_DESCRIPTION = 600

const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'

// The events section of /admin
export default function EventsPanel() {
  const [events, setEvents] = useState<ChapterEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  // the event being edited; null means the form adds a new one
  const [editing, setEditing] = useState<ChapterEvent | null>(null)
  const [title, setTitle] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [link, setLink] = useState('')
  const [removePhoto, setRemovePhoto] = useState(false)
  const photoRef = useRef<HTMLInputElement>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  async function refresh() {
    const result = await loadEvents()
    setEvents(result.events)
    setListError(result.error ?? '')
    setLoading(false)
  }

  useEffect(() => {
    async function start() {
      await refresh()
    }
    start()
  }, [])

  function clearPhotoChoice() {
    setRemovePhoto(false)
    if (photoRef.current) photoRef.current.value = ''
  }

  function openNewForm() {
    setEditing(null)
    setTitle(''); setStartsAt(''); setLocation(''); setDescription(''); setLink('')
    clearPhotoChoice()
    setFormError('')
    setFormOpen(true)
  }

  function openEditForm(event: ChapterEvent) {
    setEditing(event)
    setTitle(event.title)
    setStartsAt(event.starts_at.slice(0, 16)) // the date box doesn't use seconds
    setLocation(event.location ?? '')
    setDescription(event.description ?? '')
    setLink(event.link ?? '')
    clearPhotoChoice()
    setFormError('')
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeForm() {
    setEditing(null)
    clearPhotoChoice()
    setFormError('')
    setFormOpen(false)
  }

  async function save() {
    setFormError('')
    const cleanTitle = title.trim()
    const cleanLink = link.trim()
    const file = photoRef.current?.files?.[0]
    if (!cleanTitle || !startsAt) { setFormError('title and date are required.'); return }
    if (cleanLink && !/^https?:\/\//.test(cleanLink)) {
      setFormError('the sign-up link must start with https://')
      return
    }
    const photoProblem = file ? validatePhoto(file) : null
    if (photoProblem) { setFormError(photoProblem); return }

    setSaving(true)
    // Save the event first, because a new event needs an id before the photo
    const { event: saved, error } = await saveEvent({
      title: cleanTitle,
      starts_at: startsAt,
      location: location.trim() || null,
      description: description.trim() || null,
      link: cleanLink || null,
    }, editing?.id)
    if (error || !saved) {
      setFormError(`couldn't save: ${error}`)
      setSaving(false)
      return
    }

    let photoError: string | undefined
    if (file) {
      const result = await replaceEventPhoto(saved, file)
      photoError = result.error
    } else if (removePhoto) {
      const result = await removeEventPhoto(saved)
      photoError = result.error
    }
    setSaving(false)
    refresh()

    if (photoError) {
      // Keep the form open on the saved event, so trying again won't add it twice
      setEditing(saved)
      setFormError(`saved ${saved.title}, but the photo didn't change: ${photoError} save again to retry.`)
      return
    }
    closeForm()
  }

  async function remove(event: ChapterEvent) {
    if (!confirm(`Delete ${event.title}?`)) return
    const { error } = await deleteEvent(event.id)
    if (error) { alert(error); return }
    if (editing?.id === event.id) closeForm()
    refresh()
  }

  function renderList(heading: string, list: ChapterEvent[]) {
    if (list.length === 0) return null
    return (
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 14, marginBottom: 6 }}>{heading} ({list.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((event) => (
            <div className="row" key={event.id}>
              <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                <div style={{ fontSize: 14 }}>{event.title}</div>
                <div className="hint">{formatEventDate(event.starts_at)}</div>
              </div>
              <button className="pxbtn" disabled={saving} onClick={() => openEditForm(event)}><TbPencil size={13} /> edit</button>
              <button className="pxbtn" disabled={saving} onClick={() => remove(event)}><TbTrash size={13} color="#df5f3b" /> delete</button>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const { upcoming, past } = splitEvents(events)

  return (
    <section>
      <div className="sect-head">
        <span className="sect-title">events /</span>
        <button className="pxbtn pink" disabled={saving} onClick={openNewForm}><TbPlus size={13} /> new</button>
      </div>

      {formOpen && (
        <div className="addform">
          <div style={{ fontSize: 14 }}>{editing ? `editing ${editing.title}` : 'new event'}</div>
          <FormField label="title (required)">
            <input className="field" maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <FormField label="date and time (required)">
            <input className="field" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </FormField>
          <FormField label="location (optional)">
            <input className="field" maxLength={MAX_LOCATION} value={location} onChange={(e) => setLocation(e.target.value)} />
          </FormField>
          <FormField label={`description (optional), up to ${MAX_DESCRIPTION} characters`}>
            <textarea className="field" maxLength={MAX_DESCRIPTION} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <FormField label="sign-up link (optional), starting with https://">
            <input className="field" type="url" value={link} onChange={(e) => setLink(e.target.value)} />
          </FormField>
          {editing?.photo_path && (
            <div>
              <div className="hint" style={{ marginBottom: 4 }}>current photo</div>
              <Image
                src={galleryUrl(editing.photo_path)}
                alt={`Current photo for ${editing.title}`}
                width={160}
                height={160}
                style={{ objectFit: 'contain' }}
              />
              <label className="hint" style={{ display: 'block', marginTop: 4 }}>
                <input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} />{' '}
                remove this photo when I save
              </label>
            </div>
          )}
          <FormField label={`${editing?.photo_path ? 'replace photo' : 'photo'} (optional): JPG, PNG or WebP, up to 5 MB`}>
            <input ref={photoRef} type="file" accept={PHOTO_ACCEPT} />
          </FormField>
          {formError && <div className="err">{formError}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="pxbtn pink" disabled={saving} onClick={save}>{saving ? 'saving…' : editing ? 'save changes' : 'add event'}</button>
            <button className="pxbtn" disabled={saving} onClick={closeForm}>cancel</button>
          </div>
        </div>
      )}

      {loading && <div className="hint">loading…</div>}
      {listError && <div className="err">{listError}</div>}
      {!loading && !listError && events.length === 0 && <div className="hint">No events yet.</div>}
      {renderList('upcoming', upcoming)}
      {renderList('past', past)}
    </section>
  )
}
