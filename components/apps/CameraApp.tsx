'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import styles from './Apps.module.css'
import explorer from './Explorer.module.css'
import IconButton from '../os/IconButton'
import { ArrowLeftIcon, CameraIcon, FolderIcon } from '../os/icons'
import { galleryUrl, groupByAlbum, loadPhotos, type GalleryPhoto } from '@/lib/gallery'

// "Fall Kickoff" → "fall_kickoff", to match the other folder names
function folderName(album: string) {
  return album.toLowerCase().replaceAll(' ', '_')
}

// Albums → photos in one album → one photo
export default function CameraApp({ tapToOpen }: { tapToOpen: boolean }) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  const [selected, setSelected] = useState<string | null>(null)
  const [albumName, setAlbumName] = useState<string | null>(null)
  const [openPhoto, setOpenPhoto] = useState<GalleryPhoto | null>(null)

  useEffect(() => {
    let cancelled = false
    loadPhotos().then((result) => {
      if (cancelled) return
      setPhotos(result.photos)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => { cancelled = true }
  }, [attempt])

  function retry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  function goBack() {
    if (openPhoto) setOpenPhoto(null)
    else setAlbumName(null)
  }

  const albums = groupByAlbum(photos)
  const album = albums.find((a) => a.name === albumName) ?? null

  let path = 'camera_roll'
  if (album) path += `/${folderName(album.name)}`
  if (openPhoto) path += `/${openPhoto.title}`

  return (
    <div className={explorer.explorer}>
      <div className={explorer.addressRow}>
        <button type="button" className={explorer.back} disabled={!album} onClick={goBack} aria-label="Back">
          <ArrowLeftIcon size={16} />
        </button>
        <div className={explorer.address}>
          <span className={explorer.addressLabel}>Address</span>
          <span className={explorer.addressPath}>{path}</span>
        </div>
      </div>

      {status === 'loading' && <div className={styles.pane}><p>Loading photos…</p></div>}

      {status === 'error' && (
        <div className={styles.pane}>
          <p>The photos couldn&apos;t be loaded. Check your connection and try again.</p>
          <button type="button" className={explorer.retry} onClick={retry}>Try again</button>
        </div>
      )}

      {status === 'ready' && albums.length === 0 && (
        <div className={styles.pane}>
          <div className={styles.empty}>
            <CameraIcon size={64} />
            <p>No photos yet. Pictures from chapter events will show up here.</p>
          </div>
        </div>
      )}

      {albums.length > 0 && !album && (
        <div className={explorer.grid} role="list">
          {albums.map((a) => (
            <div role="listitem" key={a.name}>
              <IconButton
                variant="explorer"
                icon={<FolderIcon size={48} />}
                label={folderName(a.name)}
                selected={selected === a.name}
                tapToOpen={tapToOpen}
                onSelect={() => setSelected(a.name)}
                onOpen={() => setAlbumName(a.name)}
              />
            </div>
          ))}
        </div>
      )}

      {album && !openPhoto && (
        <div className={styles.pane}>
          <div className={styles.photos}>
            {album.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className={styles.photoButton}
                onClick={() => setOpenPhoto(photo)}
                aria-label={`Open ${photo.title}`}
              >
                <Image className={styles.photo} src={galleryUrl(photo.url)} alt="" width={300} height={300} />
              </button>
            ))}
          </div>
        </div>
      )}

      {openPhoto && (
        <figure className={styles.viewer}>
          <div className={styles.viewerImage}>
            <Image src={galleryUrl(openPhoto.url)} alt={openPhoto.title} fill sizes="(max-width: 700px) 100vw, 620px" />
          </div>
          <figcaption className={styles.viewerCaption}>
            <strong>{openPhoto.title}</strong>
            {openPhoto.description && <p>{openPhoto.description}</p>}
          </figcaption>
        </figure>
      )}
    </div>
  )
}
