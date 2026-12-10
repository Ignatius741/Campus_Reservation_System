import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { friendly } from '../lib/util'
const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const lab = (m) => `${Math.floor(m / 60) % 12 || 12}:${pad(m % 60)} ${m < 720 ? 'AM' : 'PM'}`
const SLOTS = Array.from({ length: 27 }, (_, i) => 420 + i * 30) // 7:00 AM to 8:00 PM starts
const DURS = [[30, '30 min'], [60, '1 hr'], [90, '1.5 hrs'], [120, '2 hrs'], [180, '3 hrs'], [240, '4 hrs']]

function Calendar({ value, onPick }) {
  const [m, setM] = useState(() => { const d = new Date(`${value}T00:00:00`); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const today = ymd(new Date()), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
  const cells = [...Array(m.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1))]
  const go = (n) => setM(new Date(m.getFullYear(), m.getMonth() + n, 1))
  return (
    <div className="cal">
      <div className="calhead"><button type="button" className="ghost sm" onClick={() => go(-1)} aria-label="Previous month">‹</button>
        <b>{m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="ghost sm" onClick={() => go(1)} aria-label="Next month">›</button></div>
      <div className="calgrid">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <i key={i}>{d}</i>)}
        {cells.map((d, i) => d ? (
          <button type="button" key={i} disabled={ymd(d) < today} className={ymd(d) === value ? 'sel' : ymd(d) === today ? 'today' : ''} onClick={() => onPick(ymd(d))}>{d.getDate()}</button>
        ) : <span key={i} />)}</div>
    </div>
  )
}

export default function ReserveModal({ facility, initialDay, initialStart, initialDur, onClose, onDone }) {
  const { session, isAdmin } = useAuth()
  const [day, setDay] = useState(initialDay || ymd(new Date())), [bk, setBk] = useState([])
  const [start, setStart] = useState(initialStart ?? null), [dur, setDur] = useState(initialDur || 60)
  const [purpose, setPurpose] = useState(''), [att, setAtt] = useState(1), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    const s = new Date(`${day}T00:00:00`), e = new Date(`${day}T23:59:59`)
    supabase.from('facility_bookings').select('*').eq('facility_id', facility.id)
      .lt('start_time', e.toISOString()).gt('end_time', s.toISOString()).then(({ data }) => setBk(data || []))
  }, [day, facility.id])
  const at = (m) => new Date(`${day}T${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`)
  const free = (m) => {
    const s = at(m).getTime(), e = s + dur * 60000
    return s > Date.now() && m + dur <= 1260 && !bk.some((b) => new Date(b.start_time).getTime() < e && new Date(b.end_time).getTime() > s)
  }
  const chosen = start != null && free(start) ? start : null
  async function submit(e) {
    e.preventDefault(); setErr('')
    if (chosen == null) return setErr('Please pick an available start time.')
    setBusy(true)
    const { error } = await supabase.from('reservations').insert({
      user_id: session.user.id, facility_id: facility.id, start_time: at(chosen).toISOString(),
      end_time: new Date(at(chosen).getTime() + dur * 60000).toISOString(), purpose, attendees: Number(att), status: isAdmin ? 'approved' : 'pending' })
    setBusy(false)
    if (error) return setErr(friendly(error))
    onDone(isAdmin ? 'Reservation created and approved.' : 'Request submitted. An admin will review it.')
  }
  const nice = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  return (
    <div className="modal" onClick={onClose}>
      <form className="dlg wide" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>Reserve {facility.name}</h3><p className="muted">{facility.floors?.buildings?.name} · {facility.floors?.name} · up to {facility.capacity} people</p>
        <div className="resgrid">
          <div><p className="lbl">1. Pick a date</p><Calendar value={day} onPick={(d) => { setDay(d); setStart(null) }} />
            <p className="lbl">2. How long?</p><div className="chips">{DURS.map(([m, t]) => <button type="button" key={m} className={`pill ${dur === m ? 'on' : ''}`} onClick={() => setDur(m)}>{t}</button>)}</div></div>
          <div><p className="lbl">3. Pick a start time <small className="inl">{nice}</small></p>
            <div className="slots">{SLOTS.map((m) => <button type="button" key={m} disabled={!free(m)} className={`slot ${chosen === m ? 'on' : ''}`} onClick={() => setStart(m)}>{lab(m)}</button>)}</div>
            <p className="hint">Greyed-out times are taken, in the past, or too late for your chosen length.</p></div>
        </div>
        {chosen != null && <p className="summary"><b>{nice}</b> · {lab(chosen)} to {lab(chosen + dur)}</p>}
        <div className="two"><label>Purpose<input required minLength={3} placeholder="e.g. Org meeting" value={purpose} onChange={(e) => setPurpose(e.target.value)} /></label>
          <label>Attendees<input type="number" min="1" max={facility.capacity} required value={att} onChange={(e) => setAtt(e.target.value)} /></label></div>
        {err && <p className="alert err">{err}</p>}
        <div className="row"><button disabled={busy}>{busy ? 'Saving...' : isAdmin ? 'Create reservation' : 'Submit request'}</button><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </div>
  )
}
