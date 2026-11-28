import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, queryString } from '../services/api'
import { useAuth } from './auth'
import { previewCatalog } from '../preview'

export function useDebounced(value, delay = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => { const timer = setTimeout(() => setSettled(value), delay); return () => clearTimeout(timer) }, [value, delay])
  return settled
}
export function useBooks(filters = {}) { return useQuery({ queryKey: ['books', filters], queryFn: async ({ signal }) => {
  try { return await api(`/books?${queryString(filters)}`, { signal }) }
  catch (error) { if (signal.aborted || (error.status && error.status < 500)) throw error; return previewCatalog(filters) }
}, staleTime: 30000 }) }
export function useShelf() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['shelf', user?.id], queryFn: ({ signal }) => api('/me/shelf', { signal }), enabled: !!user })
}
export function useStats() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['stats', user?.id], queryFn: ({ signal }) => api('/me/stats', { signal }), enabled: !!user })
}
export function useSaveBook() {
  const cache = useQueryClient()
  return useMutation({ mutationFn: ({ bookId, saved }) => api(`/me/shelf/${bookId}`, { method: saved ? 'DELETE' : 'PUT', body: saved ? undefined : { status: 'want', currentPage: 1, totalPages: 0, currentChapter: 0, location: null } }), onSuccess: () => { cache.invalidateQueries({ queryKey: ['shelf'] }); cache.invalidateQueries({ queryKey: ['stats'] }) } })
}
export function useProgress() {
  const cache = useQueryClient()
  return useMutation({ mutationFn: ({ bookId, ...body }) => api(`/me/shelf/${bookId}`, { method: 'PUT', body }), onSuccess: () => {
    for (const key of ['shelf', 'stats', 'notes', 'reviews', 'trending', 'for-you']) cache.invalidateQueries({ queryKey: [key] })
  } })
}
