import { Alert, Button, CircularProgress } from '@mui/material'

export default function AdminTable({ query, page, onPage, columns, children, label, totalPages = query.data?.totalPages }) {
  return <><div aria-live="polite">{query.isPending && <CircularProgress size={24} aria-label={`Loading ${label}`}/>}{query.error && <Alert severity="error">{query.error.message}</Alert>}{query.data?.items?.length === 0 && <p className="empty-state">No results found.</p>}</div>
    <div className="admin-table-scroll" role="region" aria-label={label} tabIndex={0}><table className="admin-table"><caption>{label}</caption><thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
    <div className="pagination"><Button disabled={page <= 1 || query.isFetching} onClick={() => onPage(page - 1)}>Previous</Button><span aria-live="polite">Page {page}{totalPages != null ? ` of ${Math.max(1, totalPages)}` : ''}</span><Button disabled={query.isFetching || !query.data || page >= (totalPages ?? 1)} onClick={() => onPage(page + 1)}>Next</Button></div></>
}
