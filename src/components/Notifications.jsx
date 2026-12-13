import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { Ico } from './Icons'
const when = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4)); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hour${m >= 120 ? 's' : ''} ago` : new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }
const slot = (d) => new Date(d).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const ICON = { ok: ['check', 'ok'], bad: ['x', 'bad'], fix: ['wr', 'ok'], warn: ['alert', 'warn'] }

// Bell + notifications panel. Items are worked out from your reservations and maintenance reports; "read" is remembered in this browser.
export default function Notifications() {
  const { session, isAdmin } = useAuth(), nav = useNavigate(), loc = useLocation(), uid = session.user.id, key = `notif_read_${uid}`
  const [open, setOpen] = useState(false), [items, setItems] = useState([]), [tab, setTab] = useState('all')
  const [read, setRead] = useState(() => { try { return JSON.parse(localStorage.getItem(key) || '[]') } catch { return [] } })
  const load = useCallback(async () => {
    const out = []
    const { data: res } = await supabase.from('reservations').select('id, status, start_time, created_at, facilities(name, floor)').eq('user_id', uid).in('status', ['approved', 'rejected']).order('created_at', { ascending: false }).limit(6)
    ;(res || []).forEach((r) => out.push({ id: `res-${r.id}-${r.status}`, kind: r.status === 'approved' ? 'ok' : 'bad', title: r.status === 'approved' ? 'Reservation approved' : 'Reservation rejected', text: `${r.facilities?.name} · ${r.facilities?.floor} — ${slot(r.start_time)}`, at: r.created_at, to: '/reservations' }))
    const { data: iss } = await supabase.from('maintenance_issues').select('id, status, problem, reported_at, fixed_at, equipment_types(name), facilities(name, floor)').eq('reported_by', uid).in('status', ['in_progress', 'fixed']).order('reported_at', { ascending: false }).limit(5)
    ;(iss || []).forEach((i) => out.push({ id: `iss-${i.id}-${i.status}`, kind: i.status === 'fixed' ? 'fix' : 'warn', title: i.status === 'fixed' ? 'Issue fixed' : 'Repair started', text: `${i.facilities?.name} · ${i.equipment_types?.name}${i.status === 'fixed' ? ' is working again' : ' is being repaired'}`, at: i.fixed_at || i.reported_at, to: '/maintenance' }))
    if (isAdmin) {
      const p = await supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('status', 'pending')
      if (p.count) out.push({ id: `pending-${p.count}`, kind: 'warn', title: `${p.count} request${p.count > 1 ? 's' : ''} need approval`, text: 'Open Requests to approve or reject them.', at: new Date().toISOString(), to: '/reservations' })
      const o = await supabase.from('maintenance_issues').select('id', { count: 'exact', head: true }).eq('status', 'open')
      if (o.count) out.push({ id: `open-${o.count}`, kind: 'warn', title: `${o.count} open maintenance issue${o.count > 1 ? 's' : ''}`, text: 'Open Maintenance to start the repairs.', at: new Date().toISOString(), to: '/maintenance' })
    }
    setItems(out.sort((a, b) => new Date(b.at) - new Date(a.at)))
  }, [uid, isAdmin])
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [load, loc.pathname])
  useEffect(() => setOpen(false), [loc.pathname])
  const unread = items.filter((i) => !read.includes(i.id)), shown = tab === 'unread' ? unread : items
  const save = (ids) => { setRead(ids); localStorage.setItem(key, JSON.stringify(ids)) }
  const go = (i) => { if (!read.includes(i.id)) save([...read, i.id]); setOpen(false); nav(i.to) }
  return (
    <div className="pmenu-wrap">
      <button className={`iconbtn ${open ? 'ring' : ''}`} onClick={() => { setOpen(!open); if (!open) load() }} aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ''}`} aria-expanded={open}><Ico n="bell" s={18} />{unread.length > 0 && <b>{unread.length}</b>}</button>
      {open && <><div className="pmenu-back" onClick={() => setOpen(false)} />
        <div className="npanel" role="dialog" aria-label="Notifications">
          <div className="nhead"><b>Notifications</b><button className="link" onClick={() => save(items.map((i) => i.id))} disabled={!unread.length}>Mark all as read</button></div>
          <div className="ntabs"><button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>All</button><button className={tab === 'unread' ? 'on' : ''} onClick={() => setTab('unread')}>Unread{unread.length ? ` · ${unread.length}` : ''}</button></div>
          <div className="nlist">{shown.length === 0 && <p className="muted pad">{tab === 'unread' ? 'You are all caught up.' : 'No notifications yet. Updates about your reservations and repairs appear here.'}</p>}
            {shown.map((i) => (
              <button key={i.id} className={`nitem ${read.includes(i.id) ? '' : 'new'}`} onClick={() => go(i)}>
                <span className={`nic ${ICON[i.kind][1]}`}><Ico n={ICON[i.kind][0]} s={18} /></span>
                <span className="ntx"><b>{i.title}</b><small>{i.text}</small><em>{when(i.at)}</em></span>{!read.includes(i.id) && <i className="udot" />}</button>))}</div>
          <Link className="nfoot" to="/reservations" onClick={() => setOpen(false)}>View all bookings</Link></div></>}
    </div>
  )
}
