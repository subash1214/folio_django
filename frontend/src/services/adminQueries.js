import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, queryString } from './api'

export function useAdminQuery(area, params = {}) {
  return useQuery({ queryKey: ['admin', area, params], queryFn: ({ signal }) => api(`/admin/${area}?${queryString(params)}`, { signal }) })
}

export function useRefreshAdmin() {
  const cache = useQueryClient()
  return () => Promise.all(['admin', 'status', 'discovery-status', 'reviews', 'books', 'book'].map(key => cache.invalidateQueries({ queryKey: [key] })))
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException('Monitoring stopped.', 'AbortError')) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve() }, ms)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
}

export async function rebuildDiscovery(signal) {
  await api('/ai/reindex', { method: 'POST', signal })
  for (let attempt = 0; attempt < 75; attempt++) {
    await delay(8000, signal)
    const state = await api('/ai/index-status', { signal })
    if (state.job?.status === 'failed') throw new Error(state.job.message || 'Index build failed.')
    if (state.job?.status === 'completed') return api('/ai/publish-index', { method: 'POST', signal })
  }
  throw new Error('The build is still running. Refresh its status before publishing.')
}
