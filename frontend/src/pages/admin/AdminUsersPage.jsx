import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, MenuItem, TextField } from '@mui/material'
import { api } from '../../services/api'
import { useAdminQuery, useRefreshAdmin } from '../../services/adminQueries'
import { useAuth } from '../../hooks/auth'
import AdminTable from '../../components/admin/AdminTable'
import ConfirmDialog from '../../components/admin/ConfirmDialog'

export default function AdminUsersPage() {
  const { user, reloadUser } = useAuth()
  const refresh = useRefreshAdmin()
  const [search, setSearch] = useState(''), [role, setRole] = useState(''), [sort, setSort] = useState('newest'), [page, setPage] = useState(1), [selected, setSelected] = useState(null), [message, setMessage] = useState('')
  const query = useAdminQuery('users', { search, role, sort, page, pageSize: 20 })
  const mutation = useMutation({ mutationFn: ({ person, action }) => api(`/admin/users/${person.id}/${action}`, { method: action === 'roles' ? 'PUT' : 'POST', body: action === 'roles' ? { isAdmin: !person.roles.includes('Admin') } : undefined }),
    onSuccess: async (result, variables) => { setSelected(null); setMessage(result.message); await refresh(); if (variables.person.id === user.id) await reloadUser() } })
  function choose(person, action, title) { mutation.reset(); setSelected({ person, action, title }); setMessage('') }
  return <><div className="page-intro"><h1>Readers and administrators</h1><p>Manage access and help readers return to their accounts.</p><Button component={Link} to="/admin/register" variant="contained">Create administrator account</Button></div><section className="paper-panel"><div className="admin-filters">
    <TextField label="Search users" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }}/><TextField select label="Role" value={role} onChange={event => { setRole(event.target.value); setPage(1) }}><MenuItem value="">All roles</MenuItem><MenuItem value="User">User</MenuItem><MenuItem value="Admin">Admin</MenuItem></TextField>
    <TextField select label="Sort users" value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}>{[['newest', 'Newest'], ['oldest', 'Oldest'], ['email', 'Email'], ['name', 'Name']].map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField></div>
    <div aria-live="polite">{message && <Alert severity="success">{message}</Alert>}</div><AdminTable query={query} page={page} onPage={setPage} label="Users" columns={['Reader', 'Roles', 'Joined', 'Lockout', 'Activity', 'Actions']}>
      {query.data?.items.map(person => <tr key={person.id}><th scope="row">{person.displayName}<small>{person.email}</small></th><td>{person.roles.join(', ')}</td><td>{new Date(person.createdAt).toLocaleDateString()}</td><td>{person.lockoutEnd ? new Date(person.lockoutEnd).toLocaleString() : 'None'}</td><td>{person.reviews} reviews<br/>{person.progress} books</td><td><Button disabled={person.id === user.id || mutation.isPending} onClick={() => choose(person, 'roles', person.roles.includes('Admin') ? 'Remove administrator access' : 'Grant administrator access')}>{person.roles.includes('Admin') ? 'Remove Admin' : 'Make Admin'}</Button><Button disabled={mutation.isPending} onClick={() => choose(person, 'unlock', 'Unlock account')}>Unlock</Button><Button disabled={mutation.isPending} onClick={() => choose(person, 'revoke-sessions', 'Sign out all sessions')}>Revoke sessions</Button></td></tr>)}
    </AdminTable></section><ConfirmDialog open={!!selected} title={selected?.title || 'Confirm action'} pending={mutation.isPending} error={mutation.error} onClose={() => setSelected(null)} onConfirm={() => mutation.mutate(selected)}><p>{selected?.person.email}</p><p>{selected?.action === 'revoke-sessions' ? 'This immediately signs this reader out on every device.' : 'This change takes effect immediately and is recorded in the audit trail.'}</p></ConfirmDialog></>
}
