import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button } from '@mui/material'
import { api, queryString } from '../services/api'
import { useAuth } from '../hooks/auth'
import { contentVersion, dictionaryWord, highlightSegments, selectionOffsets } from '../reading'

export default function ReaderAnnotations({ pageText, text, page, documentKey, account = false, goToPage, renderCopy = copy => copy }) {
  const root = useRef(null), cache = useQueryClient(), { user } = useAuth()
  const [selection, setSelection] = useState(null), [word, setWord] = useState(''), [error, setError] = useState('')
  const version = useQuery({ queryKey: ['content-version', documentKey, text], queryFn: () => contentVersion(text), staleTime: Infinity, gcTime: 0 })
  const remote = account && !!user
  const localKey = `folio-highlights-v1:${documentKey}:${version.data}`
  const key = ['highlights', remote ? user.id : 'local', documentKey, version.data]
  const highlights = useQuery({ queryKey: key, enabled: !!version.data, queryFn: () => {
    if (remote) return api(`/me/highlights?${queryString({ documentKey, contentVersion: version.data })}`)
    const saved = JSON.parse(localStorage.getItem(localKey) || '[]')
    if (!Array.isArray(saved)) throw new Error('Saved highlights could not be read.')
    return saved.filter(h => Number.isInteger(h.page) && Number.isInteger(h.start) && Number.isInteger(h.end) && typeof h.quote === 'string')
  } })
  const save = useMutation({ mutationFn: async () => {
    if (!selection || !version.data) throw new Error('Select a passage first.')
    const input = { ...selection, documentKey, contentVersion: version.data }
    if (remote) return api('/me/highlights', { method: 'POST', body: input })
    const rows = JSON.parse(localStorage.getItem(localKey) || '[]')
    if (rows.length >= 1000) throw new Error('This edition has reached its highlight limit.')
    if (!rows.some(h => h.page === input.page && h.start === input.start && h.end === input.end)) rows.push({ ...input, id: crypto.randomUUID() })
    localStorage.setItem(localKey, JSON.stringify(rows))
  }, onSuccess: () => { cache.invalidateQueries({ queryKey: key }); setSelection(null); window.getSelection()?.removeAllRanges() } })
  const remove = useMutation({ mutationFn: async id => {
    if (remote) return api(`/me/highlights/${id}`, { method: 'DELETE' })
    const rows = JSON.parse(localStorage.getItem(localKey) || '[]')
    localStorage.setItem(localKey, JSON.stringify(rows.filter(h => h.id !== id)))
  }, onSuccess: () => cache.invalidateQueries({ queryKey: key }) })
  const definition = useMutation({ mutationFn: value => api(`/dictionary/${encodeURIComponent(value)}`, { retryAuth: false }) })
  function selected() {
    const current = window.getSelection()
    const offsets = current?.rangeCount ? selectionOffsets(current.getRangeAt(0), root.current, pageText) : null
    if (offsets) { setSelection({ ...offsets, page }); setWord(dictionaryWord(offsets.quote)); setError(''); definition.reset() }
  }
  function lookup(event) {
    event.preventDefault(); setError('')
    if (!/^[a-zA-Z]+(?:['-][a-zA-Z]+)*$/.test(word) || word.length > 60) { setError('Enter a single English word to look up.'); return }
    definition.mutate(word)
  }
  const paragraphs = pageText.split('\n\n')
  const currentHighlights = (highlights.data || []).filter(h => h.page === page && pageText.slice(h.start, h.end) === h.quote)
  const copy = <div className="reading-copy" ref={root} onMouseUp={selected} onTouchEnd={selected} onKeyUp={selected}>
    {paragraphs.map((paragraph, index) => { const start = paragraphs.slice(0, index).reduce((sum, value) => sum + value.length + 2, 0); return <p key={`${page}-${index}`} data-text-start={start}>{highlightSegments(paragraph, start, currentHighlights).map(segment => segment.highlighted ? <mark key={segment.start}>{segment.text}</mark> : <span key={segment.start}>{segment.text}</span>)}</p> })}
  </div>
  return <>{renderCopy(copy)}<section className="annotation-tools" aria-label="Reading tools">
    <p className="form-hint">Select a passage to highlight it, or look up an English word. {remote ? 'Highlights are saved to your account.' : 'Highlights are saved in this browser.'}</p>
    {selection?.page === page && <div className="selection-actions"><q>{selection.quote}</q><Button variant="contained" onClick={() => save.mutate()} disabled={save.isPending || !version.data || !!highlights.error}>Highlight passage</Button></div>}
    <form className="dictionary-form" onSubmit={lookup}><label htmlFor="dictionary-word">Word to look up</label><div><input id="dictionary-word" value={word} maxLength={60} onChange={e => { setWord(e.target.value); definition.reset() }} placeholder="A word that caught your eye"/><Button type="submit" variant="outlined" disabled={definition.isPending}>{definition.isPending ? 'Looking up…' : 'Look up word'}</Button></div></form>
    {(error || save.error || remove.error || highlights.error || version.error || definition.error) && <Alert severity="info">{error || (save.error || remove.error || highlights.error || version.error || definition.error)?.message}</Alert>}
    {definition.data && <div className="word-definition" aria-live="polite"><h3>{definition.data.word} <small>{definition.data.phonetic}</small></h3>{definition.data.definitions.map((item, index) => <p key={index}><em>{item.partOfSpeech}</em> — {item.meaning}{item.example && <span className="definition-example">{item.example}</span>}</p>)}{definition.data.sourceUrl === 'https://www.datamuse.com/api/' ? <a href="https://www.datamuse.com/api/" target="_blank" rel="noreferrer">Definitions: Datamuse (Wiktionary / WordNet)</a> : <a href="https://dictionaryapi.dev/" target="_blank" rel="noreferrer">Definitions: Free Dictionary API</a>}</div>}
    {!!highlights.data?.length && <details className="saved-highlights"><summary>Saved highlights ({highlights.data.length})</summary>{highlights.data.map(h => <div key={h.id}><button onClick={() => goToPage(h.page)}><small>Page {h.page}</small><q>{h.quote}</q></button><Button size="small" color="error" onClick={() => remove.mutate(h.id)} disabled={remove.isPending} aria-label={`Remove highlight ${h.quote.slice(0, 40)}`}>Remove</Button></div>)}</details>}
  </section></>
}
