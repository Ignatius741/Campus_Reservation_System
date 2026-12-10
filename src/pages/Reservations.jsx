import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { fmt, friendly } from '../lib/util'
export default function Reservations() {
  const { isAdmin, session } = useAuth()
  const [rows, setRows] = useState([]), [status, setStatus] = useState(''), [q, setQ] = useState('')
  const [loading, setLoading] = useState(true), [msg, setMsg] = useState(null)
  const load = useCallback(async () => {
    let query = supabase.from('reservations').select('*, facilities(name, floors(name, buildings(name))), profiles(full_name)').order('start_time', { ascending: false })
    if (status) query = query.eq('status', status)
    if (q.trim()) query = query.ilike('purpose', `%${q.trim()}%`)
    const { data, error } = await query
    if (error) setMsg({ t: 'err', m: error.message }); else setRows(data)
    setLoading(false)
  }, [status, q])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  async function setSt(r, s, ask) {
    if (ask && !window.confirm(ask)) return
    const { error } = await supabase.from('reservations').update({ status: s }).eq('id', r.id)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: `Reservation ${s}.` }); load() }
  }
  async function del(r) {
    if (!window.confirm('Delete this reservation? This cannot be undone.')) return
    const { error } = await supabase.from('reservations').delete().eq('id', r.id)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: 'Reservation deleted.' }); load() }
  }
  return (
    <>
      <div className="head"><div><h1>{isAdmin ? 'Booking requests' : 'My bookings'}</h1>
        <p className="muted">{isAdmin ? 'Review and manage every request.' : 'Track the status of your requests.'}</p></div></div>
      <div className="stats"><div className="stat"><b>{rows.filter((r) => r.status === 'approved' && new Date(r.end_time) > new Date()).length}</b><span>Upcoming</span></div>
        <div className="stat"><b>{rows.filter((r) => r.status === 'pending').length}</b><span>Pending approval</span></div><div className="stat"><b>{rows.length}</b><span>Total shown</span></div></div>
      <div className="filters two">
        <input placeholder="Search by purpose..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>
          {['pending', 'approved', 'rejected', 'cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      {loading ? <p className="muted">Loading reservations...</p> : rows.length === 0 ? <p className="muted">No reservations found.</p> : (
        <div className="scroll"><table>
          <thead><tr><th>Facility</th>{isAdmin && <th>Requested by</th>}<th>When</th><th>Purpose</th><th>Status</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.facilities?.name}</b><br /><small className="muted">{r.facilities?.floors?.buildings?.name} · {r.facilities?.floors?.name}</small></td>
              {isAdmin && <td>{r.profiles?.full_name}</td>}
              <td>{fmt(r.start_time, r.end_time)}</td><td>{r.purpose}<br /><small className="muted">{r.attendees} attendees</small></td>
              <td><span className={`tag ${r.status}`}>{r.status}</span></td>
              <td><div className="row">
                {isAdmin && r.status === 'pending' && <><button onClick={() => setSt(r, 'approved')}>Approve</button><button className="danger" onClick={() => setSt(r, 'rejected')}>Reject</button></>}
                {['pending', 'approved'].includes(r.status) && <button className="ghost" onClick={() => setSt(r, 'cancelled', 'Cancel this reservation?')}>Cancel</button>}
                {(isAdmin || (r.user_id === session.user.id && (r.status !== 'approved' || new Date(r.start_time) > new Date()))) && <button className="danger" onClick={() => del(r)}>Delete</button>}
              </div></td>
            </tr>))}</tbody>
        </table></div>)}
    </>
  )
}
