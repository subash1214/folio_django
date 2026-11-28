import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, TextField } from '@mui/material'
import { api } from '../services/api'
import { useAuth } from '../hooks/auth'
import RequireAuth from '../components/RequireAuth'
import DiscoveryResults from '../components/DiscoveryResults'

export function DetectivePage() {
  const [scene, setScene] = useState('')
  const search = useMutation({ mutationFn: () => api('/ai/detective', { method: 'POST', body: { scene, limit: 5 } }) })
  return <><div className="page-intro"><span className="eyebrow">FOLLOW THE THREAD</span><h1>A story on the tip of your tongue.</h1><p>Describe the scene you remember. Then compare the evidence.</p></div>
    <RequireAuth><section className="paper-panel"><h2>Every little clue counts.</h2>
      <p>Names are optional. A place, an unusual object, or something a character did can help.</p>
      <form className="account-form" onSubmit={e => { e.preventDefault(); search.mutate() }}>
        <TextField label="What do you remember?" multiline minRows={5} required value={scene} onChange={e => setScene(e.target.value)} slotProps={{ htmlInput: { minLength: 5, maxLength: 2000 } }}/>
        <div className="discovery-actions">{['A sea captain hunts the pale animal that cost him a leg.', 'A young girl follows a hurried animal carrying a watch.'].map(example => <Button key={example} size="small" disabled={search.isPending} onClick={() => setScene(example)}>{example}</Button>)}</div>
        <p className="form-hint">Searches this collection's descriptions and available text. Your clues are processed by Folio's model service and are not saved.</p>
        <Button variant="contained" type="submit" disabled={search.isPending || scene.trim().length < 5}>{search.isPending ? 'Following your clues…' : 'Find my book'}</Button>
      </form>{search.isPending && <p role="status">Comparing your memory with the collection…</p>}{search.error && <Alert severity="error">{search.error.message}</Alert>}
    </section>{search.data && <DiscoveryResults data={search.data} feature="detective"/>}</RequireAuth></>
}

export function MoodPage() {
  const [journal, setJournal] = useState(''), [save, setSave] = useState(false)
  const [desiredExperience, setExperience] = useState('auto'), [intensity, setIntensity] = useState(''), [readingGoal, setGoal] = useState('')
  const { user } = useAuth(), cache = useQueryClient()
  const entries = useQuery({ queryKey: ['journals', user?.id], queryFn: () => api('/me/journals'), enabled: !!user })
  const recommend = useMutation({ mutationFn: () => api('/ai/mood-recommend', { method: 'POST', body: { journal, save, desiredExperience, intensity: intensity === '' ? null : Number(intensity), readingGoal } }), onSuccess: () => { cache.invalidateQueries({ queryKey: ['journals'] }); cache.invalidateQueries({ queryKey: ['stats'] }) } })
  const remove = useMutation({ mutationFn: id => api(`/me/journals/${id}`, { method: 'DELETE' }), onSuccess: () => cache.invalidateQueries({ queryKey: ['journals'] }) })
  return <><div className="page-intro"><span className="eyebrow">MEET YOURSELF BETWEEN THE PAGES</span><h1>How’s your chapter going?</h1><p>How you feel and what you want to read can be different.</p></div><RequireAuth>
    <section className="mood-panel"><h2>Find a story for this moment.</h2><form className="account-form" onSubmit={e => { e.preventDefault(); recommend.mutate() }}>
      <TextField label="Your mood journal" multiline minRows={4} required value={journal} onChange={e => setJournal(e.target.value)} slotProps={{ htmlInput: { minLength: 5, maxLength: 5000 } }} placeholder="I feel worn out today and want a gentle escape…"/>
      <div className="discovery-controls">
        <TextField select label="What would you like from a story?" value={desiredExperience} onChange={e => setExperience(e.target.value)}>{[['auto', 'Suggest from my words'], ['comfort', 'Comfort and connection'], ['catharsis', 'An emotional release'], ['excitement', 'Excitement and suspense'], ['reflection', 'Space to reflect'], ['wonder', 'Wonder and discovery']].map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField>
        <TextField select label="Emotional intensity" value={intensity} onChange={e => setIntensity(e.target.value)}>{[['', 'No preference'], ['0.2', 'Keep it gentle'], ['0.5', 'Some intensity is welcome'], ['1', 'Intense is fine']].map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}</TextField>
      </div>
      <TextField label="Anything else you want to read about? (optional)" value={readingGoal} onChange={e => setGoal(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }}/>
      <FormControlLabel control={<Checkbox checked={save} onChange={e => setSave(e.target.checked)}/>} label="Save this entry to my private journal"/>
      <p className="form-hint">Folio's model service processes your words to suggest a reading experience. Entries are saved to your account only when selected and suggestions are returned.</p>
      <Button type="submit" variant="contained" disabled={recommend.isPending || journal.trim().length < 5}>{recommend.isPending ? 'Finding your reading mood…' : 'Find a story for this feeling'}</Button>
    </form>{recommend.isPending && <p role="status">Comparing emotional profiles and themes…</p>}{recommend.error && <Alert severity="error">{recommend.error.message}</Alert>}</section>
    {recommend.data && <><p className="section-description">{recommend.data.inferredExperience ? 'Suggested direction' : 'Your chosen direction'}: {recommend.data.desiredExperience}. {recommend.data.saved ? 'Journal entry saved.' : 'This entry was not saved.'}</p><DiscoveryResults data={recommend.data} feature="mood"/></>}
    <section className="page-section"><h2>Your private journal</h2>{(entries.error || remove.error) && <Alert severity="error">{(entries.error || remove.error).message}</Alert>}<div className="journal-grid">{entries.data?.map(entry => <article className="note-card" key={entry.id}><span className="eyebrow">{new Date(entry.createdAt).toLocaleDateString()} · {entry.extractedMood}</span><p className="note-body">{entry.content}</p><p className="form-hint">{entry.recommendationSummary}</p><Button size="small" color="error" disabled={remove.isPending} onClick={() => { if (window.confirm('Delete this journal entry permanently?')) remove.mutate(entry.id) }}>Delete entry</Button></article>)}</div>{entries.data?.length === 0 && <p>Your first saved moment will appear here.</p>}</section>
  </RequireAuth></>
}
