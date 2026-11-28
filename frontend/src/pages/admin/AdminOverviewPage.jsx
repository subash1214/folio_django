import { Alert, CircularProgress } from '@mui/material'
import { Link } from 'react-router-dom'
import { useAdminQuery } from '../../services/adminQueries'
import StatCard from '../../components/admin/StatCard'

function Bars({ title, items }) {
  const maximum = Math.max(1, ...items.map(item => item.count))
  return <section className="paper-panel"><h2>{title}</h2>{items.length === 0 ? <p>No activity yet.</p> : <svg role="img" aria-label={title} viewBox={`0 0 440 ${items.length * 42}`} className="admin-chart"><title>{title}: {items.map(item => `${item.name}: ${item.count}`).join(', ')}</title>{items.map((item, i) => <g key={item.name} transform={`translate(0 ${i * 42})`}><text x="0" y="17">{item.name}</text><rect x="170" y="4" width={220 * item.count / maximum} height="20" rx="3"/><text x="435" y="19" textAnchor="end">{item.count}</text></g>)}</svg>}</section>
}

export default function AdminOverviewPage() {
  const query = useAdminQuery('overview')
  if (query.isPending) return <CircularProgress aria-label="Loading overview"/>
  if (query.error) return <Alert severity="error">{query.error.message}</Alert>
  const data = query.data
  return <><div className="page-intro"><h1>Library overview</h1><p>A shared view of the collection and the people reading it.</p></div><div className="dashboard-cards admin-stats">
    <StatCard label="Readers" value={data.totalUsers}/><StatCard label="New readers · 7 days" value={data.newSignups7d}/><StatCard label="New readers · 30 days" value={data.newSignups30d}/><StatCard label="Active readers · 7 days" value={data.activeUsers7d} hint="Reading events or progress updates"/>
    <StatCard label="Books" value={data.totalBooks}/><StatCard label="Visible books" value={data.activeBooks}/><StatCard label="Hidden books" value={data.hiddenBooks}/><StatCard label="Free reading editions" value={data.freeReadingBooks}/>
  </div><section className="paper-panel"><h2>Needs attention</h2><ul className="admin-attention"><li><Link to="/admin/moderation">Pending review flags: {data.pendingReviewFlags}</Link></li><li><Link to="/admin/system">Stale discovery books: {data.discoveryStaleBooks}</Link></li><li><Link to="/admin/books">Books missing a reading file: {data.booksMissingReadingFile}</Link></li><li>Embeddings without an active book: {data.orphanedEmbeddings}</li></ul></section>
    <div className="dashboard-cards"><Bars title="Top genres" items={data.topGenres}/><Bars title="Review visibility" items={data.reviewsByStatus}/></div><section className="paper-panel"><h2>Discovery health</h2><p>{data.discoveryBooks} published books · {data.indexedBooks} legacy embeddings</p><p className="form-hint">Version: {data.discoveryVersion || 'Not published'}</p><p>AI {data.aiConfigured ? 'configured' : 'not configured'} · Storage: {data.storageProvider}</p></section></>
}
