'use client'

import { useEffect, useState } from 'react'
import styles from './Apps.module.css'
import explorer from './Explorer.module.css'
import BlogPost from './BlogPost'
import { ArrowLeftIcon, NewspaperIcon } from '../os/icons'
import { formatPostDate, loadPublishedPosts, type Post } from '@/lib/posts'

// List of posts → one full post
export default function BlogApp() {
  const [posts, setPosts] = useState<Post[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [openPost, setOpenPost] = useState<Post | null>(null)

  useEffect(() => {
    let cancelled = false
    loadPublishedPosts().then((result) => {
      if (cancelled) return
      setPosts(result.posts)
      setStatus(result.error ? 'error' : 'ready')
    })
    return () => { cancelled = true }
  }, [attempt])

  function retry() {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }

  return (
    <div className={explorer.explorer}>
      <div className={explorer.addressRow}>
        <button type="button" className={explorer.back} disabled={!openPost} onClick={() => setOpenPost(null)} aria-label="Back">
          <ArrowLeftIcon size={16} />
        </button>
        <div className={explorer.address}>
          <span className={explorer.addressLabel}>Address</span>
          <span className={explorer.addressPath}>{openPost ? `blog/${openPost.title}` : 'blog'}</span>
        </div>
      </div>

      {status === 'loading' && <div className={styles.pane}><p>Loading posts…</p></div>}

      {status === 'error' && (
        <div className={styles.pane}>
          <p>The posts couldn&apos;t be loaded. Check your connection and try again.</p>
          <button type="button" className={explorer.retry} onClick={retry}>Try again</button>
        </div>
      )}

      {status === 'ready' && posts.length === 0 && (
        <div className={styles.pane}>
          <div className={styles.empty}>
            <NewspaperIcon size={64} />
            <p>No posts yet. Check back soon.</p>
          </div>
        </div>
      )}

      {posts.length > 0 && !openPost && (
        <div className={styles.pane}>
          <ul className={styles.postList}>
            {posts.map((post) => (
              <li key={post.id}>
                <button type="button" className={styles.postButton} onClick={() => setOpenPost(post)}>
                  <span className={styles.postTitle}>{post.title}</span>
                  <span className={styles.postInfo}>
                    by {post.author}
                    {post.published_at && ` · ${formatPostDate(post.published_at)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {openPost && (
        <div className={styles.pane}>
          <BlogPost
            title={openPost.title}
            author={openPost.author}
            body={openPost.body}
            publishedAt={openPost.published_at}
          />
        </div>
      )}
    </div>
  )
}
