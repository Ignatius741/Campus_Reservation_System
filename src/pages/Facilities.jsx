import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useUI } from '../components/UI'
import { useAuth } from '../Auth'
import { friendly, COND, EQUIP, byFloor, floorNames } from '../lib/util'
import ReserveModal from '../components/ReserveModal'
import Skyline from '../components/Skyline'
import { RoomScene, sceneFor } from '../components/Scenes'
import { Ico } from '../components/Icons'
const TYPES = ['Computer Lab', 'ICT Room', 'Math Lab', 'Multimedia Lab', 'Classroom', 'Laboratory', 'Auditorium', 'Meeting room', 'Other']
const STATUS = [['active', 'Available'], ['maintenance', 'Under maintenance'], ['closed', 'Closed']]
const defaultEq = () => EQUIP.map((n) => ({ name: n, condition: 'working', note: n === 'Chairs' ? '60 / 60' : n === 'Floor tiles' ? 'Complete' : '' }))

function Floors({ value, onChange }) {
  const [t, setT] = useState('')
  const add = () => { const v = t.trim(); if (v && !value.includes(v)) onChange([...value, v]); setT('') }
  return (
    <div className="chips">{value.map((f) => <span className="fchip" key={f}>{f}<button type="button" aria-label={`Remove ${f}`} onClick={() => onChange(value.filter((x) => x !== f))}>×</button></span>)}
      <span className="fadd"><input placeholder="e.g. 3rd Floor" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        <button type="button" className="ghost sm" onClick={add}>+ Add floor</button></span></div>)
}

export default function Facilities() {
  const { toast, confirm } = useUI(), setMsg = (x) => x && toast(x.t, x.m)
  const { isAdmin, session } = useAuth()
  const [sp, setSp] = useSearchParams()
  const [rows, setRows] = useState([]), [blds, setBlds] = useState([]), [bid, setBid] = useState(() => localStorage.getItem('bld') || '')
  const [q, setQ] = useState(''), [cap, setCap] = useState(''), [ty, setTy] = useState('')
  const [loading, setLoading] = useState(true), [form, setForm] = useState(null), [bform, setBform] = useState(null), [res, setRes] = useState(null)
  const loadB = useCallback(() => supabase.from('buildings').select('*, floors(name, sort_order)').order('name').then(({ data }) => setBlds((data || []).map((b) => ({ ...b, floors: floorNames(b.floors) })))), [])
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('facilities').select('*, buildings(name, floors(name, sort_order)), facility_equipment(id, equipment_type_id, condition, note, equipment_types(name))')
    if (error) setMsg({ t: 'err', m: error.message }); else setRows(data || [])
    setLoading(false)
  }, [])
  useEffect(() => { load(); loadB() }, [load, loadB])
  const cur = blds.find((b) => String(b.id) === String(bid)) || blds[0]
  const pickB = (id) => { setBid(String(id)); localStorage.setItem('bld', String(id)); setTy('') }
  useEffect(() => { if (cur && String(cur.id) !== String(bid)) setBid(String(cur.id)) }, [cur, bid])
  const mine = rows.filter((r) => cur && r.building_id === cur.id).sort(byFloor)
  const shown = mine.filter((r) => (!q || `${r.name} ${r.floor}`.toLowerCase().includes(q.toLowerCase())) && (!cap || r.capacity >= Number(cap)) && (!ty || r.type === ty))
  const floors = [...new Set([...(cur?.floors || []), ...mine.map((r) => r.floor)])].filter((f) => shown.some((r) => r.floor === f))
  const issuesOf = (f) => (f.facility_equipment || []).filter((e) => e.condition !== 'working')
  const blank = () => ({ isNew: true, mode: cur ? 'existing' : 'new', building_id: cur?.id || '', new_name: '', new_floors: ['Ground Floor'], name: '', floor: cur?.floors?.[0] || '', type: TYPES[0], capacity: 60, status: 'active', description: '', equipment: defaultEq(), removed: [] })
  const openEdit = (f) => setForm({ ...f, isNew: false, mode: 'existing', equipment: (f.facility_equipment || []).map((e) => ({ id: e.id, name: e.equipment_types?.name || '', condition: e.condition, note: e.note || '' })), removed: [] })
  useEffect(() => { const id = sp.get('edit'); if (id && isAdmin && rows.length) { const f = rows.find((r) => r.id === Number(id)); if (f) { pickB(f.building_id); openEdit(f); setSp({}, { replace: true }) } } }, [sp, rows, isAdmin])
  const floorOpts = (f) => { const base = f.mode === 'new' ? f.new_floors : (blds.find((b) => b.id === Number(f.building_id))?.floors || []); return f.floor && !base.includes(f.floor) && !f.isNew ? [...base, f.floor] : base }

  async function save(e) {
    e.preventDefault()
    let bidv = form.building_id
    if (form.isNew && form.mode === 'new') {
      const nm = form.new_name.trim(), fls = form.new_floors.map((x) => x.trim()).filter(Boolean)
      if (!nm) return setMsg({ t: 'err', m: 'Please enter a building name.' })
      if (!fls.length) return setMsg({ t: 'err', m: 'Add at least one floor to the building.' })
      const r = await supabase.from('buildings').insert({ name: nm }).select().single()
      if (r.error) return setMsg({ t: 'err', m: r.error.code === '23505' ? 'That building already exists. Choose "Existing building" instead.' : friendly(r.error) })
      const fr = await supabase.from('floors').insert(fls.map((n, i) => ({ building_id: r.data.id, name: n, sort_order: i })))
      if (fr.error) return setMsg({ t: 'err', m: friendly(fr.error) })
      bidv = r.data.id; await loadB(); pickB(bidv)
      if (!form.name.trim()) { setMsg({ t: 'ok', m: `${nm} was added. Use "Add building or room" to add its rooms.` }); setForm(null); return }
    }
    const opts = form.isNew && form.mode === 'new' ? form.new_floors.map((x) => x.trim()).filter(Boolean) : floorOpts(form)
    const p = { name: form.name.trim(), floor: form.floor && opts.includes(form.floor) ? form.floor : opts[0], type: form.type, building_id: Number(bidv), capacity: Number(form.capacity), status: form.status, description: form.description || null }
    let id = form.id, error
    if (id) ({ error } = await supabase.from('facilities').update(p).eq('id', id))
    else { const r = await supabase.from('facilities').insert(p).select().single(); error = r.error; id = r.data?.id }
    if (error) return setMsg({ t: 'err', m: error.code === '23505' ? 'A room with that name already exists on that floor of this building.' : friendly(error) })
    if (form.removed?.length) await supabase.from('facility_equipment').delete().in('id', form.removed)
    const tids = {}
    for (const x of form.equipment.filter((x) => x.name.trim())) {
      const nm = x.name.trim()
      let { data: t } = await supabase.from('equipment_types').select('id').eq('name', nm).maybeSingle()
      if (!t) { const r = await supabase.from('equipment_types').insert({ name: nm }).select('id').single(); if (r.error) return setMsg({ t: 'err', m: friendly(r.error) }); t = r.data }
      tids[nm] = t.id
      const row = { facility_id: id, equipment_type_id: t.id, condition: x.condition, note: x.note || null }
      const r = x.id ? await supabase.from('facility_equipment').update(row).eq('id', x.id) : await supabase.from('facility_equipment').insert(row)
      if (r.error) return setMsg({ t: 'err', m: r.error.code === '23505' ? `"${x.name}" is listed twice in this room.` : friendly(r.error) })
    }
    // keep the Maintenance list in sync with the equipment conditions
    const { data: open } = await supabase.from('maintenance_issues').select('id, equipment_type_id, status').eq('facility_id', id).neq('status', 'fixed')
    for (const x of form.equipment.filter((x) => x.name.trim())) {
      const tid = tids[x.name.trim()], iss = (open || []).filter((i) => i.equipment_type_id === tid)
      if (x.condition !== 'working' && !iss.length) await supabase.from('maintenance_issues').insert({ facility_id: id, equipment_type_id: tid, problem: x.note || COND[x.condition][0], priority: x.condition === 'needs_repair' ? 'medium' : 'high', reported_by: session.user.id })
      if (x.condition === 'working' && iss.length) await supabase.from('maintenance_issues').update({ status: 'fixed', fixed_at: new Date().toISOString() }).in('id', iss.map((i) => i.id))
    }
    setMsg({ t: 'ok', m: 'Saved.' }); setForm(null); load()
  }
  async function removeRoom() {
    if (!(await confirm({ title: 'Delete this room?', message: `"${form.name}" (${form.floor}) and all its reservations will be removed. This can't be undone.`, confirmLabel: 'Delete room', danger: true }))) return
    const { error } = await supabase.from('facilities').delete().eq('id', form.id)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: 'Room deleted.' }); setForm(null); load() }
  }
  async function saveBuilding(e) {
    e.preventDefault()
    const fls = bform.floors.map((x) => x.trim()).filter(Boolean)
    if (!fls.length) return setMsg({ t: 'err', m: 'A building needs at least one floor.' })
    const { error } = await supabase.from('buildings').update({ name: bform.name.trim() }).eq('id', bform.id)
    if (error) return setMsg({ t: 'err', m: error.code === '23505' ? 'Another building already has that name.' : friendly(error) })
    const { data: old } = await supabase.from('floors').select('id, name').eq('building_id', bform.id)
    const gone = (old || []).filter((o) => !fls.includes(o.name))
    if (gone.length) { const d = await supabase.from('floors').delete().in('id', gone.map((o) => o.id)); if (d.error) return setMsg({ t: 'err', m: d.error.code === '23503' ? 'A floor you removed still has rooms. Move or delete those rooms first.' : friendly(d.error) }) }
    const fresh = fls.filter((n) => !(old || []).some((o) => o.name === n))
    if (fresh.length) await supabase.from('floors').insert(fresh.map((n) => ({ building_id: bform.id, name: n, sort_order: fls.indexOf(n) })))
    for (const n of fls.filter((n) => !fresh.includes(n))) await supabase.from('floors').update({ sort_order: fls.indexOf(n) }).eq('building_id', bform.id).eq('name', n)
    setMsg({ t: 'ok', m: 'Building saved.' }); setBform(null); loadB(); load()
  }
  async function removeBuilding() {
    if (!(await confirm({ title: 'Delete this building?', message: `"${bform.name}" will be removed. A building can only be deleted when it has no rooms.`, confirmLabel: 'Delete building', danger: true }))) return
    const { error } = await supabase.from('buildings').delete().eq('id', bform.id)
    if (error) return setMsg({ t: 'err', m: error.code === '23503' ? 'This building still has rooms. Delete or move its rooms first.' : friendly(error) })
    setMsg({ t: 'ok', m: 'Building deleted.' }); setBform(null); localStorage.removeItem('bld'); loadB(); load()
  }
  const setEq = (i, k, v) => setForm({ ...form, equipment: form.equipment.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })
  const delEq = (i) => setForm({ ...form, equipment: form.equipment.filter((_, j) => j !== i), removed: [...(form.removed || []), form.equipment[i].id].filter(Boolean) })
  const newMode = form?.isNew && form?.mode === 'new'

  return (
    <>
      <div className="herob"><Skyline className="heroscene" />
        <div className="herotxt"><span className="eyechip">{(cur?.name || 'CAMPUS').toUpperCase()} · {new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}</span>
          <h1>Find your space on campus.</h1><p>Pick a building, see what is free and which equipment works.</p></div></div>
      <div className="searchbar">
        <label className="sf"><span className="ib"><Ico n="search" s={18} /></span><span><small>Room name</small><input placeholder="Search rooms..." value={q} onChange={(e) => setQ(e.target.value)} /></span></label>
        <label className="sf"><span className="ib"><Ico n="users" s={18} /></span><span><small>Seats</small><input type="number" min="1" placeholder="Any size" value={cap} onChange={(e) => setCap(e.target.value)} /></span></label>
      </div>
      <div className="bswitch"><div className="row" style={{ margin: 0 }}><small className="lbl" style={{ margin: 0 }}>BUILDING</small>
        {blds.map((b) => <button key={b.id} className={`pill ${cur?.id === b.id ? 'on' : ''}`} onClick={() => pickB(b.id)}><Ico n="bld" s={14} /> {b.name} · {rows.filter((r) => r.building_id === b.id).length} rooms</button>)}</div>
        {isAdmin && <div className="row" style={{ margin: 0 }}>{cur && <button className="ghost" onClick={() => setBform({ id: cur.id, name: cur.name, floors: [...cur.floors] })}><Ico n="pen" s={14} /> Edit building</button>}
          <button onClick={() => setForm(blank())}><Ico n="plus" s={15} /> Add building or room</button></div>}</div>
      <div className="sech"><div><h2>{cur?.name || 'Rooms'} · {cur?.floors?.length || 0} floor{cur?.floors?.length === 1 ? '' : 's'}</h2><p className="muted">{shown.length} rooms. Green equipment works; amber or red needs attention.</p></div>
        <div className="tchips"><button className={!ty ? 'on' : ''} onClick={() => setTy('')}>All spaces</button>{[...new Set(mine.map((r) => r.type))].map((t) => <button key={t} className={ty === t ? 'on' : ''} onClick={() => setTy(t)}>{t}</button>)}</div></div>
      {loading ? <p className="muted">Loading...</p> : shown.length === 0 ? <p className="muted">{isAdmin ? (blds.length ? `No rooms in ${cur?.name} yet. Click "Add building or room".` : 'No buildings yet. Click "Add building or room" to start.') : 'No rooms match your search.'}</p> : floors.map((fl) => (
        <section key={fl}><div className="floorh"><h2>{fl}</h2><span className="chip">{shown.filter((r) => r.floor === fl).length} rooms</span></div>
          <div className="cards">{shown.filter((r) => r.floor === fl).map((f) => {
            const bad = issuesOf(f), eqs = f.facility_equipment || []
            return (
              <article className="fac" key={f.id}>
                <div className="photo"><RoomScene kind={sceneFor(f.type)} /><span className={`fbadge ${f.status}`}><i />{f.status === 'active' ? 'Available' : f.status}</span></div>
                <div className="fbody"><span className="chip" style={{ alignSelf: 'flex-start' }}>{f.type}</span>
                  <h3>{f.name}</h3><p className="meta"><span><Ico n="users" s={14} />{f.capacity} seats</span><span><Ico n="bld" s={14} />{f.buildings?.name}</span></p>
                  <div className="eqhead"><small>EQUIPMENT</small><span className={`tag ${bad.length ? 'pending' : 'approved'}`}>{bad.length ? `${bad.length} issue${bad.length > 1 ? 's' : ''}` : 'All good'}</span></div>
                  <div className="eqlist">{eqs.length === 0 && <small>No equipment listed yet.</small>}{eqs.map((x) => (
                    <div className="eqrow" key={x.id} title={x.note || ''}><span><i className={COND[x.condition][1]} />{x.equipment_types?.name}</span><b className={COND[x.condition][1]}>{x.condition === 'working' ? (x.note || 'Working') : COND[x.condition][0]}</b></div>))}</div>
                  <div className="row"><button style={{ flex: 1 }} disabled={f.status !== 'active'} onClick={() => setRes(f)}>Reserve</button>
                    {isAdmin && <button className="ghost" title="Edit room and equipment" onClick={() => openEdit(f)}><Ico n="pen" s={14} /> Edit</button>}</div></div>
              </article>)
          })}</div></section>))}
      {res && <ReserveModal facility={res} onClose={() => setRes(null)} onDone={(m) => { setMsg({ t: 'ok', m }); setRes(null) }} />}
      {form && (
        <div className="modal" onClick={() => setForm(null)}><form className="dlg wide" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()} onSubmit={save}>
          <h3>{form.isNew ? 'Add building or room' : `Edit room · ${form.name}`}</h3>
          <p className="muted">{form.isNew ? 'Pick a building, then add a room. Each building keeps its own separate rooms.' : 'Changes show on Explore Rooms and the Maintenance page.'}</p>
          {form.isNew && <>
            <p className="lbl">1 · Building</p>
            <div className="seg"><button type="button" className={form.mode === 'existing' ? 'on' : ''} disabled={!blds.length} onClick={() => setForm({ ...form, mode: 'existing', building_id: form.building_id || blds[0]?.id, floor: '' })}>Existing building</button>
              <button type="button" className={form.mode === 'new' ? 'on' : ''} onClick={() => setForm({ ...form, mode: 'new', floor: '' })}>+ New building</button></div>
            {form.mode === 'existing' ? <label>Building<select value={form.building_id} onChange={(e) => setForm({ ...form, building_id: Number(e.target.value), floor: '' })}>{blds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label> : <>
              <label>Building name<input required value={form.new_name} placeholder="e.g. Science BLDG" onChange={(e) => setForm({ ...form, new_name: e.target.value })} /></label>
              <p className="lbl">Floors in this building</p><Floors value={form.new_floors} onChange={(v) => setForm({ ...form, new_floors: v, floor: '' })} />
              <p className="hint">Rooms you add here appear only under {form.new_name || 'this building'}. Other buildings stay separate.</p></>}
            <p className="lbl">2 · {newMode ? 'First room (optional)' : 'Room in this building'}</p></>}
          <div className="two"><label>Room name<input required={!newMode} value={form.name} placeholder="e.g. Com Lab 1" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label>Floor<select value={floorOpts(form).includes(form.floor) ? form.floor : floorOpts(form)[0] || ''} onChange={(e) => setForm({ ...form, floor: e.target.value })}>{floorOpts(form).map((f) => <option key={f}>{f}</option>)}</select></label></div>
          <div className="two"><label>Room type<input list="rtypes" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></label>
            <label>Chairs / seats<input type="number" min="1" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label></div>
          <datalist id="rtypes">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
          <p className="lbl">Room status</p><div className="seg">{STATUS.map(([k, l]) => <button type="button" key={k} className={`${form.status === k ? 'on' : ''} s-${k}`} onClick={() => setForm({ ...form, status: k })}>{l}</button>)}</div>
          <div className="eqedhead"><p className="lbl" style={{ margin: 0 }}>Equipment & condition</p><button type="button" className="ghost sm" onClick={() => setForm({ ...form, equipment: [...form.equipment, { name: '', condition: 'working', note: '' }] })}>+ Add equipment</button></div>
          {form.equipment.map((x, i) => (
            <div className="eqedit" key={x.id || i}>
              <input placeholder="Equipment name" value={x.name} onChange={(e) => setEq(i, 'name', e.target.value)} list="eqnames" />
              <select className={`c-${COND[x.condition][1]}`} value={x.condition} onChange={(e) => setEq(i, 'condition', e.target.value)}>{Object.entries(COND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
              <input placeholder="Note (e.g. 3 broken, 58 / 60)" value={x.note || ''} onChange={(e) => setEq(i, 'note', e.target.value)} />
              <button type="button" className="ghost iconsq" aria-label="Remove equipment" onClick={() => delEq(i)}>×</button></div>))}
          <datalist id="eqnames">{EQUIP.map((n) => <option key={n} value={n} />)}</datalist>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 22 }}>
            {!form.isNew ? <button type="button" className="danger" onClick={removeRoom}>Delete room</button> : <span />}
            <span className="row" style={{ margin: 0 }}><button type="button" className="ghost" onClick={() => setForm(null)}>Cancel</button><button>{newMode ? 'Save building & room' : 'Save changes'}</button></span></div>
        </form></div>)}
      {bform && (
        <div className="modal" onClick={() => setBform(null)}><form className="dlg" onClick={(e) => e.stopPropagation()} onSubmit={saveBuilding}>
          <h3>Edit building</h3><p className="muted">Renaming or changing floors does not affect reservations.</p>
          <label>Building name<input required value={bform.name} onChange={(e) => setBform({ ...bform, name: e.target.value })} /></label>
          <p className="lbl">Floors (top floor first)</p><Floors value={bform.floors} onChange={(v) => setBform({ ...bform, floors: v })} />
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 22 }}><button type="button" className="danger" onClick={removeBuilding}>Delete building</button>
            <span className="row" style={{ margin: 0 }}><button type="button" className="ghost" onClick={() => setBform(null)}>Cancel</button><button>Save</button></span></div>
        </form></div>)}
    </>
  )
}
