import { Fragment, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { useUI } from '../components/UI'
import { todayStr, byFloor, EQUIP } from '../lib/util'
import ReserveModal from '../components/ReserveModal'
import { Ico } from '../components/Icons'
const H0 = 7, H1 = 21, CAPS = [['1–4', 1, 4], ['5–15', 5, 15], ['16–40', 16, 40], ['40+', 41, 9999]]
const pad = (n) => String(n).padStart(2, '0')
const use24 = () => localStorage.getItem('tf') === '24'
const hh = (h) => { const H = Math.floor(h), m = Math.round((h % 1) * 60); return use24() ? `${pad(H)}:${pad(m)}` : `${H % 12 || 12}:${pad(m)} ${H < 12 ? 'AM' : 'PM'}` }
const hlab = (h) => (use24() ? `${pad(h)}:00` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`)
const OPTS = Array.from({ length: 29 }, (_, i) => H0 + i * 0.5)
const hr = (d) => { const x = new Date(d); return x.getHours() + x.getMinutes() / 60 }
const pct = (h) => `${((h - H0) / (H1 - H0)) * 100}%`
const tog = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const mondayOf = (s) => addDays(s, -((new Date(`${s}T12:00:00`).getDay() + 6) % 7))
const parts = (s) => { const d = new Date(`${s}T12:00:00`); return [d.toLocaleDateString(undefined, { weekday: 'short' }), d.getDate()] }
const clip = (h) => Math.min(H1, Math.max(H0, h))

export default function Schedule() {
  const [sp] = useSearchParams(), q = (sp.get('q') || '').toLowerCase()
  const { session } = useAuth(), { toast } = useUI()
  const [day, setDay] = useState(todayStr()), [view, setView] = useState('week'), [ws, setWs] = useState(9), [we, setWe] = useState(11)
  const [bld, setBld] = useState(() => localStorage.getItem('bld') || ''), [types, setTypes] = useState([]), [cap, setCap] = useState(null), [eq, setEq] = useState([]), [avail, setAvail] = useState(false)
  const [showF, setShowF] = useState(false), [facs, setFacs] = useState([]), [bk, setBk] = useState([]), [own, setOwn] = useState([])
  const [res, setRes] = useState(null), [pick, setPick] = useState(null), [err, setErr] = useState(''), [tick, setTick] = useState(0)
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i)), today = todayStr()
  useEffect(() => {
    supabase.from('facilities').select('*, buildings(name, floors(name, sort_order)), facility_equipment(condition, equipment_types(name))').then(({ data }) => setFacs(data || []))
  }, [])
  useEffect(() => {
    const s = new Date(`${view === 'week' ? week[0] : day}T00:00:00`).toISOString(), e = new Date(`${view === 'week' ? week[6] : day}T23:59:59`).toISOString()
    supabase.from('facility_bookings').select('*').lt('start_time', e).gt('end_time', s).then(({ data, error }) => (error ? setErr(error.message) : setBk(data || [])))
    supabase.from('reservations').select('facility_id, start_time, end_time').eq('user_id', session.user.id).in('status', ['pending', 'approved']).lt('start_time', e).gt('end_time', s).then(({ data }) => setOwn(data || []))
  }, [day, view, tick])
  useEffect(() => { if (facs.length && !facs.some((f) => String(f.building_id) === bld)) setBld(String(facs[0].building_id)) }, [facs, bld])

  const isToday = day === today, nowRaw = new Date().getHours() + new Date().getMinutes() / 60, nowH = Math.ceil(nowRaw * 2) / 2
  const mine = new Set(own.map((r) => `${r.facility_id}|${+new Date(r.start_time)}|${+new Date(r.end_time)}`))
  const items = (f, d = day) => {
    const s = new Date(`${d}T00:00:00`), e = new Date(`${d}T23:59:59`)
    return bk.filter((x) => x.facility_id === f.id && new Date(x.start_time) < e && new Date(x.end_time) > s).map((x) => ({
      k: mine.has(`${x.facility_id}|${+new Date(x.start_time)}|${+new Date(x.end_time)}`) ? 'mine' : x.status === 'approved' ? 'booked' : 'pending',
      a: new Date(x.start_time) < s ? H0 : clip(hr(x.start_time)), b: new Date(x.end_time) > e ? H1 : clip(hr(x.end_time)) })).sort((p, r) => p.a - r.a)
  }
  const segs = (f, d = day) => {
    if (f.status !== 'active') return [{ k: 'closed', a: H0, b: H1, label: f.status === 'maintenance' ? 'Under maintenance' : 'Closed' }]
    const from = d < today ? H1 : d === today ? nowH : 0, out = []; let cur = H0
    const gap = (a, b) => { a = Math.max(a, from); if (b - a >= 0.5) out.push({ k: 'free', a, b }) }
    items(f, d).forEach((it) => { gap(cur, it.a); out.push({ ...it, label: it.k === 'mine' ? 'Yours' : it.k === 'booked' ? 'Booked' : 'Pending' }); cur = Math.max(cur, it.b) })
    gap(cur, H1); return out
  }
  const freeIn = (f, a, b) => f.status === 'active' && (!isToday || a >= nowH) && items(f).every((i) => i.b <= a || i.a >= b)
  const busyNow = (f) => f.status !== 'active' || items(f).some((i) => i.a <= nowRaw && i.b > nowRaw)

  const rooms = facs.filter((f) => (!q || `${f.name} ${f.floor} ${f.buildings?.name} ${f.type}`.toLowerCase().includes(q)) && (!bld || f.building_id === Number(bld))
    && (!types.length || types.includes(f.type)) && (cap == null || (f.capacity >= CAPS[cap][1] && f.capacity <= CAPS[cap][2]))
    && eq.every((n) => (f.facility_equipment || []).some((x) => x.equipment_types?.name === n && x.condition === 'working')) && !(avail && isToday && busyNow(f))).sort(byFloor)
  const open = rooms.filter((f) => freeIn(f, ws, we)).length
  const typeList = [...new Set(facs.filter((f) => String(f.building_id) === bld).map((f) => f.type))], blds = [...new Map(facs.map((f) => [f.building_id, f.buildings?.name])).entries()]
  const reset = () => { setTypes([]); setCap(null); setEq([]); setAvail(false); setWs(9); setWe(11) }
  const book = (f, s) => {
    const inWin = ws >= s.a && we <= s.b && (!isToday || ws >= nowH), st = inWin ? ws : s.a
    setRes({ f, start: Math.round(st * 60), dur: inWin ? [240, 180, 120, 90, 60, 30].find((d) => d <= (we - ws) * 60) || 60 : 60 })
  }
  const nF = types.length + (cap != null ? 1 : 0) + eq.length + (avail ? 1 : 0)
  const nice = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const A = new Date(`${week[0]}T12:00:00`), B = new Date(`${week[6]}T12:00:00`), mon = (d) => d.toLocaleDateString(undefined, { month: 'short' })
  const wlabel = A.getMonth() === B.getMonth() ? `${mon(A)} ${A.getDate()} – ${B.getDate()}, ${B.getFullYear()}` : `${mon(A)} ${A.getDate()} – ${mon(B)} ${B.getDate()}, ${B.getFullYear()}`
  const thisWeek = week.includes(today)
  const floorRow = (f, i) => (i === 0 || rooms[i - 1].floor !== f.floor) && <div className={view === 'week' ? 'wrow wfloor' : 'srow floorrow'}><div className="sname floorlab">{f.floor.toUpperCase()}</div>{view === 'week' ? null : <div className="strack" />}</div>

  return (
    <div className="sched">
      <section>
        <div className="head"><div><h1>Live schedule</h1><p className="muted">{view === 'week' ? 'See the whole week at a glance. Click a day to open its hour-by-hour timeline and book a slot.' : 'Pick a day and time, then click a green slot to book it.'}</p></div>
          <button onClick={() => setPick(facs.find((f) => f.status === 'active')?.id || '')}>+ New booking</button></div>
        <div className="toolbar">
          <div className="fchips" style={{ alignItems: 'center' }}>
            <button className="ghost iconsq" onClick={() => setDay(addDays(day, -7))} aria-label="Previous week"><Ico n="left" s={16} /></button>
            <button className="ghost iconsq" onClick={() => setDay(addDays(day, 7))} aria-label="Next week"><Ico n="right" s={16} /></button>
            {view === 'week' ? <><b className="wlabel">{wlabel}</b><button className={`pill sm ${thisWeek ? 'on' : ''}`} onClick={() => setDay(today)}>This week</button></>
              : week.map((d) => { const [w, n] = parts(d); return <button key={d} className={`pill sm ${d === day ? 'on' : ''}`} onClick={() => setDay(d)}>{w} {n}</button> })}</div>
          <div className="seg"><button className={view === 'week' ? 'on' : ''} onClick={() => setView('week')}>Week</button><button className={view === 'day' ? 'on' : ''} onClick={() => setView('day')}>Day</button></div>
          {view === 'day' && <div className="needs"><span>I need a room from</span>
            <select value={ws} onChange={(e) => { const v = Number(e.target.value); setWs(v); if (we <= v) setWe(Math.min(H1, v + 1)) }}>{OPTS.slice(0, -1).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select><span>to</span>
            <select value={we} onChange={(e) => setWe(Number(e.target.value))}>{OPTS.filter((h) => h > ws).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select></div>}
          <div className="needs"><span>Building</span><select value={bld} onChange={(e) => { setBld(e.target.value); localStorage.setItem('bld', e.target.value); setTypes([]) }}>{blds.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></div>
          <button className={`ghost ${showF ? 'open' : ''}`} onClick={() => setShowF(!showF)}>Filters{nF > 0 && <b className="badge">{nF}</b>}</button>
        </div>
        {showF && <aside className="filt">
          <div className="fhead"><div><b>Filters</b><small>Show only the rooms that match what you need.</small></div><button className="link sm" onClick={reset}>Clear all</button></div>
          <div className="fgroup"><h4>Room type</h4><div className="fchips">{typeList.map((t) => <button key={t} className={`pill sm ${types.includes(t) ? 'on' : ''}`} onClick={() => setTypes(tog(types, t))}>{t}</button>)}</div></div>
          <div className="fgroup"><h4>Number of seats</h4><div className="fchips">{CAPS.map(([l], i) => <button key={l} className={`pill sm ${cap === i ? 'on' : ''}`} onClick={() => setCap(cap === i ? null : i)}>{l} seats</button>)}</div></div>
          <div className="fgroup"><h4>Must have</h4>{EQUIP.map((a) => <label className="chk" key={a}><input type="checkbox" checked={eq.includes(a)} onChange={() => setEq(tog(eq, a))} />{a} works</label>)}</div>
          <label className="sw"><span><b>Hide rooms in use right now</b><small>Only affects today</small></span><input type="checkbox" checked={avail} onChange={(e) => setAvail(e.target.checked)} /></label>
        </aside>}
        <p className="help">{view === 'week'
          ? <><b>How to read this:</b> each bar is one day, {hlab(H0)} to {hlab(H1)}. <span className="g">Green</span> = free · <span className="o">Orange</span> = waiting for approval · <span className="r">Red</span> = taken · <span className="m">Dark green</span> = yours.</>
          : <><b>How to read this:</b> <span className="g">Green</span> = free, click it to book · <span className="o">Orange</span> = waiting for admin approval · <span className="r">Red</span> = already taken · <span className="m">Dark green</span> = yours. Shaded columns are the hours you picked.</>}</p>
        {err && <p className="alert err">{err}</p>}
        {view === 'day' && <div className="skpis">
          <div className="skpi"><span className="ic">▦</span><div><small>Rooms shown</small><b>{rooms.length}</b> <em>in {blds.find(([id]) => String(id) === bld)?.[1] || 'this building'}</em></div></div>
          <div className="skpi"><span className="ic ok">✓</span><div><small>Open for this window</small><b>{open}</b> <em>rooms free {hh(ws)}–{hh(we)}</em></div></div>
          <div className="skpi"><span className="ic">◷</span><div><small>Selected time window</small><b>{hh(ws)}–{hh(we)}</b> <em>local time</em></div></div></div>}

        {view === 'week' ? (
          <div className="wk"><div className="wscroll"><div className="wk-in">
            <div className="wrow whead"><div className="sname">ROOM</div>{week.map((d) => { const [w, n] = parts(d); return <div key={d} className={`wd ${d === today ? 'today' : ''}`}>{w.toUpperCase()}<br /><b>{n}</b></div> })}</div>
            {rooms.map((f, i) => (
              <Fragment key={f.id}>{floorRow(f, i)}
                <div className="wrow"><div className="sname"><div><b>{f.name}</b><small>{f.type} · {f.capacity} seats</small></div></div>
                  {week.map((d) => {
                    const s = segs(f, d), past = d < today, closed = f.status !== 'active', free = s.filter((x) => x.k === 'free').reduce((n, x) => n + x.b - x.a, 0)
                    return (
                      <button key={d} className={`wcell ${past ? 'past' : ''} ${d === today ? 'today' : ''}`} title={`${d}: open the hour-by-hour timeline`} onClick={() => { setDay(d); setView('day') }}>
                        <span className="wbar">{s.filter((x) => x.k !== 'free').map((x, k) => <i key={k} className={x.k} style={{ left: pct(x.a), width: `${((x.b - x.a) / (H1 - H0)) * 100}%` }} />)}</span>
                        <small className={`wtxt ${!past && !closed && free <= 2 ? 'full' : ''}`}>{closed ? (f.status === 'maintenance' ? 'Maintenance' : 'Closed') : past ? 'Past' : free <= 2 ? 'Almost full' : `${Math.round(free * 10) / 10} h free`}{s.some((x) => x.k === 'mine') ? ' · yours' : ''}</small>
                      </button>)
                  })}</div></Fragment>))}
            {rooms.length === 0 && <p className="muted pad">{facs.length ? 'No rooms match your filters.' : 'No rooms yet. An admin can add rooms on the Explore Rooms page.'}</p>}
          </div></div><div className="gfoot"><span><Ico n="info" s={14} /> Click any day to open its timeline. Days that already passed are greyed out.</span><span>Showing {rooms.length} rooms</span></div></div>
        ) : (
          <div className="sgrid">
            <div className="gtop"><div className="dn"><button className="ghost iconsq" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day"><Ico n="left" s={16} /></button><button className="ghost iconsq" onClick={() => setDay(addDays(day, 1))} aria-label="Next day"><Ico n="right" s={16} /></button>
              <b>{nice}</b>{isToday && <span className="chip">Today</span>}</div>
              <p className="lg"><span><u className="free" />Available</span><span><u className="pending" />Pending approval</span><span><u className="booked" />Booked</span><span><u className="mine" />Yours</span></p></div>
            <div className="sscroll"><div className="sg-in">
              <div className="srow shead"><div className="sname">SPACE / CAPACITY</div><div className="strack">{Array.from({ length: H1 - H0 }, (_, i) => H0 + i).map((h) =>
                <span key={h} className={`hcell ${h >= ws && h < we ? 'hot' : ''}`} style={{ left: pct(h) }}>{hlab(h)}</span>)}</div></div>
              {rooms.map((f, i) => (
                <Fragment key={f.id}>{floorRow(f, i)}
                  <div className="srow">
                    <div className="sname"><div><b>{f.name}</b><small>{f.type} · {f.capacity} seats</small></div><span className="cap">{f.capacity}</span></div>
                    <div className="strack">{day <= today && (day < today || nowH > H0) && <i className="past" title="Time already passed" style={{ left: 0, width: `${((day < today ? H1 - H0 : Math.min(nowH, H1) - H0) / (H1 - H0)) * 100}%` }} />}
                      <i className="band" style={{ left: pct(ws), width: `${((we - ws) / (H1 - H0)) * 100}%` }} />
                      {segs(f).map((s, i) => { const st = { left: `calc(${pct(s.a)} + 2px)`, width: `calc(${((s.b - s.a) / (H1 - H0)) * 100}% - 4px)` }
                        return s.k === 'free'
                          ? <button key={i} className="blk free" style={st} title={`Free ${hh(s.a)} to ${hh(s.b)}. Click to book.`} onClick={() => book(f, s)}>{s.b - s.a >= 1.5 ? '+ Available' : '+'}</button>
                          : <div key={i} className={`blk ${s.k}`} style={st} title={`${s.label} ${hh(s.a)} to ${hh(s.b)}`}>{s.b - s.a >= 1 ? s.label : ''}</div> })}</div>
                  </div></Fragment>))}
              {rooms.length === 0 && <p className="muted pad">{facs.length ? 'No rooms match your filters.' : 'No rooms yet. An admin can add rooms on the Explore Rooms page.'}</p>}
            </div></div>
            <div className="gfoot"><span>Campus local time · {hh(H0)}–{hh(H1)}</span><span>Showing {rooms.length} rooms</span></div>
          </div>)}
      </section>
      {pick !== null && (
        <div className="modal" onClick={() => setPick(null)}><form className="dlg" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const f = facs.find((x) => x.id === Number(pick)); setPick(null); if (f) setRes({ f, start: null, dur: 60 }) }}>
          <h3>New booking</h3><label>Which room?<select required value={pick} onChange={(e) => setPick(e.target.value)}>{facs.filter((f) => f.status === 'active' && String(f.building_id) === bld).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.floor}</option>)}</select></label>
          <div className="row"><button>Continue</button><button type="button" className="ghost" onClick={() => setPick(null)}>Cancel</button></div></form></div>)}
      {res && <ReserveModal facility={res.f} initialDay={day} initialStart={res.start} initialDur={res.dur} onClose={() => setRes(null)}
        onDone={(m) => { toast('ok', m); setRes(null); setTick((t) => t + 1) }} />}
    </div>
  )
}
