import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Alert } from '@mui/material'
import { api } from '../services/api'
import { Icon } from '../UI'
import { genres } from '../data'

export default function GenresPage() {
  const query = useQuery({ queryKey: ['genres'], queryFn: () => api('/genres') })
  const rows = query.data || (query.error ? genres.slice(1).map((name, index) => ({ genreId: index + 1, name, description: 'Explore this genre in the preview collection.' })) : [])
  return <><div className="page-intro"><span className="eyebrow">PICK A DOOR. FIND A WORLD.</span><h1>Every mood has a genre.</h1><p>Explore a dedicated shelf, then follow the stories everyone is reading.</p></div>{query.error && <Alert severity="info">Showing preview genres while the online catalog is unavailable.</Alert>}<div className="genre-hubs">{rows.map((genre, index) => <Link to={`/genres/${genre.genreId}`} key={genre.genreId} className={`genre-hub hub-${index % 4}`}><span className="eyebrow">0{genre.genreId}</span><Icon name={['book', 'discover', 'sun', 'search'][index % 4]} size={32}/><h2>{genre.name}</h2><p>{genre.description}</p><span className="text-button">Open this world<Icon name="arrow" size={16}/></span></Link>)}</div></>
}
