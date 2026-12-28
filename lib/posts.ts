import { supabase } from '@/lib/supabase'

export type Post = {
  id: string
  title: string
  author: string
  body: string
  // empty for a draft
  published_at: string | null
  created_at: string
}

// Leave out published_at to keep the date a post already has
export type PostDetails = {
  title: string
  author: string
  body: string
  published_at?: string | null
}

const COLUMNS = 'id, title, author, body, published_at, created_at'

/** "2027-02-03T23:00:00+00:00" → "February 3, 2027", in Newark time */
export function formatPostDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    timeZone: 'America/New_York',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Load the posts visitors can see, newest first. */
export async function loadPublishedPosts(): Promise<{ posts: Post[]; error?: string }> {
  // Supabase lets admins read drafts, so always leave them out here
  const { data, error } = await supabase
    .from('posts')
    .select(COLUMNS)
    .not('published_at', 'is', null)
    .order('published_at', { ascending: false })
  if (error) return { posts: [], error: error.message }
  return { posts: data as Post[] }
}

/** Load every post for /admin, drafts included, newest first. */
export async function loadAllPosts(): Promise<{ posts: Post[]; error?: string }> {
  const { data, error } = await supabase
    .from('posts')
    .select(COLUMNS)
    .order('published_at', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) return { posts: [], error: error.message }
  return { posts: data as Post[] }
}

/** Add a post, or update one when an id is given. Returns the saved post. */
export async function savePost(
  details: PostDetails,
  id?: string
): Promise<{ post?: Post; error?: string }> {
  // .select() returns the saved row. No rows means Supabase blocked the change.
  const { data, error } = id
    ? await supabase.from('posts').update(details).eq('id', id).select(COLUMNS)
    : await supabase.from('posts').insert(details).select(COLUMNS)
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "it was deleted, or you don't have permission." }
  return { post: data[0] as Post }
}

export async function deletePost(id: string): Promise<{ error?: string }> {
  const { data, error } = await supabase.from('posts').delete().eq('id', id).select('id')
  if (error) return { error: error.message }
  if (data.length === 0) return { error: "It was already deleted, or you don't have permission." }
  return {}
}
