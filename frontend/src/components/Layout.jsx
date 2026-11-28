import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Alert } from '@mui/material'
import { useAuth } from '../hooks/auth'
import { useStats } from '../hooks/queries'
import { Icon } from '../UI'

const nav = [['/', 'Discover', 'discover'], ['/for-you', 'For you', 'leaf'], ['/dashboard', 'My dashboard', 'sun'], ['/shelf', 'My bookshelf', 'shelf'], ['/free-books', 'Read for free', 'book'], ['/genres', 'Genre hubs', 'book'], ['/detective', 'Book Detective', 'search'], ['/mood', 'AI recommendations', 'leaf'], ['/structure', 'Story structures', 'discover'], ['/capsules', 'Time capsules', 'capsule']]

export default function Layout({ mode, toggleMode }) {
  const [menu, setMenu] = useState(false)
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 700px)').matches)
  const navigation = useRef(null)
  const menuButton = useRef(null)
  const drawerOpen = mobile && menu
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)')
    const resize = () => { setMobile(media.matches); setMenu(false) }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    if (!drawerOpen) return
    const node = navigation.current
    const trigger = menuButton.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    node.querySelector('button').focus()
    function handleKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); setMenu(false) }
      if (event.key !== 'Tab') return
      const items = [...node.querySelectorAll('a[href], button:not(:disabled)')]
      const first = items[0], last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    node.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = overflow
      node.removeEventListener('keydown', handleKey)
      if (window.matchMedia('(max-width: 700px)').matches) trigger?.focus()
    }
  }, [drawerOpen])
  const { user, updateProfile } = useAuth()
  const [error, setError] = useState('')
  const stats = useStats()
  async function toggleShield() {
    try { await updateProfile({ displayName: user.displayName, readingGoal: user.readingGoal, spoilerShield: !user.spoilerShield }); setError('') }
    catch (failure) { setError(failure.message) }
  }
  return <div className="app-layout"><a className="skip-link" href="#main-content" inert={drawerOpen}>Skip to content</a>{drawerOpen && <button className="nav-scrim" tabIndex={-1} onClick={() => setMenu(false)} aria-label="Close navigation"/>}<aside onClick={event => { if (event.target.closest('a')) setMenu(false) }} id="site-navigation" ref={navigation} className={`sidebar ${drawerOpen ? 'is-open' : ''}`} inert={mobile && !menu} role={drawerOpen ? 'dialog' : undefined} aria-modal={drawerOpen || undefined} aria-label={drawerOpen ? 'Navigation' : undefined}>
    <button className="icon-button navigation-close" onClick={() => setMenu(false)} aria-label="Close navigation menu"><Icon name="close"/></button>
    <Link className="brand" to="/" onClick={() => setMenu(false)}><span className="brand-mark"><Icon name="book" size={25}/></span>folio<span className="brand-dot">.</span></Link><span className="brand-tagline">FOR THE LOVE OF STORIES</span>
    <div className="nav-label">YOUR READING WORLD</div><nav aria-label="Main navigation">{nav.map(([path, title, icon]) => <NavLink end={path === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} key={path} to={path} onClick={() => setMenu(false)}><Icon name={icon}/>{title}</NavLink>)}{user?.roles.includes('Admin') && <NavLink className="nav-link" to="/admin" onClick={() => setMenu(false)}><Icon name="shield"/>Librarian desk</NavLink>}</nav>
    <div className="sidebar-bottom"><div className="reading-goal"><div className="goal-title"><Icon name="leaf" size={18}/>A little, every day.</div><p>Your {new Date().getFullYear()} reading chapter</p><div className="goal-numbers"><strong>{stats.data?.finishedThisYear || 0}<span> / {user?.readingGoal || 12}</span></strong><span>books finished</span></div><progress value={stats.data?.finishedThisYear || 0} max={user?.readingGoal || 12}/><Link className="text-button" to={user ? '/profile' : '/login'}>Make it your own<Icon name="arrow" size={13}/></Link></div><Link className="reader-profile" to={user ? '/profile' : '/login'}><div className="avatar">{user?.avatarUrl ? <img src={user.avatarUrl} alt=""/> : user?.displayName?.[0] || 'R'}</div><div><strong>{user?.displayName || 'A curious reader'}</strong><span>{user ? 'Your reading life, together' : 'Sign in to your reading world'}</span></div></Link></div>
  </aside><div className="main-shell" inert={drawerOpen}><header className="topbar"><div className="topbar-title"><button ref={menuButton} className="icon-button menu-button" aria-controls="site-navigation" onClick={() => setMenu(!menu)} aria-expanded={drawerOpen} aria-label="Open navigation"><Icon name="menu"/></button><span>folio</span><span className="topbar-divider">/</span><span className="topbar-subtitle">Your next chapter awaits</span></div><div className="topbar-actions"><button className="icon-button" onClick={toggleMode} aria-label={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}><Icon name="sun" size={19}/></button>{user && <button className="shield-status" role="switch" aria-label="Spoiler Shield" aria-checked={user.spoilerShield} onClick={toggleShield}><Icon name="shield" size={16}/>Shield {user.spoilerShield ? 'on' : 'off'}</button>}<Link className="header-account" to={user ? '/profile' : '/login'}><span title={user?.displayName}>{user ? user.displayName : 'Sign in'}</span><Icon name="arrow" size={14}/></Link></div></header>
    <main id="main-content" tabIndex={-1}>{error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}<Outlet/><footer className="site-footer"><span className="footer-brand">folio.</span><span>Less scrolling. More stories.</span><span>A world between two covers.<Icon name="leaf" size={14}/></span></footer></main>
  </div></div>
}


