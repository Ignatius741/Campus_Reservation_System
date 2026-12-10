import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Skyline from '../components/Skyline'
export default function Login() {
  const nav = useNavigate()
  const [who, setWho] = useState(() => sessionStorage.getItem('who') || 'user')
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [msg, setMsg] = useState(() => { const n = sessionStorage.getItem('notice'); sessionStorage.removeItem('notice'); return n ? { t: 'err', m: n } : null })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const pick = (w) => { setWho(w); setMode('login'); setMsg(null) }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name } } })
      setBusy(false)
      return setMsg(error ? { t: 'err', m: error.message } : { t: 'ok', m: 'Account created. You can log in now.' })
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
    if (error) { setBusy(false); return setMsg({ t: 'err', m: error.message }) }
    // The role is checked against the database, so choosing "Admin" can never grant admin access.
    const { data: p } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
    const role = p?.role || 'user'
    if (role !== who) {
      sessionStorage.setItem('who', role)
      sessionStorage.setItem('notice', role === 'admin' ? 'This is an admin account. Please choose "Admin" to log in.' : 'This account does not have admin access. Please choose "User" to log in.')
      await supabase.auth.signOut()
    } else {
      const landing = localStorage.getItem('landing')
      if (landing && landing !== '/') nav(landing, { replace: true })
    }
    setBusy(false)
  }
  return (
    <div className="auth">
      <section className="hero">
        <Skyline className="sky" />
        <div className="logo"><span className="mark">&#9679;</span>CampusSpace</div>
        <h1>Find study rooms, labs, and lecture halls in seconds.</h1>
        <p>See real-time availability, reserve classrooms, labs and courts, and track every request in one place. No more double-booked rooms.</p>
        <ul><li>IT Building &amp; campus rooms</li><li>Live availability</li><li>Instant conflict protection</li></ul>
      </section>
      <div className="formside">
        <form className="authform" onSubmit={submit}>
          <div className="logo2 formlogo"><span className="mark">&#9679;</span>CampusSpace</div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted">{who === 'admin' ? 'Administrator access for facilities staff.' : mode === 'login' ? 'Log in to manage your reservations.' : 'Sign up to start reserving facilities.'}</p>
          <p className="lbl">I am logging in as</p>
          <div className="roles" role="group" aria-label="Account type">
            <button type="button" className={who === 'user' ? 'on' : ''} onClick={() => pick('user')}><b>User</b><small>Student, faculty or org officer</small></button>
            <button type="button" className={who === 'admin' ? 'on' : ''} onClick={() => pick('admin')}><b>Admin</b><small>Facilities office staff</small></button>
          </div>
          {mode === 'signup' && <label>Full name<input required minLength={2} value={f.name} onChange={set('name')} /></label>}
          <label>Email<input type="email" required value={f.email} onChange={set('email')} /></label>
          <label>Password<input type="password" required minLength={6} value={f.password} onChange={set('password')} /></label>
          {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
          <button className="wide" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? `Log in as ${who === 'admin' ? 'Admin' : 'User'}` : 'Create account'}</button>
          {who === 'user'
            ? <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMsg(null) }}>{mode === 'login' ? "Don't have an account? Sign up" : 'Already registered? Log in'}</button>
            : <p className="note">Admin accounts are assigned by the system owner and cannot be created here.</p>}
        </form>
      </div>
    </div>
  )
}
