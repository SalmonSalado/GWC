import styles from './Apps.module.css'
import PostText from './PostText'
import { formatPostDate } from '@/lib/posts'

type Props = {
  title: string
  author: string
  body: string
  publishedAt: string | null
}

// One full post. The blog window and the preview in /admin both use this.
export default function BlogPost({ title, author, body, publishedAt }: Props) {
  return (
    <article className={styles.post}>
      <h3>{title}</h3>
      <p className={styles.postInfo}>
        by {author} · {publishedAt ? formatPostDate(publishedAt) : 'not published yet'}
      </p>
      <PostText text={body} />
    </article>
  )
}
