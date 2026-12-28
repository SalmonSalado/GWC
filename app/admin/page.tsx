'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  TbFolder, TbHome, TbCamera, TbPlus, TbTrash, TbPencil,
  TbCalendar, TbNews, TbUpload, TbLock, TbBan, TbGridDots, TbWifi, TbArrowLeft, TbArrowUp, TbArrowDown,
} from 'react-icons/tb'
import BlogPanel from './BlogPanel'
import EventsPanel from './EventsPanel'
import FormField from './FormField'
import { authLink, supabase } from '@/lib/supabase'
import { saveMemberOrder, type EboardMember } from '@/lib/eboard'
import { deleteMember, photoUrl, replacePhoto, validatePhoto } from '@/lib/eboardPhotos'
import {
  deletePhoto, galleryUrl, groupByAlbum, loadPhotos, matchAlbumName, uploadPhoto, type GalleryPhoto,
} from '@/lib/gallery'

const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_BIO = 600
const MIN_PASSWORD = 8

function initials(name: string | null) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
}

export default function AdminPage() {
  const [phase, setPhase] = useState<'checking' | 'login' | 'password' | 'denied' | 'admin'>('checking')
  const [who, setWho] = useState('')

  // login form
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [loginErr, setLoginErr] = useState(
    authLink.error ? 'this link expired or was already used. ask for a new one.' : ''
  )
  const [loginBusy, setLoginBusy] = useState(false)

  // set-password form (people arriving from an invite or reset email)
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [passErr, setPassErr] = useState('')
  const [passBusy, setPassBusy] = useState(false)

  // tabs
  const [tab, setTab] = useState<'home' | 'eboard' | 'roll' | 'events' | 'blog'>('home')
  // true while the blog form has changes that aren't saved
  const [blogUnsaved, setBlogUnsaved] = useState(false)

  // eboard
  const [members, setMembers] = useState<EboardMember[]>([])
  const [ebLoading, setEbLoading] = useState(true)
  const [ebListErr, setEbListErr] = useState('')
  const [ebOpen, setEbOpen] = useState(false)
  // the member being edited; null means the form adds a new one
  const [editing, setEditing] = useState<EboardMember | null>(null)
  const [ebName, setEbName] = useState('')
  const [ebRole, setEbRole] = useState('')
  const [ebFact, setEbFact] = useState('')
  const [ebBio, setEbBio] = useState('')
  const [ebErr, setEbErr] = useState('')
  const [ebBusy, setEbBusy] = useState(false)
  // true while a new member order is saving
  const [moving, setMoving] = useState(false)
  const [moveErr, setMoveErr] = useState('')
  const ebPhotoRef = useRef<HTMLInputElement>(null)

  // camera_roll (saved in the resources table)
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [rsLoading, setRsLoading] = useState(true)
  const [rsListErr, setRsListErr] = useState('')
  const [rsTitle, setRsTitle] = useState('')
  const [rsAlbum, setRsAlbum] = useState('')
  const [rsDesc, setRsDesc] = useState('')
  const [rsErr, setRsErr] = useState('')
  const [rsBusy, setRsBusy] = useState(false)
  const rsFileRef = useRef<HTMLInputElement>(null)

  // clock
  const [clock, setClock] = useState('--:--')

  useEffect(() => {
    const t = () => {
      const d = new Date()
      setClock(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
    }
    t()
    const id = setInterval(t, 10000)
    return () => clearInterval(id)
  }, [])

  async function init() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setPhase('login'); return }
    const { data: adminRow } = await supabase
      .from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!adminRow) { setPhase('denied'); return }
    setWho(user.email ?? 'admin')
    setPhase('admin')
    loadEboard()
    loadResources()
  }

  async function signIn() {
    setLoginErr('')
    if (!email || !pass) { setLoginErr('enter email and password.'); return }
    setLoginBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass })
    setLoginBusy(false)
    if (error) { setLoginErr(error.message); return }
    init()
  }
  async function signOut() {
    if (blogUnsaved && !confirm('Your blog post has unsaved changes. Sign out without saving them?')) return
    await supabase.auth.signOut()
    setPhase('login')
  }
  async function savePassword() {
    setPassErr('')
    if (newPass.length < MIN_PASSWORD) { setPassErr(`use at least ${MIN_PASSWORD} characters.`); return }
    if (newPass !== confirmPass) { setPassErr("the passwords don't match."); return }
    setPassBusy(true)
    const { error } = await supabase.auth.updateUser({ password: newPass })
    setPassBusy(false)
    if (error) { setPassErr(error.message); return }
    setNewPass(''); setConfirmPass('')
    init()
  }

  /* ---------- eboard ---------- */
  async function loadEboard() {
    setEbLoading(true); setEbListErr('')
    const { data, error } = await supabase
      .from('eboard')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
    setEbLoading(false)
    if (error) { setEbListErr(error.message); return }
    setMembers((data ?? []) as EboardMember[])
  }
  function openNewForm() {
    setEditing(null)
    setEbName(''); setEbRole(''); setEbFact(''); setEbBio('')
    setEbErr('')
    setEbOpen(true)
  }
  function openEditForm(member: EboardMember) {
    setEditing(member)
    setEbName(member.name)
    setEbRole(member.role ?? '')
    setEbFact(member.fact ?? '')
    setEbBio(member.bio ?? '')
    setEbErr('')
    setEbOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function closeForm() {
    setEditing(null)
    setEbErr('')
    setEbOpen(false)
  }

  async function saveMember() {
    setEbErr('')
    const name = ebName.trim()
    const role = ebRole.trim()
    const file = ebPhotoRef.current?.files?.[0]
    if (!name || !role) { setEbErr('name and role are required.'); return }
    const photoProblem = file ? validatePhoto(file) : null
    if (photoProblem) { setEbErr(photoProblem); return }

    setEbBusy(true)

    // Save the text first, because a new member needs an id before the photo.
    // .select() returns the saved row. If Supabase blocks the change,
    // it returns no rows and no error, so check for both.
    const fields = { name, role, fact: ebFact.trim(), bio: ebBio.trim() || null }
    const { data, error } = editing
      ? await supabase.from('eboard').update(fields).eq('id', editing.id).select()
      : await supabase.from('eboard').insert(fields).select()
    if (error || !data?.length) {
      setEbErr(`couldn't save: ${error?.message ?? "you don't have permission."}`)
      setEbBusy(false)
      return
    }

    const saved = data[0] as EboardMember
    const photoResult = file ? await replacePhoto(saved.id, saved.photo_path, file) : {}
    setEbBusy(false)
    loadEboard()

    if (photoResult.error) {
      // Keep the form open on the saved member, so trying again won't add them twice
      setEditing(saved)
      setEbErr(`saved ${name}, but the photo didn't upload: ${photoResult.error} choose it again to retry.`)
      return
    }
    closeForm()
  }

  async function removeMember(member: EboardMember) {
    if (!confirm(`Delete ${member.name}?`)) return
    const { error } = await deleteMember(member.id, member.photo_path)
    if (error) { alert(error); return }
    if (editing?.id === member.id) closeForm()
    loadEboard()
  }

  // Move a member from one place in the list to another, then save the order
  async function moveMember(from: number, to: number) {
    const reordered = [...members]
    const [member] = reordered.splice(from, 1)
    reordered.splice(to, 0, member)

    setMoveErr('')
    setMoving(true)
    setMembers(reordered)
    const result = await saveMemberOrder(reordered)
    if (result.members) {
      setMembers(result.members)
    } else {
      setMoveErr(`couldn't save the order: ${result.error}`)
      await loadEboard() // show the order that was really saved
    }
    setMoving(false)
  }

  /* ---------- camera_roll ---------- */
  const albums = groupByAlbum(photos)

  async function loadResources() {
    setRsLoading(true); setRsListErr('')
    const result = await loadPhotos()
    setRsLoading(false)
    if (result.error) { setRsListErr(result.error); return }
    setPhotos(result.photos)
  }

  async function saveResource() {
    setRsErr('')
    const file = rsFileRef.current?.files?.[0]
    const title = rsTitle.trim()
    const album = matchAlbumName(rsAlbum, albums)
    if (!file) { setRsErr('choose a photo first.'); return }
    if (!title || !album) { setRsErr('title and album are required.'); return }
    const photoProblem = validatePhoto(file)
    if (photoProblem) { setRsErr(photoProblem); return }

    setRsBusy(true)
    const { error } = await uploadPhoto(file, { title, category: album, description: rsDesc.trim() })
    setRsBusy(false)
    if (error) { setRsErr(`couldn't upload: ${error}`); return }

    // Keep the album filled in, so adding several photos to it is quicker
    setRsTitle(''); setRsDesc(''); setRsAlbum(album)
    if (rsFileRef.current) rsFileRef.current.value = ''
    loadResources()
  }

  async function removeResource(photo: GalleryPhoto) {
    if (!confirm(`Delete ${photo.title}?`)) return
    const { error } = await deletePhoto(photo)
    if (error) { alert(error); return }
    loadResources()
  }

  // Check who's signed in when the page opens
  useEffect(() => {
    async function start() {
      // Invite and reset links sign the person in, then they choose a password
      if (authLink.setPassword) {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) { setWho(user.email ?? ''); setPhase('password'); return }
      }
      await init()
    }
    start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ============================ render ============================ */

  if (phase === 'checking') {
    return (
      <div className="gwc-admin">
        <main className="monitor"><div className="window"><div className="content"><div className="hint" style={{ padding: 20, textAlign: 'center' }}>loading…</div></div></div></main>
      </div>
    )
  }

  if (phase === 'login') {
    return (
      <div className="gwc-admin">
        <main className="monitor">
          <div className="window">
            <div className="titlebar"><TbLock color="#555" size={16} /><span style={{ fontSize: 15 }}>login.exe</span><div className="dots"><span className="dot y" /><span className="dot r" /></div></div>
            <div className="content">
              <div className="center" style={{ padding: '16px 0' }}>
                <div style={{ fontSize: 17, marginBottom: 14 }}>gwc_admin</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, textAlign: 'left' }}>
                  <FormField label="email">
                    <input className="field" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </FormField>
                  <FormField label="password">
                    <input className="field" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') signIn() }} />
                  </FormField>
                  {loginErr && <div className="err">{loginErr}</div>}
                  <button className="pxbtn pink" disabled={loginBusy} onClick={signIn}>{loginBusy ? 'signing in…' : 'sign in'}</button>
                </div>
                <div className="hint" style={{ marginTop: 12 }}>accounts are created in supabase; there is no public sign-up.</div>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (phase === 'password') {
    return (
      <div className="gwc-admin">
        <main className="monitor">
          <div className="window">
            <div className="titlebar"><TbLock color="#555" size={16} /><span style={{ fontSize: 15 }}>set_password</span><div className="dots"><span className="dot y" /><span className="dot r" /></div></div>
            <div className="content">
              <div className="center" style={{ padding: '16px 0' }}>
                <div style={{ fontSize: 17, marginBottom: 6 }}>choose a password</div>
                <div className="hint" style={{ marginBottom: 14 }}>for {who}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 9, textAlign: 'left' }}>
                  <FormField label={`new password (at least ${MIN_PASSWORD} characters)`}>
                    <input className="field" type="password" autoComplete="new-password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
                  </FormField>
                  <FormField label="type it again">
                    <input className="field" type="password" autoComplete="new-password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') savePassword() }} />
                  </FormField>
                  {passErr && <div className="err">{passErr}</div>}
                  <button className="pxbtn pink" disabled={passBusy} onClick={savePassword}>{passBusy ? 'saving…' : 'save password'}</button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (phase === 'denied') {
    return (
      <div className="gwc-admin">
        <main className="monitor">
          <div className="window">
            <div className="titlebar"><TbBan color="#555" size={16} /><span style={{ fontSize: 15 }}>access_denied</span><div className="dots"><span className="dot y" /><span className="dot r" /></div></div>
            <div className="content">
              <div className="center" style={{ padding: '16px 0' }}>
                <TbBan size={34} color="#df5f3b" />
                <div style={{ fontSize: 15, margin: '10px 0' }}>you&apos;re signed in, but not on the admins list.</div>
                <div className="hint" style={{ marginBottom: 12 }}>ask a board admin to add your user_id to the admins table.</div>
                <button className="pxbtn" onClick={signOut}>sign out</button>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // phase === 'admin'
  return (
    <div className="gwc-admin">
      <main className="monitor">
        <div className="window">
          <div className="titlebar">
            <TbFolder color="#b88a1e" size={17} /><span style={{ fontSize: 15 }}>gwc_admin</span>
            <div className="dots"><span className="dot y" /><span className="dot r" /></div>
          </div>
          <div className="toolbar">
            <span className="pxbtn" style={{ padding: '3px 9px', fontSize: 13 }}><TbArrowLeft size={13} /></span>
            <span style={{ fontSize: 13, color: '#555' }}>Address</span>
            <div className="addr">my_documents / gwc / admin</div>
          </div>

          <div className="body">
            <nav className="sidebar">
              <button className={`navf ${tab === 'home' ? 'on' : ''}`} onClick={() => setTab('home')}><TbHome color="#2b3a5c" size={16} />home</button>
              <button className={`navf ${tab === 'eboard' ? 'on' : ''}`} onClick={() => setTab('eboard')}><TbFolder color="#b88a1e" size={16} />eboard</button>
              <button className={`navf ${tab === 'roll' ? 'on' : ''}`} onClick={() => setTab('roll')}><TbCamera color="#d9589a" size={16} />camera_roll</button>
              <button className={`navf ${tab === 'events' ? 'on' : ''}`} onClick={() => setTab('events')}><TbCalendar color="#0f7f7a" size={16} />events</button>
              <button className={`navf ${tab === 'blog' ? 'on' : ''}`} onClick={() => setTab('blog')}><TbNews color="#33408f" size={16} />blog</button>
              <div className="signin">signed in as<br />{who}<br /><a onClick={signOut}>sign out</a></div>
            </nav>

            <div className="content">
              {/* HOME */}
              {tab === 'home' && (
                <section>
                  <div className="hint" style={{ marginBottom: 12 }}>click to open.</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(92px,1fr))', gap: 8 }}>
                    <div className="gitem" onClick={() => setTab('eboard')}><TbFolder size={30} color="#e3b94a" /><span>eboard</span></div>
                    <div className="gitem" onClick={() => setTab('roll')}><TbCamera size={30} color="#d9589a" /><span>camera_roll</span></div>
                    <div className="gitem" onClick={() => setTab('events')}><TbCalendar size={30} color="#0f7f7a" /><span>events</span></div>
                    <div className="gitem" onClick={() => setTab('blog')}><TbNews size={30} color="#33408f" /><span>blog</span></div>
                  </div>
                </section>
              )}

              {/* EBOARD */}
              {tab === 'eboard' && (
                <section>
                  <div className="sect-head">
                    <span className="sect-title">eboard /</span>
                    <button className="pxbtn pink" onClick={openNewForm}><TbPlus size={13} style={{ verticalAlign: -1 }} /> new</button>
                  </div>
                  {ebOpen && (
                    <div className="addform">
                      <div style={{ fontSize: 14 }}>{editing ? `editing ${editing.name}` : 'new member'}</div>
                      <FormField label="name (required)">
                        <input className="field" value={ebName} onChange={(e) => setEbName(e.target.value)} />
                      </FormField>
                      <FormField label="role (required), like President or Treasurer">
                        <input className="field" value={ebRole} onChange={(e) => setEbRole(e.target.value)} />
                      </FormField>
                      <FormField label="fun fact (optional)">
                        <input className="field" value={ebFact} onChange={(e) => setEbFact(e.target.value)} />
                      </FormField>
                      <FormField label={`bio (optional): major, year, what they do on the board. up to ${MAX_BIO} characters`}>
                        <textarea className="field" maxLength={MAX_BIO} value={ebBio} onChange={(e) => setEbBio(e.target.value)} />
                      </FormField>
                      <label className="hint">
                        {editing?.photo_path ? 'replace photo (optional)' : 'photo (optional)'}: JPG, PNG or WebP, up to 5 MB{' '}
                        {/* the key clears the chosen file when the form switches to another member */}
                        <input key={editing?.id ?? 'new'} ref={ebPhotoRef} type="file" accept={PHOTO_ACCEPT} />
                      </label>
                      {ebErr && <div className="err">{ebErr}</div>}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="pxbtn pink" disabled={ebBusy || moving} onClick={saveMember}>{ebBusy ? 'saving…' : editing ? 'save changes' : 'add member'}</button>
                        <button className="pxbtn" disabled={ebBusy} onClick={closeForm}>cancel</button>
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {moveErr && <div className="err">{moveErr}</div>}
                    {ebLoading && <div className="hint">loading…</div>}
                    {!ebLoading && ebListErr && <div className="err">{ebListErr}</div>}
                    {!ebLoading && !ebListErr && members.length === 0 && <div className="hint">No members yet.</div>}
                    {!ebLoading && !ebListErr && members.map((m, index) => {
                      const url = photoUrl(m.photo_path)
                      return (
                        <div className="row member-row" key={m.id}>
                          <div className="avatar">{url ? <Image src={url} alt="" width={34} height={34} /> : initials(m.name)}</div>
                          <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                            <div style={{ fontSize: 14 }}>{m.name}</div>
                            <div className="hint">{m.role}</div>
                          </div>
                          <div className="member-buttons">
                            <button className="pxbtn" aria-label={`Move ${m.name} up`} disabled={ebBusy || moving || index === 0} onClick={() => moveMember(index, index - 1)}><TbArrowUp size={13} /></button>
                            <button className="pxbtn" aria-label={`Move ${m.name} down`} disabled={ebBusy || moving || index === members.length - 1} onClick={() => moveMember(index, index + 1)}><TbArrowDown size={13} /></button>
                            <button className="pxbtn" disabled={ebBusy || moving} onClick={() => openEditForm(m)}><TbPencil size={13} /> edit</button>
                            <button className="pxbtn" disabled={ebBusy || moving} onClick={() => removeMember(m)}><TbTrash size={13} color="#df5f3b" /> delete</button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {tab === 'events' && <EventsPanel />}

              {/* BLOG: hidden instead of removed, so switching tabs doesn't lose unsaved writing */}
              <div hidden={tab !== 'blog'}>
                <BlogPanel onUnsavedChange={setBlogUnsaved} />
              </div>

              {/* CAMERA ROLL */}
              {tab === 'roll' && (
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <TbCamera color="#d9589a" size={19} /><span className="sect-title">camera_roll /</span>
                  </div>
                  <div className="addform">
                    <label className="hint">
                      photo (required): JPG, PNG or WebP, up to 5 MB{' '}
                      <input ref={rsFileRef} type="file" accept={PHOTO_ACCEPT} />
                    </label>
                    <FormField label="title (required), up to 120 characters">
                      <input className="field" maxLength={120} value={rsTitle} onChange={(e) => setRsTitle(e.target.value)} />
                    </FormField>
                    <FormField label="album (required): pick one or type a new name, like Fall Kickoff">
                      <input className="field" list="album-names" value={rsAlbum} onChange={(e) => setRsAlbum(e.target.value)} />
                    </FormField>
                    <datalist id="album-names">
                      {albums.map((album) => <option key={album.name} value={album.name} />)}
                    </datalist>
                    <FormField label="description (optional), up to 300 characters">
                      <textarea className="field" maxLength={300} value={rsDesc} onChange={(e) => setRsDesc(e.target.value)} />
                    </FormField>
                    {rsErr && <div className="err">{rsErr}</div>}
                    <button className="pxbtn pink" disabled={rsBusy} onClick={saveResource}><TbUpload size={13} /> {rsBusy ? 'uploading…' : 'upload'}</button>
                  </div>

                  {rsLoading && <div className="hint">loading…</div>}
                  {!rsLoading && rsListErr && <div className="err">{rsListErr}</div>}
                  {!rsLoading && !rsListErr && photos.length === 0 && <div className="hint">No photos yet.</div>}
                  {!rsLoading && !rsListErr && albums.map((album) => (
                    <div key={album.name} style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 14, marginBottom: 6 }}>{album.name} ({album.photos.length})</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 8 }}>
                        {album.photos.map((photo) => (
                          <div className="thumb" key={photo.id}>
                            <Image src={galleryUrl(photo.url)} alt={photo.title} title={photo.title} width={150} height={150} />
                            <button className="del" aria-label={`Delete ${photo.title}`} onClick={() => removeResource(photo)}>✕</button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </div>
          </div>
        </div>

        <div className="taskbar">
          <span className="pxbtn" style={{ borderColor: '#2f7d44', color: '#2f7d44', display: 'inline-flex', alignItems: 'center', gap: 6 }}><TbGridDots size={14} />Start</span>
          <span className="pxbtn" style={{ background: '#cfccc4', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}><TbFolder color="#b88a1e" size={14} />gwc_admin</span>
          <span className="clock"><TbWifi size={14} />{clock}</span>
        </div>
      </main>
    </div>
  )
}
