let accessToken = null
let refreshing = null
let onSession = () => {}

export function setSessionListener(listener) { onSession = listener }
export function setAccessToken(token) { accessToken = token }

async function fetchApi(path, options) {
  try {
    return await fetch(path, options)
  } catch (cause) {
    if (cause.name === 'AbortError') throw cause
    throw new Error('Unable to connect to Folio. Please check your connection and try again.', { cause })
  }
}

export async function refreshSession() {
  if (!refreshing) {
    const rotate = async () => {
      const response = await fetchApi('/api/auth/refresh', { method: 'POST', credentials: 'same-origin', headers: { 'X-BookNerd-Client': 'web' } })
      if (!response.ok) { accessToken = null; onSession(null); return null }
      const session = await response.json()
      accessToken = session.accessToken
      onSession(session.user)
      return session
    }
    refreshing = (navigator.locks ? navigator.locks.request('booknerd-refresh', rotate) : rotate()).finally(() => { refreshing = null })
  }
  return refreshing
}

export async function api(path, { body, method = 'GET', signal, retryAuth = true, ...options } = {}) {
  const headers = { 'X-BookNerd-Client': 'web', ...options.headers }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetchApi(`/api${path}`, { ...options, method, credentials: 'same-origin', signal, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined })
  const sessionEndpoint = ['/auth/login', '/auth/register', '/auth/admin-register', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'].includes(path.split('?')[0])
  if (response.status === 401 && retryAuth && !sessionEndpoint) {
    const session = await refreshSession()
    if (session) return api(path, { body, method, signal, retryAuth: false, ...options })
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    const details = data.errors ? (Array.isArray(data.errors) ? data.errors : Object.values(data.errors).flat()).join(' ') : ''
    const error = new Error(details || data.message || data.title || (response.status === 401 ? 'Please sign in to continue.' : `Request failed (${response.status}).`))
    error.status = response.status
    throw error
  }
  return response.status === 204 ? null : response.json()
}

export function queryString(values) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value === '' || value === null || value === undefined) continue
    if (Array.isArray(value)) value.forEach(item => params.append(key, item))
    else params.set(key, value)
  }
  return params.toString()
}
