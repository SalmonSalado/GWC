'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type EboardMember = {
  id: string
  name: string
  role: string
  fact: string
  bio: string | null
  // file name inside the eboard-photos storage bucket
  photo_path: string | null
  // place in the list, from 1. New members have none, so they show last
  sort_order: number | null
  created_at: string
}

/**
 * Number the members 1, 2, 3... in the order given, and save the numbers that changed.
 * Returns the members with their new numbers.
 */
export async function saveMemberOrder(
  members: EboardMember[]
): Promise<{ members?: EboardMember[]; error?: string }> {
  const numbered: EboardMember[] = []
  for (const [index, member] of members.entries()) {
    const sortOrder = index + 1
    if (member.sort_order !== sortOrder) {
      // .select() returns the saved row. No rows means Supabase blocked the change.
      const { data, error } = await supabase
        .from('eboard')
        .update({ sort_order: sortOrder })
        .eq('id', member.id)
        .select('id')
      if (error) return { error: error.message }
      if (data.length === 0) {
        return { error: `${member.name} was deleted, or you don't have permission.` }
      }
    }
    numbered.push({ ...member, sort_order: sortOrder })
  }
  return { members: numbered }
}

type EboardState = {
  members: EboardMember[]
  status: 'loading' | 'ready' | 'error'
  retry: () => void
}

const EboardContext = createContext<EboardState | null>(null)

// Fetches the eboard once for the whole desktop, so the people folder
// and my_computer share one request.
export function EboardProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<EboardMember[]>([])
  const [status, setStatus] = useState<EboardState['status']>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    supabase
      .from('eboard')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error(error)
          setStatus('error')
        } else {
          setMembers((data ?? []) as EboardMember[])
          setStatus('ready')
        }
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  return (
    <EboardContext.Provider value={{ members, status, retry }}>
      {children}
    </EboardContext.Provider>
  )
}

export function useEboard(): EboardState {
  const value = useContext(EboardContext)
  if (!value) throw new Error('useEboard must be used inside <EboardProvider>')
  return value
}
