import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useUI } from '../components/UI'
import { useAuth } from '../Auth'
import { friendly, EQUIP, PRI, byFloor, shortDate, floorNames } from '../lib/util'
import { Ico } from '../components/Icons'
const ST = { open: 'Open', in_progress: 'In progress', fixed: 'Fixed' }
const TAG = { open: 'rejected', in_progress: 'pending', fixed: 'approved' }

export default function Maintenance() {
  const { toast, confirm } = useUI(), setMsg = (x) => x && toast(x.t, x.m)
  const { isAdmin, session } = useAuth()
  const [rows, setRows] = useState([]), [rooms, setRooms] = useState([]), [blds, setBlds] = useState([]), [types, setTypes] = useState([]), [bid, setBid] = useState(() => localStorage.getItem('bld') || '')
  const [fl, setFl] = useState(''), [st, setSt] = useState('')
  const [form, setForm] = useState(null), [clear, setClear] = useState(false), [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('maintenance_issues').select('*, equipment_types(name), facilities(name, floor, building_id, buildings(name))').order('reported_at', { ascending: false })
    if (error) setMsg({ t: 'err', m: error.message }); else setRows(data || [])
    setLoading(false)
  }, [])
  useEffect(() => {
    load()
    supabase.from('buildings').select('*, floors(name, sort_order)').order('name').then(({ data }) => setBlds((data || []).map((b) => ({ ...b, floors: floorNames(b.floors) }))))
    supabase.from('equipment_types').select('*').order('name').then(({ data }) => setTypes(data || []))
    supabase.from('facilities').select('id, name, floor, building_id, buildings(name, floors(name, sort_order)), facility_equipment(equipment_type_id, equipment_types(name))').then(({ data }) => setRooms((data || []).sort(byFloor)))
  }, [load])
  const cur = blds.find((b) => String(b.id) === String(bid)) || blds[0]
  const pickB = (id) => { setBid(String(id)); localStorage.setItem('bld', String(id)); setFl(''); setSt('') }
  const inB = rows.filter((r) => cur && r.facilities?.building_id === cur.id)
  const active = inB.filter((r) => r.status !== 'fixed'), fixed = inB.filter((r) => r.status === 'fixed')
  const shown = inB.filter((r) => (!fl || r.facilities?.floor === fl) && (!st || r.status === st)).sort((a, b) => (a.status === 'fixed') - (b.status === 'fixed'))
  const now = new Date()
  async function setStatus(r, status) {
    const { error } = await supabase.from('maintenance_issues').update({ status, fixed_at: status === 'fixed' ? new Date().toISOString() : null }).eq('id', r.id)
    if (error) return setMsg({ t: 'err', m: friendly(error) })
    if (status === 'fixed') await supabase.from('facility_equipment').update({ condition: 'working' }).eq('facility_id', r.facility_id).eq('equipment_type_id', r.equipment_type_id)
    if (status === 'open' && r.status === 'fixed') await supabase.from('facility_equipment').update({ condition: 'needs_repair' }).eq('facility_id', r.facility_id).eq('equipment_type_id', r.equipment_type_id)
    load()
  }
  async function delOne(r) {
    if (!(await confirm({ title: 'Delete this issue?', message: 'It will be removed from the maintenance list. This can\'t be undone.', confirmLabel: 'Delete issue', danger: true }))) return
    const { error } = await supabase.from('maintenance_issues').delete().eq('id', r.id)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: 'Issue deleted.' }); load() }
  }
  async function clearFixed() {
    const { error } = await supabase.from('maintenance_issues').delete().in('id', fixed.map((r) => r.id))
    setClear(false)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: `Cleared ${fixed.length} fixed issue${fixed.length === 1 ? '' : 's'}.` }); load() }
  }
  async function report(e) {
    e.preventDefault()
    const { error } = await supabase.from('maintenance_issues').insert({ facility_id: Number(form.facility_id), equipment_type_id: types.find((t) => t.name === form.item)?.id, problem: form.problem, priority: form.priority, reported_by: session.user.id })
    if (error) return setMsg({ t: 'err', m: friendly(error) })
    setMsg({ t: 'ok', m: 'Thanks! The issue was reported to the admins.' }); setForm(null); load()
  }
  const bRooms = rooms.filter((r) => cur && r.building_id === cur.id)
  const room = bRooms.find((r) => r.id === Number(form?.facility_id))
  const items = [...new Set([...(room?.facility_equipment || []).map((x) => x.equipment_types?.name), ...types.map((t) => t.name)])].filter(Boolean)

  return (
    <>
      <div className="head"><div><h1>Maintenance</h1><p className="muted">See which rooms need repairs and track them until they are fixed.</p></div>
        <div className="row" style={{ margin: 0 }}>{isAdmin && <span className="tag approved">Admin can update status</span>}
          {isAdmin && <button className="danger" disabled={!fixed.length} onClick={() => setClear(true)}><Ico n="trash" s={15} /> Clear fixed issues</button>}
          <button disabled={!bRooms.length} onClick={() => setForm({ facility_id: bRooms[0]?.id || '', item: EQUIP[0], problem: '', priority: 'medium' })}><Ico n="plus" s={15} /> Report an issue</button></div></div>
      <div className="bswitch"><div className="row" style={{ margin: 0 }}><small className="lbl" style={{ margin: 0 }}>BUILDING</small>
        {blds.map((b) => <button key={b.id} className={`pill ${cur?.id === b.id ? 'on' : ''}`} onClick={() => pickB(b.id)}><Ico n="bld" s={14} /> {b.name}</button>)}</div></div>
      <div className="stats four">
        <div className="stat"><b>{inB.filter((r) => r.status === 'open').length}</b><span>Open issues</span></div>
        <div className="stat"><b>{inB.filter((r) => r.status === 'in_progress').length}</b><span>In progress</span></div>
        <div className="stat"><b>{new Set(active.map((r) => r.facility_id)).size}</b><span>Rooms affected</span></div>
        <div className="stat"><b>{fixed.filter((r) => r.fixed_at && new Date(r.fixed_at).getMonth() === now.getMonth() && new Date(r.fixed_at).getFullYear() === now.getFullYear()).length}</b><span>Fixed this month</span></div></div>
      <div className="sech" style={{ margin: '4px 0 18px' }}>
        <div className="tchips"><button className={!fl ? 'on' : ''} onClick={() => setFl('')}>All rooms</button>{(cur?.floors || []).map((f) => <button key={f} className={fl === f ? 'on' : ''} onClick={() => setFl(f)}>{f}</button>)}</div>
        <div className="tchips"><button className={!st ? 'on' : ''} onClick={() => setSt('')}>All</button>{Object.entries(ST).map(([k, l]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{l}</button>)}</div></div>
      {loading ? <p className="muted">Loading...</p> : shown.length === 0 ? <div className="card center"><b>Nothing to fix</b><p className="muted">No maintenance issues here. Great news!</p></div> : (
        <div className="issues">{shown.map((r) => (
          <div className={`issue pri-${r.priority} ${r.status}`} key={r.id}>
            <span className="iic"><Ico n={r.status === 'fixed' ? 'check' : 'alert'} s={20} /></span>
            <div className="imain"><b>{r.equipment_types?.name} · {r.problem}</b><small><Ico n="bld" s={13} /> {r.facilities?.name} · {r.facilities?.floor} · {r.facilities?.buildings?.name}</small></div>
            <div className="ipri"><b>{PRI[r.priority]} priority</b><small>Reported {shortDate(r.reported_at)}</small></div>
            <span className={`tag ${TAG[r.status]}`}>{ST[r.status]}</span>
            {isAdmin && <div className="row" style={{ margin: 0 }}>
              {r.status === 'open' && <button className="ghost sm" onClick={() => setStatus(r, 'in_progress')}>Start repair</button>}
              {r.status !== 'fixed' ? <button className="sm" onClick={() => setStatus(r, 'fixed')}>Mark fixed</button> : <button className="ghost sm" onClick={() => setStatus(r, 'open')}>Reopen</button>}
              <Link className="btn ghostlink sm" to={`/rooms?edit=${r.facility_id}`}><Ico n="pen" s={13} /> Edit room</Link>
              {r.status === 'fixed' && <button className="danger sm" onClick={() => delOne(r)}><Ico n="trash" s={13} /> Delete</button>}</div>}
          </div>))}</div>)}
      {clear && (
        <div className="modal" onClick={() => setClear(false)}><div className="dlg" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
          <span className="iic" style={{ width: 56, height: 56, background: 'rgba(239,68,68,.14)', color: 'var(--re)' }}><Ico n="trash" s={24} /></span>
          <h3 style={{ marginTop: 14 }}>Clear all fixed issues?</h3>
          <p className="muted">This permanently deletes {fixed.length} fixed issue{fixed.length === 1 ? '' : 's'} from {cur?.name}. Open and in-progress issues are not touched. This can't be undone.</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}><button className="ghost" onClick={() => setClear(false)}>Cancel</button><button className="danger" onClick={clearFixed}><Ico n="trash" s={15} /> Delete fixed issues</button></div></div></div>)}
      {form && (
        <div className="modal" onClick={() => setForm(null)}><form className="dlg" onClick={(e) => e.stopPropagation()} onSubmit={report}>
          <h3>Report an issue</h3><p className="muted">Tell the admins what needs fixing in {cur?.name}.</p>
          <label>Room<select value={form.facility_id} onChange={(e) => setForm({ ...form, facility_id: e.target.value })}>{bRooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.floor}</option>)}</select></label>
          <label>What is it?<select value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })}>{items.map((n) => <option key={n}>{n}</option>)}</select></label>
          <label>What is wrong?<input required placeholder="e.g. Not cooling, 3 tiles broken" value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} /></label>
          <label>Priority<select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          <div className="row"><button>Send report</button><button type="button" className="ghost" onClick={() => setForm(null)}>Cancel</button></div></form></div>)}
    </>
  )
}
