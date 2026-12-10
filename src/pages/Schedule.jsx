import { Fragment, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { todayStr, byFloor, EQUIP } from '../lib/util'
import ReserveModal from '../components/ReserveModal'
const H0 = 7, H1 = 21, CAPS = [['1–4', 1, 4], ['5–15', 5, 15], ['16–40', 16, 40], ['40+', 41, 9999]]
const pad = (n) => String(n).padStart(2, '0')
const use24 = () => localStorage.getItem('tf') === '24'
const hh = (h) => { const H = Math.floor(h), m = Math.round((h % 1) * 60); return use24() ? `${pad(H)}:${pad(m)}` : `${H % 12 || 12}:${pad(m)} ${H < 12 ? 'AM' : 'PM'}` }
const hlab = (h) => (use24() ? `${pad(h)}:00` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`)
const OPTS = Array.from({ length: 29 }, (_, i) => H0 + i * 0.5)
const hr = (d) => { const x = new Date(d); return x.getHours() + x.getMinutes() / 60 }
const pct = (h) => `${((h - H0) / (H1 - H0)) * 100}%`
const tog = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

export default function Schedule() {
  const [sp] = useSearchParams(), q = (sp.get('q') || '').toLowerCase()
  const [day, setDay] = useState(todayStr()), [ws, setWs] = useState(9), [we, setWe] = useState(11)
  const [bld, setBld] = useState(() => localStorage.getItem('bld') || ''), [types, setTypes] = useState([]), [cap, setCap] = useState(null), [eq, setEq] = useState([]), [avail, setAvail] = useState(false)
  const [showF, setShowF] = useState(false), [facs, setFacs] = useState([]), [bk, setBk] = useState([])
  const [res, setRes] = useState(null), [pick, setPick] = useState(null), [msg, setMsg] = useState(null), [err, setErr] = useState(''), [tick, setTick] = useState(0)
  useEffect(() => {
    supabase.from('facilities').select('*, floors(id, name, sort_order, building_id, buildings(id, name)), facility_equipment(name, condition)').then(({ data }) => setFacs(data || []))
  }, [])
  useEffect(() => {
    const s = new Date(`${day}T00:00:00`), e = new Date(`${day}T23:59:59`)
    supabase.from('facility_bookings').select('*').lt('start_time', e.toISOString()).gt('end_time', s.toISOString())
      .then(({ data, error }) => (error ? setErr(error.message) : setBk(data || [])))
  }, [day, tick])

  useEffect(() => { if (facs.length && !facs.some((f) => String(f.floors?.building_id) === bld)) setBld(String(facs[0].floors?.building_id)) }, [facs, bld])
  const isToday = day === todayStr(), nowRaw = new Date().getHours() + new Date().getMinutes() / 60
  const nowH = isToday ? Math.ceil(nowRaw * 2) / 2 : 0
  const dS = new Date(`${day}T00:00:00`), dE = new Date(`${day}T23:59:59`), clip = (h) => Math.min(H1, Math.max(H0, h))
  const items = (f) => bk.filter((x) => x.facility_id === f.id).map((x) => ({ id: x.id, k: x.status === 'approved' ? 'booked' : 'pending',
    a: new Date(x.start_time) < dS ? H0 : clip(hr(x.start_time)), b: new Date(x.end_time) > dE ? H1 : clip(hr(x.end_time)) })).sort((p, r) => p.a - r.a)
  const segs = (f) => {
    if (f.status !== 'active') return [{ k: 'closed', a: H0, b: H1, label: f.status === 'maintenance' ? 'Under maintenance' : 'Closed' }]
    const out = []; let cur = H0
    const gap = (a, b) => { a = Math.max(a, nowH); if (b - a >= 0.5) out.push({ k: 'free', a, b }) }
    items(f).forEach((it) => { gap(cur, it.a); out.push({ ...it, label: it.k === 'booked' ? 'Booked' : 'Pending' }); cur = Math.max(cur, it.b) })
    gap(cur, H1); return out
  }
  const freeIn = (f, a, b) => f.status === 'active' && a >= nowH && items(f).every((i) => i.b <= a || i.a >= b)
  const busyNow = (f) => f.status !== 'active' || items(f).some((i) => i.a <= nowRaw && i.b > nowRaw)

  const rooms = facs.filter((f) => (!q || `${f.name} ${f.floors?.name || ''} ${f.floors?.buildings?.name || ''} ${f.type}`.toLowerCase().includes(q)) && (!bld || f.floors?.building_id === Number(bld))
    && (!types.length || types.includes(f.type)) && (cap == null || (f.capacity >= CAPS[cap][1] && f.capacity <= CAPS[cap][2]))
    && eq.every((n) => (f.facility_equipment || []).some((x) => x.name === n && x.condition === 'working')) && !(avail && isToday && busyNow(f))).sort(byFloor)
  const open = rooms.filter((f) => freeIn(f, ws, we)).length
  const typeList = [...new Set(facs.filter((f) => String(f.floors?.building_id) === bld).map((f) => f.type))], blds = [...new Map(facs.map((f) => [f.floors?.building_id, f.floors?.buildings?.name])).entries()]
  const shift = (n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); setDay(d.toLocaleDateString('en-CA')) }
  const reset = () => { setTypes([]); setCap(null); setEq([]); setAvail(false); setDay(todayStr()); setWs(9); setWe(11) }
  const book = (f, s) => {
    const inWin = ws >= s.a && we <= s.b && ws >= nowH, st = inWin ? ws : s.a
    setRes({ f, start: Math.round(st * 60), dur: inWin ? [240, 180, 120, 90, 60, 30].find((d) => d <= (we - ws) * 60) || 60 : 60 })
  }
  const nF = types.length + (cap != null ? 1 : 0) + eq.length + (avail ? 1 : 0)
  const nice = new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA')

  return (
    <div className="sched">
      
      <section>
        <div className="head"><div><h1>Live schedule</h1><p className="muted">See every room hour by hour and book an open slot.</p></div>
          <button onClick={() => setPick(facs.find((f) => f.status === 'active')?.id || '')}>+ New booking</button></div>
        <div className="toolbar">
          <div className="fchips"><button className={`pill sm ${day === todayStr() ? 'on' : ''}`} onClick={() => setDay(todayStr())}>Today</button><button className={`pill sm ${day === tomorrow ? 'on' : ''}`} onClick={() => setDay(tomorrow)}>Tomorrow</button>
            <input className="dpick" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></div>
          <div className="needs"><span>I need a room from</span>
            <select value={ws} onChange={(e) => { const v = Number(e.target.value); setWs(v); if (we <= v) setWe(Math.min(H1, v + 1)) }}>{OPTS.slice(0, -1).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select><span>to</span>
            <select value={we} onChange={(e) => setWe(Number(e.target.value))}>{OPTS.filter((h) => h > ws).map((h) => <option key={h} value={h}>{hh(h)}</option>)}</select></div>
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
        <p className="help"><b>How to read this:</b> <span className="g">Green</span> = free, click it to book · <span className="o">Orange</span> = waiting for admin approval · <span className="r">Red</span> = already taken. The shaded columns are the hours you picked.</p>
        <div className="skpis">
          <div className="skpi"><span className="ic">▦</span><div><small>Rooms shown</small><b>{rooms.length}</b> <em>across {new Set(rooms.map((f) => f.floors?.building_id)).size} buildings</em></div></div>
          <div className="skpi"><span className="ic ok">✓</span><div><small>Open for this window</small><b>{open}</b> <em>rooms free {hh(ws)}–{hh(we)}</em></div></div>
          <div className="skpi"><span className="ic">◷</span><div><small>Selected time window</small><b>{hh(ws)}–{hh(we)}</b> <em>local time</em></div></div>
        </div>
        {err && <p className="alert err">{err}</p>}{msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
        <div className="sgrid">
          <div className="gtop"><div className="dn"><button className="ghost sm" onClick={() => shift(-1)} aria-label="Previous day">‹</button><button className="ghost sm" onClick={() => shift(1)} aria-label="Next day">›</button>
            <b>{nice}</b>{isToday && <span className="chip">Today</span>}</div>
            <p className="lg"><span><u className="free" />Available</span><span><u className="pending" />Pending approval</span><span><u className="booked" />Booked</span></p></div>
          <div className="sscroll"><div className="sg-in">
            <div className="srow shead"><div className="sname">SPACE / CAPACITY</div><div className="strack">{Array.from({ length: H1 - H0 }, (_, i) => H0 + i).map((h) =>
              <span key={h} className={`hcell ${h >= ws && h < we ? 'hot' : ''}`} style={{ left: pct(h) }}>{hlab(h)}</span>)}</div></div>
            {rooms.map((f, i) => (
              <Fragment key={f.id}>
              {(i === 0 || rooms[i - 1].floor_id !== f.floor_id) && <div className="srow floorrow"><div className="sname floorlab">{(f.floors?.name || '').toUpperCase()}</div><div className="strack" /></div>}
              <div className="srow">
                <div className="sname"><div><b>{f.name}</b><small>{f.type} · {f.capacity} seats</small></div><span className="cap">{f.capacity}</span></div>
                <div className="strack">{isToday && nowH > H0 && <i className="past" title="Time already passed" style={{ left: 0, width: `${((Math.min(nowH, H1) - H0) / (H1 - H0)) * 100}%` }} />}
                  <i className="band" style={{ left: pct(ws), width: `${((we - ws) / (H1 - H0)) * 100}%` }} />
                  {segs(f).map((s, i) => { const st = { left: `calc(${pct(s.a)} + 2px)`, width: `calc(${((s.b - s.a) / (H1 - H0)) * 100}% - 4px)` }
                    return s.k === 'free'
                      ? <button key={i} className="blk free" style={st} title={`Free ${hh(s.a)} to ${hh(s.b)}. Click to book.`} onClick={() => book(f, s)}>{s.b - s.a >= 1.5 ? '+ Available' : '+'}</button>
                      : <div key={i} className={`blk ${s.k}`} style={st} title={`${s.label} ${hh(s.a)} to ${hh(s.b)}`}>{s.b - s.a >= 1 ? s.label : ''}</div> })}</div>
              </div></Fragment>))}
            {rooms.length === 0 && <p className="muted pad">{facs.length ? 'No rooms match your filters.' : 'No rooms yet. An admin can add rooms on the Explore Rooms page.'}</p>}
          </div></div>
          <div className="gfoot"><span>Campus local time · {hh(H0)}–{hh(H1)}</span><span>Showing {rooms.length} rooms</span></div>
        </div>
        
      </section>
      {pick !== null && (
        <div className="modal" onClick={() => setPick(null)}><form className="dlg" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const f = facs.find((x) => x.id === Number(pick)); setPick(null); if (f) setRes({ f, start: null, dur: 60 }) }}>
          <h3>New booking</h3><label>Which room?<select required value={pick} onChange={(e) => setPick(e.target.value)}>{facs.filter((f) => f.status === 'active').map((f) => <option key={f.id} value={f.id}>{f.name} · {f.floors?.name}</option>)}</select></label>
          <div className="row"><button>Continue</button><button type="button" className="ghost" onClick={() => setPick(null)}>Cancel</button></div></form></div>)}
      {res && <ReserveModal facility={res.f} initialDay={day} initialStart={res.start} initialDur={res.dur} onClose={() => setRes(null)}
        onDone={(m) => { setMsg({ t: 'ok', m }); setRes(null); setTick((t) => t + 1) }} />}
    </div>
  )
}
