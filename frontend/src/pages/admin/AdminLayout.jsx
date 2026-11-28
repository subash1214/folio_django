import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Alert, Button } from '@mui/material'
import { useAuth } from '../../hooks/auth'
import '../../Admin.css'

const sections = [['/admin', 'Overview'], ['/admin/books', 'Books'], ['/admin/moderation', 'Moderation'], ['/admin/users', 'Users'], ['/admin/system', 'System']]

export default function AdminLayout() {
  const { user, signOut } = useAuth()
  const [error, setError] = useState('')
  if (!user?.roles.includes('Admin')) return null
  return <div className="admin-workspace"><div className="admin-heading"><div><span className="eyebrow">THE LIBRARIAN’S DESK</span><p>Collection, community, and care.</p></div><Button onClick={() => signOut().catch(failure => setError(failure.message))}>Sign out</Button></div>
    {error && <Alert severity="error">{error}</Alert>}<nav className="admin-rail" aria-label="Administration">{sections.map(([path, label]) => <NavLink key={path} to={path} end={path === '/admin'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>{label}</NavLink>)}</nav><div className="admin-content"><Outlet/></div></div>
}
