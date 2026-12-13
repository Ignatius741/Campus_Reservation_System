import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './Auth'
import { supabase } from './lib/supabase'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Facilities from './pages/Facilities'
import Schedule from './pages/Schedule'
import Reservations from './pages/Reservations'
import Avatar from './components/Avatar'
import Settings from './pages/Settings'
import Maintenance from './pages/Maintenance'
import Notifications from './components/Notifications'
import { Ico } from './components/Icons'
import { getTheme, setTheme } from './lib/theme'

export default function App() {
  const { session, profile, loading, isAdmin } = useAuth()
  const loc = useLocation(), go = useNavigate()
  const [count, setCount] = useState(0), [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [loc.pathname])
  useEffect(() => { if (session && loc.pathname === '/' && localStorage.getItem('landing') === '/rooms') go('/rooms', { replace: true }) }, [session])
  const flip = () => { const n = dark ? 'light' : 'dark'; setTheme(n); setDark(!dark) }
  useEffect(() => {
    if (!session) return
    let query = supabase.from('reservations').select('id', { count: 'exact', head: true }).in('status', isAdmin ? ['pending'] : ['pending', 'approved'])
    if (!isAdmin) query = query.gte('end_time', new Date().toISOString())
    query.then(({ count: c }) => setCount(c || 0))
  }, [session, isAdmin, loc.pathname])
  if (loading) return <p className="center muted">Loading...</p>
  if (!session) return <Login />
  const initials = (profile?.full_name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="logo2"><span className="mark">&#9679;</span>CampusSpace</Link>
        <nav>
          <NavLink to="/" end>Live Schedule</NavLink><NavLink to="/rooms">Explore Rooms</NavLink><NavLink to="/reservations">{isAdmin ? 'Requests' : 'My Bookings'}</NavLink>
          <NavLink to="/maintenance">Maintenance</NavLink>{isAdmin && <NavLink to="/dashboard">Dashboard</NavLink>}
        </nav>
        <div className="hactions">
          <div className="rolepill" title="Your role"><span className={isAdmin ? '' : 'on'}>User</span><span className={isAdmin ? 'on' : ''}>Admin</span></div>
          <button className="iconbtn" onClick={flip} aria-label="Toggle dark mode"><Ico n={dark ? 'sun' : 'moon'} s={18} /></button>
          <Notifications />
          <div className="pmenu-wrap"><button className={`avatar ${menu ? 'ring' : ''}`} onClick={() => setMenu(!menu)} aria-label="Profile menu" aria-expanded={menu}><Avatar profile={profile} /></button>
            {menu && <><div className="pmenu-back" onClick={() => setMenu(false)} /><div className="pmenu" role="menu">
              <div className="pm-head"><span className="avatar"><Avatar profile={profile} /></span><div><b>{profile?.full_name}</b><small>{isAdmin ? 'Admin' : 'User'} · {session.user.email}</small></div></div>
              <Link to="/settings" className="on">Settings</Link><Link to="/reservations">{isAdmin ? 'Requests' : 'My Bookings'}</Link>
              <button className="pm-out" onClick={() => supabase.auth.signOut()}>Log out</button></div></>}</div>
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Schedule />} /><Route path="/rooms" element={<Facilities />} /><Route path="/schedule" element={<Navigate to="/" />} /><Route path="/settings" element={<Settings />} /><Route path="/maintenance" element={<Maintenance />} /><Route path="/dashboard" element={isAdmin ? <Dashboard /> : <Navigate to="/" />} />
          <Route path="/facilities" element={<Navigate to="/rooms" />} /><Route path="/reservations" element={<Reservations />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  )
}
