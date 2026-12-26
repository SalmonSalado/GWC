'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  TbFolder, TbHome, TbCamera, TbPlus, TbTrash,
  TbUpload, TbLock, TbBan, TbGridDots, TbWifi, TbArrowLeft,
} from 'react-icons/tb'
import { supabase } from '../../lib/supabase' // or: '@/lib/supabase'

/* Storage bucket names — must match the buckets in Supabase → Storage. */
const EBOARD_BUCKET = 'eboard-photos'
const PHOTO_BUCKET = 'photos'

type Member = {
  id: string
  name: string
  role: string | null
  fact: string | null
  bio: string | null
  photo_path: string | null
}
type Resource = {
  id: string
  title: string | null
  url: string | null
  category: string | null
  description: string | null
}

function publicUrl(bucket: string, path: string | null) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path // already a full URL
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}
function initials(name: string | null) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase()
}

export default function AdminPage() {
  const [phase, setPhase] = useState<'checking' | 'login' | 'denied' | 'admin'>('checking')
  const [who, setWho] = useState('')

  // login form
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [loginErr, setLoginErr] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)

  // tabs
  const [tab, setTab] = useState<'home' | 'eboard' | 'roll'>('home')

  // eboard
  const [members, setMembers] = useState<Member[]>([])
  const [ebLoading, setEbLoading] = useState(true)
  const [ebListErr, setEbListErr] = useState('')
  const [ebOpen, setEbOpen] = useState(false)
  const [ebName, setEbName] = useState('')
  const [ebRole, setEbRole] = useState('')
  const [ebFact, setEbFact] = useState('')
  const [ebBio, setEbBio] = useState('')
  const [ebErr, setEbErr] = useState('')
  const [ebBusy, setEbBusy] = useState(false)
  const ebPhotoRef = useRef<HTMLInputElement>(null)

  // resources / camera_roll
  const [photos, setPhotos] = useState<Resource[]>([])
  const [rsLoading, setRsLoading] = useState(true)
  const [rsListErr, setRsListErr] = useState('')
  const [rsTitle, setRsTitle] = useState('')
  const [rsCat, setRsCat] = useState('')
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
    await supabase.auth.signOut()
    setPhase('login')
  }

  /* ---------- eboard ---------- */
  async function loadEboard() {
    setEbLoading(true); setEbListErr('')
    const { data, error } = await supabase.from('eboard').select('*').order('created_at', { ascending: true })
    setEbLoading(false)
    if (error) { setEbListErr(error.message); return }
    setMembers((data ?? []) as Member[])
  }
  async function addMember() {
    setEbErr('')
    const name = ebName.trim(), role = ebRole.trim()
    if (!name || !role) { setEbErr('name and role are required.'); return }
    setEbBusy(true)
    try {
      let photo_path: string | null = null
      const file = ebPhotoRef.current?.files?.[0]
      if (file) {
        const path = `${crypto.randomUUID()}-${file.name}`
        const up = await supabase.storage.from(EBOARD_BUCKET).upload(path, file)
        if (up.error) throw up.error
        photo_path = up.data.path
      }
      const { error } = await supabase.from('eboard').insert({ name, role, fact: ebFact.trim(), bio: ebBio.trim(), photo_path })
      if (error) throw error
      setEbName(''); setEbRole(''); setEbFact(''); setEbBio('')
      if (ebPhotoRef.current) ebPhotoRef.current.value = ''
      setEbOpen(false)
      loadEboard()
    } catch (e) { setRsErr((e as Error).message) }
    setEbBusy(false)
  }
  async function deleteMember(id: string, name: string) {
    if (!confirm(`Delete ${name}?`)) return
    const { error } = await supabase.from('eboard').delete().eq('id', id)
    if (error) { alert(error.message); return }
    loadEboard()
  }

  /* ---------- resources / camera_roll ---------- */
  async function loadResources() {
    setRsLoading(true); setRsListErr('')
    const { data, error } = await supabase.from('resources').select('*').order('created_at', { ascending: false })
    setRsLoading(false)
    if (error) { setRsListErr(error.message); return }
    setPhotos((data ?? []) as Resource[])
  }
  async function uploadResource() {
    setRsErr('')
    const file = rsFileRef.current?.files?.[0]
    const title = rsTitle.trim()
    if (!file) { setRsErr('choose a photo first.'); return }
    if (!title) { setRsErr('give it a title.'); return }
    setRsBusy(true)
    try {
      const path = `${crypto.randomUUID()}-${file.name}`
      const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, file)
      if (up.error) throw up.error
      // store the storage path in resources.url, resolved to a public URL on read
      const { error } = await supabase.from('resources').insert({ title, category: rsCat.trim(), description: rsDesc.trim(), url: up.data.path })
      if (error) throw error
      setRsTitle(''); setRsCat(''); setRsDesc('')
      if (rsFileRef.current) rsFileRef.current.value = ''
      loadResources()
    } catch (e) { setRsErr((e as Error).message) }
    setRsBusy(false)
  }
  async function deleteResource(id: string, title: string | null) {
    if (!confirm(`Delete ${title || 'this photo'}?`)) return
    const { error } = await supabase.from('resources').delete().eq('id', id)
    if (error) { alert(error.message); return }
    loadResources()
  }

   // Check who's signed in when the page opens
  useEffect(() => {
    async function start() {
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
                  <input className="field" type="email" placeholder="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <input className="field" type="password" placeholder="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') signIn() }} />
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
              <button className="navf disabled" title="no table yet" disabled><TbFolder color="#b88a1e" size={16} />events</button>
              <button className="navf disabled" title="no table yet" disabled><TbFolder color="#b88a1e" size={16} />blog</button>
              <div className="signin">signed in as<br />{who}<br /><a onClick={signOut}>sign out</a></div>
            </nav>

            <div className="content">
              {/* HOME */}
              {tab === 'home' && (
                <section>
                  <div className="hint" style={{ marginBottom: 12 }}>double-click to open.</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(92px,1fr))', gap: 8 }}>
                    <div className="gitem" onClick={() => setTab('eboard')}><TbFolder size={30} color="#e3b94a" /><span>eboard</span></div>
                    <div className="gitem" onClick={() => setTab('roll')}><TbCamera size={30} color="#d9589a" /><span>camera_roll</span></div>
                    <div className="gitem locked"><TbFolder size={30} color="#e3b94a" /><span>events</span></div>
                    <div className="gitem locked"><TbFolder size={30} color="#e3b94a" /><span>blog</span></div>
                  </div>
                </section>
              )}

              {/* EBOARD */}
              {tab === 'eboard' && (
                <section>
                  <div className="sect-head">
                    <span className="sect-title">eboard /</span>
                    <button className="pxbtn pink" onClick={() => setEbOpen((v) => !v)}><TbPlus size={13} style={{ verticalAlign: -1 }} /> new</button>
                  </div>
                  {ebOpen && (
                    <div className="addform">
                      <input className="field" placeholder="name" value={ebName} onChange={(e) => setEbName(e.target.value)} />
                      <input className="field" placeholder="role" value={ebRole} onChange={(e) => setEbRole(e.target.value)} />
                      <input className="field" placeholder="fun fact" value={ebFact} onChange={(e) => setEbFact(e.target.value)} />
                      <textarea className="field" placeholder="bio (optional)" value={ebBio} onChange={(e) => setEbBio(e.target.value)} />
                      <label className="hint">photo (optional) <input ref={ebPhotoRef} type="file" accept="image/*" /></label>
                      {ebErr && <div className="err">{ebErr}</div>}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="pxbtn pink" disabled={ebBusy} onClick={addMember}>{ebBusy ? 'saving…' : 'save'}</button>
                        <button className="pxbtn" onClick={() => { setEbOpen(false); setEbErr('') }}>cancel</button>
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {ebLoading && <div className="hint">loading…</div>}
                    {!ebLoading && ebListErr && <div className="err">{ebListErr}</div>}
                    {!ebLoading && !ebListErr && members.length === 0 && <div className="hint">No members yet.</div>}
                    {!ebLoading && !ebListErr && members.map((m) => {
                      const url = publicUrl(EBOARD_BUCKET, m.photo_path)
                      return (
                        <div className="row" key={m.id}>
                          <div className="avatar">{url ? <Image src={url} alt="" width={34} height={34} /> : initials(m.name)}</div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 14 }}>{m.name}</div>
                            <div className="hint">{m.role}</div>
                          </div>
                          <TbTrash title="delete" color="#df5f3b" style={{ cursor: 'pointer' }} onClick={() => deleteMember(m.id, m.name)} />
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* CAMERA ROLL */}
              {tab === 'roll' && (
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <TbCamera color="#d9589a" size={19} /><span className="sect-title">camera_roll /</span>
                  </div>
                  <div className="addform">
                    <label className="hint">photo <input ref={rsFileRef} type="file" accept="image/*" /></label>
                    <input className="field" placeholder="title" value={rsTitle} onChange={(e) => setRsTitle(e.target.value)} />
                    <input className="field" placeholder="category / album (optional)" value={rsCat} onChange={(e) => setRsCat(e.target.value)} />
                    <textarea className="field" placeholder="description (optional)" value={rsDesc} onChange={(e) => setRsDesc(e.target.value)} />
                    {rsErr && <div className="err">{rsErr}</div>}
                    <button className="pxbtn pink" disabled={rsBusy} onClick={uploadResource}><TbUpload size={13} style={{ verticalAlign: -1 }} /> {rsBusy ? 'uploading…' : 'upload'}</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(78px,1fr))', gap: 8 }}>
                    {rsLoading && <div className="hint">loading…</div>}
                    {!rsLoading && rsListErr && <div className="err">{rsListErr}</div>}
                    {!rsLoading && !rsListErr && photos.length === 0 && <div className="hint">No photos yet.</div>}
                    {!rsLoading && !rsListErr && photos.map((r) => {
                      const url = publicUrl(PHOTO_BUCKET, r.url)
                      return (
                        <div className="thumb" key={r.id}>
                          {url && <Image src={url} alt={r.title || ''} width={300} height={300} />}
                          <span className="del" title="delete" onClick={() => deleteResource(r.id, r.title)}>✕</span>
                        </div>
                      )
                    })}
                  </div>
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
