import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { fmt } from '../lib/util'
import Skyline from '../components/Skyline'
const L = { pending: 'Pending requests', upcoming: 'Upcoming reservations', today: 'Happening today', facilities: 'Active facilities' }
export default function Dashboard() {
  const { profile, isAdmin } = useAuth()
  const [kpi, setKpi] = useState(null), [top, setTop] = useState([]), [next, setNext] = useState([]), [err, setErr] = useState('')
  useEffect(() => {
    supabase.from('dashboard_summary').select('*').then(({ data, error }) => error ? setErr(error.message) : setKpi(data))
    supabase.from('top_facilities').select('*').then(({ data }) => setTop(data || []))
    supabase.from('reservations').select('*, facilities(name, floors(name))').eq('status', 'approved').gte('start_time', new Date().toISOString())
      .order('start_time').limit(5).then(({ data }) => setNext(data || []))
  }, [])
  const max = Math.max(1, ...top.map((t) => t.bookings))
  return (
    <>
      <div className="banner"><Skyline className="sky" /><div><h1>Hello, {profile?.full_name?.split(' ')[0]}</h1>
        <p>{isAdmin ? 'Overview of all campus reservations.' : 'Your reservations and campus availability.'}</p></div>
        <Link className="btn light" to="/">Reserve a facility</Link></div>
      {err && <p className="alert err">{err}</p>}
      <div className="kpis">{kpi?.map((r) => <div className="kpi" key={r.metric}><span>{L[r.metric]}</span><b>{r.total}</b></div>)}</div>
      <div className="grid2">
        <section className="card"><h3>Next approved reservations</h3>
          {next.length === 0 ? <p className="muted">Nothing scheduled yet.</p> : next.map((r) => (
            <div className="li" key={r.id}><div><b>{r.facilities?.name} <span className="muted">· {r.facilities?.floors?.name}</span></b><small>{r.purpose}</small></div><span className="muted">{fmt(r.start_time, r.end_time)}</span></div>))}
        </section>
        <section className="card"><h3>Most booked facilities</h3>
          {top.map((t) => (<div className="bar" key={t.id}><span>{t.name}</span><i style={{ width: `${(t.bookings / max) * 100}%` }} /><em>{t.bookings}</em></div>))}
        </section>
      </div>
    </>
  )
}
