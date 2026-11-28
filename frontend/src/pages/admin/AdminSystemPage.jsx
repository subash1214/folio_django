import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, TextField } from '@mui/material'
import { api } from '../../services/api'
import { rebuildDiscovery, useAdminQuery, useRefreshAdmin } from '../../services/adminQueries'
import AdminTable from '../../components/admin/AdminTable'
import ConfirmDialog from '../../components/admin/ConfirmDialog'

export default function AdminSystemPage() {
  const [filters, setFilters] = useState({ actor: '', action: '', from: '', to: '' }), [page, setPage] = useState(1), [message, setMessage] = useState(''), [confirm, setConfirm] = useState(null)
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [])
  const refresh = useRefreshAdmin()
  const status = useQuery({ queryKey: ['status'], queryFn: ({ signal }) => api('/status', { signal }) })
  const discovery = useQuery({ queryKey: ['discovery-status'], queryFn: ({ signal }) => api('/ai/index-status', { signal }) })
  const overview = useAdminQuery('overview')
  const audit = useAdminQuery('audit', { ...filters, from: filters.from ? `${filters.from}T00:00:00Z` : '', to: filters.to ? `${filters.to}T23:59:59.999Z` : '', page })
  const rebuild = useMutation({ mutationFn: () => { controller.current = new AbortController(); return rebuildDiscovery(controller.current.signal) },
    onSuccess: async result => { setMessage(`Index completed and published: ${result.indexed} books.`); await refresh() },
    onError: error => { if (error.name === 'AbortError') setMessage('Monitoring stopped. The server build may continue; refresh its status before publishing.') } })
  const publish = useMutation({ mutationFn: () => api('/ai/publish-index', { method: 'POST' }), onSuccess: async result => { setMessage(`Published ${result.indexed} books.`); await refresh() } })
  const busy = rebuild.isPending || publish.isPending
  function field(name, value) { setFilters(current => ({ ...current, [name]: value })); setPage(1) }
  return <><div className="page-intro"><h1>System and audit trail</h1><p>Service readiness, discovery publishing, and administrator activity.</p></div>
    <div aria-live="polite">{message && <Alert severity="info">{message}</Alert>}{[status.error, discovery.error, overview.error, publish.error, rebuild.error?.name !== 'AbortError' && rebuild.error].filter(Boolean).map((error, index) => <Alert key={index} severity="error">{error.message}</Alert>)}{busy && <p>{rebuild.isPending ? 'Building discovery index and monitoring completion…' : 'Publishing prepared index…'}</p>}</div>
    <div className="dashboard-cards"><section className="paper-panel"><h2>Services</h2>{status.isPending || overview.isPending ? <p>Loading services…</p> : <><p>Database: {status.data?.databaseReady ? 'Ready' : 'Unavailable'}</p><p>Storage provider: {overview.data?.storageProvider || 'Unavailable'}</p><dl className="admin-services">{[['OpenAI', 'openAi'], ['Discovery model', 'discovery'], ['SMTP', 'smtp'], ['Storage', 'storage']].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{overview.data ? (overview.data.services[key] ? 'Configured' : 'Not configured') : 'Unavailable'}</dd></div>)}</dl></>}</section>
    <section className="paper-panel"><h2>Discovery catalog</h2><p>{status.data?.discoveryBooks ?? 0} books published · {status.data?.discoveryStaleBooks ?? 0} stale · {status.data?.indexedBooks ?? 0} legacy embeddings</p><p>{discovery.data?.ready ? `Model index ready: ${discovery.data.works} works, ${discovery.data.chunks} passages.` : 'Model service is not ready.'}</p><p>Build: {discovery.data?.job?.status || 'Unknown'}</p><p className="form-hint">Version: {discovery.data?.version || status.data?.discoveryVersion || 'Not published'}</p>
      <Button variant="outlined" disabled={busy || !discovery.data || discovery.data.job?.status === 'running'} onClick={() => setConfirm('rebuild')}>Update catalog index</Button><Button disabled={busy || !discovery.data?.ready || discovery.data.job?.status === 'running'} onClick={() => setConfirm('publish')}>Publish prepared index</Button><Button onClick={() => { status.refetch(); discovery.refetch() }}>Refresh status</Button>{rebuild.isPending && <Button onClick={() => controller.current?.abort()}>Cancel monitoring</Button>}</section></div>
    <section className="paper-panel"><h2>Audit trail</h2><p className="section-description">A permanent record of administrator actions. Dates use UTC.</p><div className="admin-filters"><TextField label="Actor email or ID" value={filters.actor} onChange={event => field('actor', event.target.value)}/><TextField label="Action" placeholder="user.role.grant" value={filters.action} onChange={event => field('action', event.target.value)}/><TextField label="From (UTC)" type="date" value={filters.from} onChange={event => field('from', event.target.value)} slotProps={{ inputLabel: { shrink: true } }}/><TextField label="To (UTC)" type="date" value={filters.to} onChange={event => field('to', event.target.value)} slotProps={{ inputLabel: { shrink: true } }}/></div>
      <AdminTable query={audit} page={page} onPage={setPage} label="Administrator audit trail" columns={['When', 'Actor', 'Action', 'Target', 'Summary']}>
        {audit.data?.items.map(entry => <tr key={entry.id}><td>{new Date(entry.createdAt).toLocaleString()}</td><td>{entry.actorEmail}</td><td>{entry.action}</td><td>{entry.targetType}: {entry.targetId}</td><td>{entry.summary}<details><summary>Details</summary><pre>{JSON.stringify(JSON.parse(entry.details), null, 2)}</pre></details></td></tr>)}
      </AdminTable></section><ConfirmDialog open={!!confirm} title={confirm === 'rebuild' ? 'Rebuild discovery index' : 'Publish prepared index'} pending={false} onClose={() => setConfirm(null)} onConfirm={() => { setMessage(''); rebuild.reset(); publish.reset(); (confirm === 'rebuild' ? rebuild : publish).mutate(); setConfirm(null) }}><p>{confirm === 'rebuild' ? 'Build the current catalog and publish it when complete. You can cancel monitoring while the server continues its build.' : 'Make the prepared index available to readers.'}</p></ConfirmDialog></>
}
