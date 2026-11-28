import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../services/api'
import { useAuth } from './auth'

export default function useNotes(enabled = true) {
  const { user } = useAuth()
  const active = !!user && enabled
  const query = useQuery({ queryKey: ['notes', user?.id], queryFn: ({ signal }) => api('/me/notes', { signal }),
    enabled: active, staleTime: 0, refetchInterval: 15000, refetchOnWindowFocus: true })
  const { data, dataUpdatedAt, refetch } = query
  useEffect(() => {
    if (!active) return
    const deadlines = (data || []).filter(note => note.state === 'sealed' && note.unlockAt).map(note => Date.parse(note.unlockAt)).filter(Number.isFinite)
    if (!deadlines.length) return
    // Ask the server for the body at the deadline. A local clock never reveals it.
    const delay = Math.min(2147483647, Math.max(1000, Math.min(...deadlines) - Date.now() + 150))
    const timer = setTimeout(() => { refetch() }, delay)
    return () => clearTimeout(timer)
  }, [active, data, dataUpdatedAt, refetch])
  return query
}
