import { useMemo, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import AuthProvider from './components/AuthProvider'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import OnboardingGate from './components/OnboardingGate'
import OnboardingPage from './pages/OnboardingPage'
import ForYouPage from './pages/ForYouPage'
import CatalogPage from './pages/CatalogPage'
import AuthPage from './pages/AuthPage'
import ShelfPage from './pages/ShelfPage'
import GenresPage from './pages/GenresPage'
import CapsulesPage from './pages/CapsulesPage'
import { StructurePage } from './pages/DiscoveryPages'
import { DetectivePage, MoodPage } from './pages/MoodDetectivePages'
import { DashboardPage, ProfilePage } from './pages/AccountPages'
import BookPage from './pages/BookPage'
import ReadingPage from './pages/ReadingPage'
import AdminPage from './pages/AdminPage'
import AdminLayout from './pages/admin/AdminLayout'
import AdminLoginPage from './pages/admin/AdminLoginPage'
import AdminRegisterPage from './pages/admin/AdminRegisterPage'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminModerationPage from './pages/admin/AdminModerationPage'
import AdminSystemPage from './pages/admin/AdminSystemPage'
import FreeBooksPage from './pages/FreeBooksPage'
import LocalLibrary from './App'
import './App.css'
import './Workspace.css'
import './ReadingFeatures.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30000 } } })

export default function Application() {
  const [mode, setMode] = useState('light')
  const theme = useMemo(() => createTheme({ palette: { mode, primary: { main: mode === 'light' ? '#244c3d' : '#a8ccad' }, background: { default: mode === 'light' ? '#f8f9f5' : '#18251f' } }, typography: { fontFamily: "'Inter', Arial, sans-serif", ...Object.fromEntries(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map(variant => [variant, { fontFamily: "'Cormorant', Georgia, serif", fontWeight: variant === 'h1' ? 700 : 600 }])), button: { textTransform: 'none', fontWeight: 600 } }, shape: { borderRadius: 10 } }), [mode])
  return <QueryClientProvider client={client}><ThemeProvider theme={theme}><AuthProvider><BrowserRouter><OnboardingGate><div className={`workspace theme-${mode}`}><Routes>
    <Route path="/local-library" element={<><div className="local-library-banner"><Link to="/">← Back to Folio</Link><span>This is your existing library saved in this browser.</span></div><LocalLibrary/></>}/>
    <Route path="/read/:bookId" element={<ReadingPage/>}/>
    <Route element={<Layout mode={mode} toggleMode={() => setMode(current => current === 'light' ? 'dark' : 'light')}/> }>
      <Route index element={<CatalogPage/>}/>
      <Route path="dashboard" element={<DashboardPage/>}/>
      <Route path="onboarding" element={<RequireAuth><OnboardingPage/></RequireAuth>}/>
      <Route path="for-you" element={<RequireAuth><ForYouPage/></RequireAuth>}/>
      <Route path="free-books" element={<FreeBooksPage/>}/>
      <Route path="login" element={<AuthPage key="login"/>}/>
      <Route path="register" element={<AuthPage key="register" kind="register"/>}/>
      <Route path="forgot-password" element={<AuthPage key="forgot" kind="forgot"/>}/>
      <Route path="reset-password" element={<AuthPage key="reset" kind="reset"/>}/>
      <Route path="profile" element={<RequireAuth><ProfilePage/></RequireAuth>}/>
      <Route path="shelf" element={<ShelfPage/>}/>
      <Route path="genres" element={<GenresPage/>}/>
      <Route path="genres/:genreId" element={<CatalogPage/>}/>
      <Route path="books/:bookId" element={<BookPage/>}/>
      <Route path="detective" element={<DetectivePage/>}/>
      <Route path="mood" element={<MoodPage/>}/>
      <Route path="structure" element={<StructurePage/>}/>
      <Route path="capsules" element={<CapsulesPage/>}/>
      <Route path="admin/login" element={<AdminLoginPage/>}/>
      <Route path="admin/register" element={<AdminRegisterPage/>}/>
      <Route path="admin" element={<RequireAuth admin><AdminLayout/></RequireAuth>}>
        <Route index element={<AdminOverviewPage/>}/>
        <Route path="books" element={<AdminPage/>}/>
        <Route path="moderation" element={<AdminModerationPage/>}/>
        <Route path="users" element={<AdminUsersPage/>}/>
        <Route path="system" element={<AdminSystemPage/>}/>
      </Route>
      <Route path="*" element={<div className="empty-state"><h1>This chapter is missing.</h1><Link className="button primary" to="/">Back to Discover</Link></div>}/>
    </Route>
  </Routes></div></OnboardingGate></BrowserRouter></AuthProvider></ThemeProvider></QueryClientProvider>
}
