import { useRef, useState } from 'react'
import { useAuth } from '../Auth'
import { supabase } from '../lib/supabase'
import { useUI } from '../components/UI'
import { getTheme, setTheme } from '../lib/theme'
import Avatar from '../components/Avatar'
import { Ico } from '../components/Icons'
export default function Settings() {
  const { session, profile, isAdmin, refresh } = useAuth(), { toast } = useUI(), setPm = (x) => x && toast(x.t, x.m)
  const [theme, setT] = useState(getTheme()), [pref, setPref] = useState(() => ({ landing: localStorage.getItem('landing') || '/', tf: localStorage.getItem('tf') || '12' })), [saved, setSaved] = useState(false)
  const [name, setName] = useState(profile?.full_name || ''), [photo, setPhoto] = useState(profile?.avatar_url || null), [busy, setBusy] = useState(false)
  const file = useRef(null)
  const pick = (t) => { setT(t); setTheme(t) }
  const save = () => { localStorage.setItem('landing', pref.landing); localStorage.setItem('tf', pref.tf); setSaved(true); setTimeout(() => setSaved(false), 2000) }
  function onFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) return setPm({ t: 'err', m: 'Please choose an image file (JPG or PNG).' })
    const url = URL.createObjectURL(f), img = new Image()
    img.onload = () => { // crop to a square and shrink so it stays small
      const s = 256, c = document.createElement('canvas'), m = Math.min(img.width, img.height); c.width = c.height = s
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s)
      setPhoto(c.toDataURL('image/jpeg', 0.82)); setPm({ t: 'ok', m: 'Photo ready. Click "Save profile" to keep it.' }); URL.revokeObjectURL(url)
    }
    img.onerror = () => setPm({ t: 'err', m: 'That image could not be read. Try another one.' })
    img.src = url
  }
  async function saveProfile() {
    const n = name.trim()
    if (n.length < 2) return setPm({ t: 'err', m: 'Your name needs at least 2 characters.' })
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ full_name: n, avatar_url: photo }).eq('id', session.user.id)
    setBusy(false)
    if (error) return setPm({ t: 'err', m: error.message })
    await refresh(); setPm({ t: 'ok', m: 'Profile saved.' })
  }
  return (
    <>
      <div className="head"><div><h1>Settings</h1><p className="muted">Manage your profile, account and how CampusSpace looks.</p></div></div>
      <div className="setgrid">
        <nav className="setmenu"><a href="#profile" className="on">Profile</a><a href="#account">Account & security</a><a href="#prefs">Website preferences</a></nav>
        <div className="setcards">
          <section className="card" id="profile"><h3>Profile</h3><p className="muted">How you appear to others on campus.</p>
            <div className="row" style={{ margin: '18px 0', gap: 16 }}>
              <span className="avatar" style={{ width: 84, height: 84, fontSize: '1.6rem' }}><Avatar profile={{ full_name: name, avatar_url: photo }} /></span>
              <div><span className={`tag ${isAdmin ? 'pending' : 'approved'}`}>{isAdmin ? 'Admin' : 'User'}</span>
                <div className="row"><input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
                  <button className="ghost sm" onClick={() => file.current.click()}><Ico n="cam" s={14} /> Upload photo</button>
                  {photo && <button className="ghost sm" onClick={() => { setPhoto(null); setPm({ t: 'ok', m: 'Photo removed. Click "Save profile" to keep this.' }) }}>Remove photo</button>}</div></div></div>
            <div className="fields"><label>Full name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label><label>Email<input readOnly value={session?.user?.email || ''} /></label></div>
            <p className="hint">You can change your name any time. It shows in the header and on your bookings.</p>
            <div className="row"><button disabled={busy} onClick={saveProfile}><Ico n="check" s={15} /> {busy ? 'Saving...' : 'Save profile'}</button></div></section>
          <section className="card" id="account"><h3>Account & security</h3>
            <div className="row"><button className="ghost" onClick={() => session?.user?.email && supabase.auth.resetPasswordForEmail(session.user.email).then(() => toast('ok', 'Password reset email sent. Check your inbox.'))}>Change password</button>
              <button className="danger" onClick={() => supabase.auth.signOut()}>Log out</button></div></section>
          <section className="card" id="prefs"><h3>Website preferences</h3><p className="muted">Theme, defaults and display.</p>
            <div className="themes" style={{ margin: '18px 0' }}>{[['light', 'Light', 'l'], ['dark', 'Dark', 'd'], ['system', 'Match system', 's']].map(([k, l, c]) => (
              <button key={k} className={`theme ${theme === k ? 'on' : ''}`} onClick={() => pick(k)}><i className={c} />{l}</button>))}</div>
            <div className="fields"><label>Default landing page<select value={pref.landing} onChange={(e) => setPref({ ...pref, landing: e.target.value })}><option value="/">Live Schedule</option><option value="/rooms">Explore Rooms</option></select></label>
              <label>Time format<select value={pref.tf} onChange={(e) => setPref({ ...pref, tf: e.target.value })}><option value="12">12-hour</option><option value="24">24-hour</option></select></label></div>
            <div className="row"><button onClick={save}>Save changes</button>{saved && <span className="muted">Saved.</span>}</div></section>
        </div>
      </div>
    </>
  )
}
