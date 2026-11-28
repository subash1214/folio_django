import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button } from '@mui/material'
import { api } from '../services/api'
import BookGrid from './BookGrid'

function Result({ item, rank, feature, version }) {
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  async function rate(helpful) {
    setBusy(true)
    try {
      await api('/ai/feedback', { method: 'POST', body: { bookId: item.book.bookId, indexVersion: version, feature, helpful } })
      setFeedback('Thanks — your feedback is saved.')
    } catch (error) { setFeedback(error.message) }
    finally { setBusy(false) }
  }
  return <article className="paper-panel discovery-result">
    <span className="eyebrow">{rank}. {item.relevance}</span>
    <h3><Link to={`/books/${item.book.bookId}`}>{item.book.title}</Link></h3>
    <p className="muted">{item.book.author}</p>
    <ul>{item.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
    <details><summary>{feature === 'detective' ? 'Compare the matching passage (may reveal plot)' : 'Why this was suggested (may reveal plot)'}</summary>
      <blockquote>{item.evidence.text}</blockquote>
      <p className="form-hint">{item.evidence.limitation}</p>
      {item.evidence.sourceUrl && <a href={item.evidence.sourceUrl} target="_blank" rel="noreferrer">View source edition</a>}
    </details>
    <div className="discovery-actions">
      {item.readPath && <Button component={Link} to={item.readPath}>Read this edition</Button>}
      <Button size="small" disabled={busy} onClick={() => rate(true)}>Helpful</Button>
      <Button size="small" disabled={busy} onClick={() => rate(false)}>Not a fit</Button>
    </div>
    {feedback && <p role="status">{feedback}</p>}
  </article>
}

export default function DiscoveryResults({ data, feature }) {
  return <section className="page-section" aria-live="polite">
    <h2>{feature === 'detective' ? 'The investigation' : 'Your reading suggestions'}</h2>
    {data.message && <p>{data.message}</p>}
    {data.confidenceNotice && <p className="section-description">{data.confidenceNotice}</p>}
    {data.limitation && <p className="form-hint">{data.limitation}</p>}
    {data.status === 'insufficient_evidence' && <Alert severity="info">There is not enough matching evidence in this collection yet. Try another detail or a different reading experience.</Alert>}
    {data.followUp && <p className="paper-panel">{data.followUp}</p>}
    {data.items.length > 0 && <section className="discovery-book-grid" aria-labelledby={`${feature}-books-heading`}>
      <h3 id={`${feature}-books-heading`}>{feature === 'detective' ? 'Related books' : 'Recommended books'}</h3>
      <p className="section-description">{feature === 'detective' ? 'Explore the possible matches to your clues, ordered by relevance. Compare their matching passages below.' : 'Explore books suggested for your reading mood. See why each book was recommended below.'}</p>
      <BookGrid books={data.items.map(item => item.book)} showReadAction/>
    </section>}
    <div className="discovery-results">{data.items.map((item, i) => <Result key={`${data.indexVersion}:${item.book.bookId}`} item={item} rank={i + 1} feature={feature} version={data.indexVersion}/>)}</div>
  </section>
}
