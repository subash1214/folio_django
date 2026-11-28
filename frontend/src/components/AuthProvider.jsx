import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, setAccessToken, setSessionListener } from '../services/api'
import { AuthContext } from '../hooks/auth'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const cache = useQueryClient()
  useEffect(() => {
    setSessionListener(setUser)
    refreshSession().catch(() => {}).finally(() => setLoading(false))
    return () => setSessionListener(() => {})
  }, [])
  async function signIn(input, register = false) {
    const session = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: input, retryAuth: false })
    setAccessToken(session.accessToken); setUser(session.user); cache.clear()
    return session.user
  }
  async function signOut() {
    await api('/auth/logout', { method: 'POST', retryAuth: false })
    setAccessToken(null); setUser(null); cache.clear()
  }
  async function updateProfile(input) {
    const updated = await api('/auth/profile', { method: 'PUT', body: input })
    setUser(updated)
    cache.invalidateQueries({ queryKey: ['notes'] })
    cache.invalidateQueries({ queryKey: ['reviews'] })
    return updated
  }
  async function reloadUser() { const current = await api('/auth/me'); setUser(current); return current }
  return <AuthContext.Provider value={{ user, loading, signIn, signOut, updateProfile, reloadUser }}>{children}</AuthContext.Provider>
}
