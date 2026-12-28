'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { TbBold, TbHeading, TbPencil, TbPlus, TbTrash } from 'react-icons/tb'
import FormField from './FormField'
import BlogPost from '@/components/apps/BlogPost'
import styles from '@/components/apps/Apps.module.css'
import {
  deletePost, formatPostDate, loadAllPosts, savePost, type Post, type PostDetails,
} from '@/lib/posts'

// These match the limits in the posts table
const MAX_TITLE = 120
const MAX_AUTHOR = 80
const MAX_BODY = 20000

type Props = {
  // Tells the admin page about unsaved changes, so signing out can ask first
  onUnsavedChange: (unsaved: boolean) => void
}

// The blog section of /admin
export default function BlogPanel({ onUnsavedChange }: Props) {
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  // the post being edited; null means the form adds a new one
  const [editing, setEditing] = useState<Post | null>(null)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [body, setBody] = useState('')
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [draftSaved, setDraftSaved] = useState(false)

  const isPublished = Boolean(editing?.published_at)

  // Spaces at the ends are removed when saving, so they don't count as changes
  const unsaved = formOpen && (
    title.trim() !== (editing?.title ?? '').trim() ||
    author.trim() !== (editing?.author ?? '').trim() ||
    body.trim() !== (editing?.body ?? '').trim()
  )

  async function refresh() {
    const result = await loadAllPosts()
    setPosts(result.posts)
    setListError(result.error ?? '')
    setLoading(false)
  }

  useEffect(() => {
    async function start() {
      await refresh()
    }
    start()
  }, [])

  useEffect(() => {
    onUnsavedChange(unsaved)
    return () => onUnsavedChange(false)
  }, [unsaved, onUnsavedChange])

  // The browser asks before reloading or closing the page
  useEffect(() => {
    if (!unsaved) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  /* ---------- opening and closing the form ---------- */

  function okToLeave() {
    return !unsaved || confirm('You have unsaved changes. Leave without saving them?')
  }

  function openNewForm() {
    if (!okToLeave()) return
    setEditing(null)
    setTitle(''); setAuthor(''); setBody('')
    setFormError('')
    setDraftSaved(false)
    setFormOpen(true)
  }

  function openEditForm(post: Post) {
    if (!okToLeave()) return
    setEditing(post)
    setTitle(post.title)
    setAuthor(post.author)
    setBody(post.body)
    setFormError('')
    setDraftSaved(false)
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function closeForm() {
    setEditing(null)
    setFormError('')
    setDraftSaved(false)
    setFormOpen(false)
  }

  /* ---------- bold and heading buttons ---------- */

  function changeBody(newBody: string, cursor: number) {
    // Update the text box right away, so the cursor can be placed in the new text
    flushSync(() => setBody(newBody))
    bodyRef.current?.focus()
    bodyRef.current?.setSelectionRange(cursor, cursor)
  }

  function addBold() {
    const box = bodyRef.current
    if (!box) return
    const before = body.slice(0, box.selectionStart)
    const selected = body.slice(box.selectionStart, box.selectionEnd)
    const after = body.slice(box.selectionEnd)

    if (!selected) {
      // Nothing selected: add the stars and put the cursor between them
      changeBody(`${before}****${after}`, before.length + 2)
      return
    }

    // Bold can't continue onto another line, so each line gets its own stars
    const boldLines = selected.split('\n').map((line) => (line.trim() ? `**${line}**` : line))
    const bold = boldLines.join('\n')
    changeBody(before + bold + after, before.length + bold.length)
  }

  function addHeading() {
    const box = bodyRef.current
    if (!box) return
    const cursor = box.selectionStart
    const lineStart = body.slice(0, cursor).lastIndexOf('\n') + 1
    const before = body.slice(0, lineStart)
    const after = body.slice(lineStart)

    if (after.startsWith('## ')) {
      box.focus() // it's already a heading
      return
    }
    changeBody(`${before}## ${after}`, cursor + 3)
  }

  /* ---------- saving and deleting ---------- */

  async function save(action: 'save' | 'publish' | 'unpublish') {
    setFormError('')
    setDraftSaved(false)
    const details: PostDetails = { title: title.trim(), author: author.trim(), body: body.trim() }
    if (!details.title || !details.author || !details.body) {
      setFormError('title, author and text are required.')
      return
    }
    // The bold and heading buttons can go past the text box's own limit
    if (details.body.length > MAX_BODY) {
      setFormError(`the text is ${details.body.length} characters. the limit is ${MAX_BODY}.`)
      return
    }
    // A plain save leaves the date out, so a published post keeps its original one
    if (action === 'publish') details.published_at = new Date().toISOString()
    if (action === 'unpublish') details.published_at = null

    setSaving(true)
    const { post: saved, error } = await savePost(details, editing?.id)
    if (error || !saved) {
      setFormError(`couldn't save: ${error}`)
      setSaving(false)
      return
    }

    // From here on the form edits the saved post, so saving again won't add a second one
    setEditing(saved)
    await refresh()
    setSaving(false)

    const keepWriting = action === 'save' && !isPublished
    if (keepWriting) setDraftSaved(true)
    else closeForm()
  }

  async function remove(post: Post) {
    if (!confirm(`Delete ${post.title}?`)) return
    const { error } = await deletePost(post.id)
    if (error) { alert(error); return }
    if (editing?.id === post.id) closeForm()
    refresh()
  }

  /* ---------- render ---------- */

  function renderList(heading: string, list: Post[]) {
    if (list.length === 0) return null
    return (
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 14, marginBottom: 6 }}>{heading} ({list.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((post) => (
            <div className="row member-row" key={post.id}>
              <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                <div style={{ fontSize: 14 }}>{post.title}</div>
                <div className="hint">
                  by {post.author}
                  {post.published_at && ` · ${formatPostDate(post.published_at)}`}
                </div>
              </div>
              <div className="member-buttons">
                <button className="pxbtn" disabled={saving} onClick={() => openEditForm(post)}><TbPencil size={13} /> edit</button>
                <button className="pxbtn" disabled={saving} onClick={() => remove(post)}><TbTrash size={13} color="#df5f3b" /> delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const drafts = posts.filter((post) => !post.published_at)
  const published = posts.filter((post) => post.published_at)

  return (
    <section>
      <div className="sect-head">
        <span className="sect-title">blog /</span>
        <button className="pxbtn pink" disabled={saving} onClick={openNewForm}><TbPlus size={13} /> new</button>
      </div>

      {formOpen && (
        <div className="addform">
          <div style={{ fontSize: 14 }}>{editing ? `editing ${editing.title}` : 'new post'}</div>
          <FormField label={`title (required), up to ${MAX_TITLE} characters`}>
            <input className="field" maxLength={MAX_TITLE} readOnly={saving} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <FormField label={`author (required), up to ${MAX_AUTHOR} characters`}>
            <input className="field" maxLength={MAX_AUTHOR} readOnly={saving} value={author} onChange={(e) => setAuthor(e.target.value)} />
          </FormField>

          {/* Not a FormField, because the buttons shouldn't be part of the label */}
          <label htmlFor="post-text" style={{ fontSize: 13 }}>text (required), up to {MAX_BODY} characters</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button className="pxbtn" disabled={saving} onClick={addBold}><TbBold size={13} /> bold</button>
            <button className="pxbtn" disabled={saving} onClick={addHeading}><TbHeading size={13} /> heading</button>
          </div>
          <textarea
            id="post-text"
            ref={bodyRef}
            className="field"
            style={{ minHeight: 240, fontFamily: 'var(--os-mono)' }}
            maxLength={MAX_BODY}
            readOnly={saving}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="hint">leave an empty line to start a new paragraph. links that start with https:// work by themselves.</div>

          {formError && <div className="err">{formError}</div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {isPublished ? (
              <>
                <button className="pxbtn pink" disabled={saving} onClick={() => save('save')}>save changes</button>
                <button className="pxbtn" disabled={saving} onClick={() => save('unpublish')}>unpublish</button>
              </>
            ) : (
              <>
                <button className="pxbtn" disabled={saving} onClick={() => save('save')}>save draft</button>
                <button className="pxbtn pink" disabled={saving} onClick={() => save('publish')}>publish</button>
              </>
            )}
            <button className="pxbtn" disabled={saving} onClick={() => { if (okToLeave()) closeForm() }}>close</button>
            <span className="hint" role="status">
              {saving && 'saving…'}
              {!saving && draftSaved && !unsaved && 'saved'}
            </span>
          </div>

          <div style={{ fontSize: 13 }}>preview</div>
          <div className={styles.postPreview}>
            <BlogPost
              title={title.trim() || 'Untitled'}
              author={author.trim() || '…'}
              body={body}
              publishedAt={editing?.published_at ?? null}
            />
          </div>
        </div>
      )}

      {loading && <div className="hint">loading…</div>}
      {listError && <div className="err">{listError}</div>}
      {!loading && !listError && posts.length === 0 && <div className="hint">No posts yet.</div>}
      {renderList('drafts', drafts)}
      {renderList('published', published)}
    </section>
  )
}
