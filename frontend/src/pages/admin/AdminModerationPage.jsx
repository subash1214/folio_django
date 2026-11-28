import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, MenuItem, TextField } from '@mui/material'
import { api } from '../../services/api'
import { useAdminQuery, useRefreshAdmin } from '../../services/adminQueries'
import ConfirmDialog from '../../components/admin/ConfirmDialog'

export default function AdminModerationPage() {
  const [page, setPage] = useState(1), [selected, setSelected] = useState(null), [status, setStatus] = useState('Visible'), [reason, setReason] = useState(''), [message, setMessage] = useState('')
  const query = useAdminQuery('reviews', { page }), refresh = useRefreshAdmin()
  const mutation = useMutation({ mutationFn: () => { if (status !== 'Visible' && !reason.trim()) throw new Error('A reason is required to hide or remove a review.'); return api(`/admin/reviews/${selected.id}`, { method: 'PUT', body: { status, reason } }) }, onSuccess: async () => { setSelected(null); setMessage('Review moderated.'); if (query.data?.length === 1 && page > 1) setPage(page - 1); await refresh() } })
  return <><div className="page-intro"><h1>Review moderation</h1><p>Resolve reports with a clear, recorded decision.</p></div><div aria-live="polite">{query.isPending && <p>Loading reports…</p>}{query.error && <Alert severity="error">{query.error.message}</Alert>}{message && <Alert severity="success">{message}</Alert>}{query.data?.length === 0 && <p className="empty-state">No pending flags.</p>}</div>
    {query.data?.map(review => <article className="paper-panel" key={review.id}><h2>{review.bookTitle}</h2><p>{review.rating} / 5 stars · {review.moderationStatus}</p><p className="admin-review-comment">{review.comment}</p><ul>{review.flags.map(flag => <li key={flag.id}>{flag.reason} <small>— reported {new Date(flag.createdAt).toLocaleString()}</small></li>)}</ul><Button onClick={() => { setSelected(review); setReason(''); setStatus('Visible'); mutation.reset() }}>Moderate review</Button></article>)}
    <div className="pagination"><Button disabled={page <= 1 || query.isFetching} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page}</span><Button disabled={!query.data || query.data.length < 20 || query.isFetching} onClick={() => setPage(page + 1)}>Next</Button></div>
    <ConfirmDialog open={!!selected} title="Moderate review" pending={mutation.isPending} error={mutation.error} onClose={() => setSelected(null)} onConfirm={() => mutation.mutate()}><div className="account-form"><p>{selected?.bookTitle}</p><TextField select label="Visibility" value={status} onChange={event => setStatus(event.target.value)}>{['Visible', 'Hidden', 'Removed'].map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}</TextField><TextField label="Moderation reason" required={status !== 'Visible'} multiline minRows={3} value={reason} onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }}/></div></ConfirmDialog></>
}
