import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../Auth'
import { friendly, COND, EQUIP, byFloor } from '../lib/util'
import ReserveModal from '../components/ReserveModal'
import Skyline from '../components/Skyline'
import { RoomScene, sceneFor } from '../components/Scenes'
import { Ico } from '../components/Icons'
const TYPES = ['Computer Lab', 'ICT Room', 'Math Lab', 'Multimedia Lab', 'Classroom', 'Laboratory', 'Auditorium', 'Meeting room', 'Other']
const STATUS = [['active', 'Available'], ['maintenance', 'Under maintenance'], ['closed', 'Closed']]
const defaultEq = () => EQUIP.map((n) => ({ name: n, condition: 'working', note: n === 'Chairs' ? '60 / 60' : n === 'Floor tiles' ? 'Complete' : '' }))

function Floors({ value, onChange, onRemoveId }) {
  const [t, setT] = useState('')
  const add = () => {
    const v = t.trim()
    if (v && !value.some((f) => f.name.toLowerCase() === v.toLowerCase())) onChange([...value, { name: v }])
    setT('')
  }
  const remove = (f, idx) => {
    if (f.id && onRemoveId) onRemoveId(f.id)
    onChange(value.filter((_, j) => j !== idx))
  }
  return (
    <div className="chips">
      {value.map((f, idx) => (
        <span className="fchip" key={f.id || f.name}>
          {f.name}
          <button type="button" aria-label={`Remove ${f.name}`} onClick={() => remove(f, idx)}>×</button>
        </span>
      ))}
      <span className="fadd">
        <input placeholder="e.g. 3rd Floor" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        <button type="button" className="ghost sm" onClick={add}>+ Add floor</button>
      </span>
    </div>
  )
}

export default function Facilities() {
  const { isAdmin, session } = useAuth()
  const [sp, setSp] = useSearchParams()
  const [rows, setRows] = useState([]), [blds, setBlds] = useState([]), [amns, setAmns] = useState([]), [bid, setBid] = useState(() => localStorage.getItem('bld') || '')
  const [q, setQ] = useState(''), [cap, setCap] = useState(''), [ty, setTy] = useState('')
  const [loading, setLoading] = useState(true), [msg, setMsg] = useState(null), [form, setForm] = useState(null), [bform, setBform] = useState(null), [res, setRes] = useState(null)

  const loadB = useCallback(() => supabase.from('buildings').select('*, floors(id, name, sort_order)').order('name').then(({ data }) => {
    setBlds((data || []).map((b) => ({ ...b, floors: (b.floors || []).sort((a, c) => a.sort_order - c.sort_order) })))
  }), [])
  const loadA = useCallback(() => supabase.from('amenities').select('*').order('name').then(({ data }) => setAmns(data || [])), [])
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('facilities').select('*, floors(id, name, sort_order, building_id, buildings(id, name)), facility_equipment(id, name, condition, note), facility_amenities(amenity_id, is_on, amenities(id, name))')
    if (error) setMsg({ t: 'err', m: error.message }); else setRows(data || [])
    setLoading(false)
  }, [])
  useEffect(() => { load(); loadB(); loadA() }, [load, loadB, loadA])

  const cur = blds.find((b) => String(b.id) === String(bid)) || blds[0]
  const pickB = (id) => { setBid(String(id)); localStorage.setItem('bld', String(id)); setTy('') }
  useEffect(() => { if (cur && String(cur.id) !== String(bid)) setBid(String(cur.id)) }, [cur, bid])

  const mine = rows.filter((r) => cur && r.floors?.building_id === cur.id).sort(byFloor)
  const shown = mine.filter((r) => (!q || `${r.name} ${r.floors?.name || ''}`.toLowerCase().includes(q.toLowerCase())) && (!cap || r.capacity >= Number(cap)) && (!ty || r.type === ty))
  const floors = (cur?.floors || []).filter((fl) => shown.some((r) => r.floor_id === fl.id))
  const issuesOf = (f) => (f.facility_equipment || []).filter((e) => e.condition !== 'working')

  const blank = () => ({
    isNew: true, mode: cur ? 'existing' : 'new', building_id: cur?.id || '',
    new_name: '', new_floors: [{ name: 'Ground Floor' }], name: '',
    floor_id: cur?.floors?.[0]?.id || '', type: TYPES[0], capacity: 60, status: 'active',
    description: '', equipment: defaultEq(), removed: [],
    amenity_ids: amns.filter((a) => a.name !== 'Sound System').map((a) => a.id),
  })
  const openEdit = (f) => setForm({
    ...f, isNew: false, mode: 'existing', building_id: f.floors?.building_id || '',
    equipment: (f.facility_equipment || []).map((e) => ({ ...e })), removed: [],
    amenity_ids: (f.facility_amenities || []).filter((x) => x.is_on !== false).map((x) => x.amenity_id),
  })
  useEffect(() => {
    const id = sp.get('edit')
    if (id && isAdmin && rows.length) {
      const f = rows.find((r) => r.id === Number(id))
      if (f) { pickB(f.floors?.building_id); openEdit(f); setSp({}, { replace: true }) }
    }
  }, [sp, rows, isAdmin])

  const floorOpts = (f) => (f.mode === 'new' ? f.new_floors : (blds.find((b) => b.id === Number(f.building_id))?.floors || []))

  async function save(e) {
    e.preventDefault()
    let floorId = form.floor_id
    if (form.isNew && form.mode === 'new') {
      const nm = form.new_name.trim(), fls = form.new_floors.map((x) => x.name.trim()).filter(Boolean)
      if (!nm) return setMsg({ t: 'err', m: 'Please enter a building name.' })
      if (!fls.length) return setMsg({ t: 'err', m: 'Add at least one floor to the building.' })
      const r = await supabase.from('buildings').insert({ name: nm }).select().single()
      if (r.error) return setMsg({ t: 'err', m: r.error.code === '23505' ? 'That building already exists. Choose "Existing building" instead.' : friendly(r.error) })
      const flIns = await supabase.from('floors').insert(fls.map((name, idx) => ({ building_id: r.data.id, name, sort_order: idx + 1 }))).select()
      if (flIns.error) return setMsg({ t: 'err', m: friendly(flIns.error) })
      await loadB(); pickB(r.data.id)
      if (!form.name.trim()) { setMsg({ t: 'ok', m: `${nm} was added. Use "Add building or room" to add its rooms.` }); setForm(null); return }
      const chosenFloorName = form.floor_id || fls[0]
      floorId = flIns.data.find((x) => x.name === chosenFloorName)?.id || flIns.data[0]?.id
    } else {
      const opts = floorOpts(form)
      floorId = opts.some((x) => String(x.id) === String(form.floor_id)) ? Number(form.floor_id) : opts[0]?.id
      if (!floorId) return setMsg({ t: 'err', m: 'Please select a floor.' })
    }

    const p = { name: form.name.trim(), floor_id: Number(floorId), type: form.type, capacity: Number(form.capacity), status: form.status, description: form.description || null }
    let id = form.id, error
    if (id) ({ error } = await supabase.from('facilities').update(p).eq('id', id))
    else { const r = await supabase.from('facilities').insert(p).select().single(); error = r.error; id = r.data?.id }
    if (error) return setMsg({ t: 'err', m: error.code === '23505' ? 'A room with that name already exists on that floor of this building.' : friendly(error) })

    // Sync M:N facility_amenities junction rows
    const pickedAmns = form.amenity_ids || []
    await supabase.from('facility_amenities').delete().eq('facility_id', id)
    if (pickedAmns.length) {
      const amnRes = await supabase.from('facility_amenities').insert(pickedAmns.map((amenity_id) => ({ facility_id: id, amenity_id, is_on: true })))
      if (amnRes.error) return setMsg({ t: 'err', m: friendly(amnRes.error) })
    }

    if (form.removed?.length) await supabase.from('facility_equipment').delete().in('id', form.removed)
    for (const x of form.equipment.filter((x) => x.name.trim())) {
      const row = { facility_id: id, name: x.name.trim(), condition: x.condition, note: x.note || null }
      const r = x.id ? await supabase.from('facility_equipment').update(row).eq('id', x.id) : await supabase.from('facility_equipment').insert(row)
      if (r.error) return setMsg({ t: 'err', m: r.error.code === '23505' ? `"${x.name}" is listed twice in this room.` : friendly(r.error) })
    }
    const { data: open } = await supabase.from('maintenance_issues').select('id, item, status').eq('facility_id', id).neq('status', 'fixed')
    for (const x of form.equipment.filter((x) => x.name.trim())) {
      const iss = (open || []).filter((i) => i.item === x.name.trim())
      if (x.condition !== 'working' && !iss.length) await supabase.from('maintenance_issues').insert({ facility_id: id, item: x.name.trim(), problem: x.note || COND[x.condition][0], priority: x.condition === 'needs_repair' ? 'medium' : 'high', reported_by: session.user.id })
      if (x.condition === 'working' && iss.length) await supabase.from('maintenance_issues').update({ status: 'fixed', fixed_at: new Date().toISOString() }).in('id', iss.map((i) => i.id))
    }
    setMsg({ t: 'ok', m: 'Saved.' }); setForm(null); load()
  }

  async function removeRoom() {
    if (!window.confirm(`Delete "${form.name}" (${form.floors?.name || ''}) and all its reservations?`)) return
    const { error } = await supabase.from('facilities').delete().eq('id', form.id)
    if (error) setMsg({ t: 'err', m: friendly(error) }); else { setMsg({ t: 'ok', m: 'Room deleted.' }); setForm(null); load() }
  }

  async function saveBuilding(e) {
    e.preventDefault()
    const fls = bform.floors.map((x) => ({ ...x, name: x.name.trim() })).filter((x) => x.name)
    if (!fls.length) return setMsg({ t: 'err', m: 'A building needs at least one floor.' })
    const { error } = await supabase.from('buildings').update({ name: bform.name.trim() }).eq('id', bform.id)
    if (error) return setMsg({ t: 'err', m: error.code === '23505' ? 'Another building already has that name.' : friendly(error) })

    if (bform.removedFloors?.length) {
      const delRes = await supabase.from('floors').delete().in('id', bform.removedFloors)
      if (delRes.error) return setMsg({ t: 'err', m: delRes.error.code === '23503' ? 'Cannot remove a floor that still has rooms. Delete or move its rooms first.' : friendly(delRes.error) })
    }
    for (let i = 0; i < fls.length; i++) {
      const f = fls[i]
      const r = f.id
        ? await supabase.from('floors').update({ name: f.name, sort_order: i + 1 }).eq('id', f.id)
        : await supabase.from('floors').insert({ building_id: bform.id, name: f.name, sort_order: i + 1 })
      if (r.error) return setMsg({ t: 'err', m: friendly(r.error) })
    }
    setMsg({ t: 'ok', m: 'Building saved.' }); setBform(null); loadB(); load()
  }

  async function removeBuilding() {
    if (!window.confirm(`Delete the building "${bform.name}"? It must have no rooms.`)) return
    const { error } = await supabase.from('buildings').delete().eq('id', bform.id)
    if (error) return setMsg({ t: 'err', m: error.code === '23503' ? 'This building still has rooms. Delete or move its rooms first.' : friendly(error) })
    setMsg({ t: 'ok', m: 'Building deleted.' }); setBform(null); localStorage.removeItem('bld'); loadB(); load()
  }

  const setEq = (i, k, v) => setForm({ ...form, equipment: form.equipment.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })
  const delEq = (i) => setForm({ ...form, equipment: form.equipment.filter((_, j) => j !== i), removed: [...(form.removed || []), form.equipment[i].id].filter(Boolean) })
  const togAmn = (id) => setForm({ ...form, amenity_ids: (form.amenity_ids || []).includes(id) ? form.amenity_ids.filter((x) => x !== id) : [...(form.amenity_ids || []), id] })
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
        {blds.map((b) => <button key={b.id} className={`pill ${cur?.id === b.id ? 'on' : ''}`} onClick={() => pickB(b.id)}><Ico n="bld" s={14} /> {b.name} · {rows.filter((r) => r.floors?.building_id === b.id).length} rooms</button>)}</div>
        {isAdmin && <div className="row" style={{ margin: 0 }}>{cur && <button className="ghost" onClick={() => setBform({ id: cur.id, name: cur.name, floors: cur.floors.map((f) => ({ ...f })), removedFloors: [] })}><Ico n="pen" s={14} /> Edit building</button>}
          <button onClick={() => setForm(blank())}><Ico n="plus" s={15} /> Add building or room</button></div>}</div>
      <div className="sech"><div><h2>{cur?.name || 'Rooms'} · {cur?.floors?.length || 0} floor{cur?.floors?.length === 1 ? '' : 's'}</h2><p className="muted">{shown.length} rooms. Green equipment works; amber or red needs attention.</p></div>
        <div className="tchips"><button className={!ty ? 'on' : ''} onClick={() => setTy('')}>All spaces</button>{[...new Set(mine.map((r) => r.type))].map((t) => <button key={t} className={ty === t ? 'on' : ''} onClick={() => setTy(t)}>{t}</button>)}</div></div>
      {msg && <p className={`alert ${msg.t}`}>{msg.m}</p>}
      {loading ? <p className="muted">Loading...</p> : shown.length === 0 ? <p className="muted">{isAdmin ? (blds.length ? `No rooms in ${cur?.name} yet. Click "Add building or room".` : 'No buildings yet. Click "Add building or room" to start.') : 'No rooms match your search.'}</p> : floors.map((fl) => (
        <section key={fl.id}><div className="floorh"><h2>{fl.name}</h2><span className="chip">{shown.filter((r) => r.floor_id === fl.id).length} rooms</span></div>
          <div className="cards">{shown.filter((r) => r.floor_id === fl.id).map((f) => {
            const bad = issuesOf(f), eqs = f.facility_equipment || [], fas = (f.facility_amenities || []).filter((x) => x.is_on !== false && x.amenities?.name)
            return (
              <article className="fac" key={f.id}>
                <div className="photo"><RoomScene kind={sceneFor(f.type)} /><span className={`fbadge ${f.status}`}><i />{f.status === 'active' ? 'Available' : f.status}</span></div>
                <div className="fbody"><span className="chip" style={{ alignSelf: 'flex-start' }}>{f.type}</span>
                  <h3>{f.name}</h3><p className="meta"><span><Ico n="users" s={14} />{f.capacity} seats</span><span><Ico n="bld" s={14} />{f.floors?.buildings?.name}</span></p>
                  {fas.length > 0 && <div className="chips">{fas.map((a) => <span className="amn" key={a.amenity_id}>{a.amenities.name}</span>)}</div>}
                  <div className="eqhead"><small>EQUIPMENT</small><span className={`tag ${bad.length ? 'pending' : 'approved'}`}>{bad.length ? `${bad.length} issue${bad.length > 1 ? 's' : ''}` : 'All good'}</span></div>
                  <div className="eqlist">{eqs.length === 0 && <small>No equipment listed yet.</small>}{eqs.map((x) => (
                    <div className="eqrow" key={x.id} title={x.note || ''}><span><i className={COND[x.condition][1]} />{x.name}</span><b className={COND[x.condition][1]}>{x.condition === 'working' ? (x.note || 'Working') : COND[x.condition][0]}</b></div>))}</div>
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
            <div className="seg"><button type="button" className={form.mode === 'existing' ? 'on' : ''} disabled={!blds.length} onClick={() => setForm({ ...form, mode: 'existing', building_id: form.building_id || blds[0]?.id, floor_id: '' })}>Existing building</button>
              <button type="button" className={form.mode === 'new' ? 'on' : ''} onClick={() => setForm({ ...form, mode: 'new', floor_id: '' })}>+ New building</button></div>
            {form.mode === 'existing' ? <label>Building<select value={form.building_id} onChange={(e) => setForm({ ...form, building_id: Number(e.target.value), floor_id: '' })}>{blds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label> : <>
              <label>Building name<input required value={form.new_name} placeholder="e.g. Science BLDG" onChange={(e) => setForm({ ...form, new_name: e.target.value })} /></label>
              <p className="lbl">Floors in this building</p><Floors value={form.new_floors} onChange={(v) => setForm({ ...form, new_floors: v, floor_id: '' })} />
              <p className="hint">Rooms you add here appear only under {form.new_name || 'this building'}. Other buildings stay separate.</p></>}
            <p className="lbl">2 · {newMode ? 'First room (optional)' : 'Room in this building'}</p></>}
          <div className="two"><label>Room name<input required={!newMode} value={form.name} placeholder="e.g. Com Lab 1" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label>Floor<select value={newMode ? (form.floor_id || floorOpts(form)[0]?.name || '') : (floorOpts(form).some((x) => String(x.id) === String(form.floor_id)) ? form.floor_id : floorOpts(form)[0]?.id || '')} onChange={(e) => setForm({ ...form, floor_id: newMode ? e.target.value : Number(e.target.value) })}>
              {floorOpts(form).map((f) => <option key={f.id || f.name} value={newMode ? f.name : f.id}>{f.name}</option>)}
            </select></label></div>
          <div className="two"><label>Room type<input list="rtypes" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></label>
            <label>Chairs / seats<input type="number" min="1" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label></div>
          <datalist id="rtypes">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
          <p className="lbl">Room status</p><div className="seg">{STATUS.map(([k, l]) => <button type="button" key={k} className={`${form.status === k ? 'on' : ''} s-${k}`} onClick={() => setForm({ ...form, status: k })}>{l}</button>)}</div>
          {amns.length > 0 && <>
            <p className="lbl">Amenities</p>
            <div className="tchips">{amns.map((a) => <button type="button" key={a.id} className={(form.amenity_ids || []).includes(a.id) ? 'on' : ''} onClick={() => togAmn(a.id)}>{a.name}</button>)}</div>
          </>}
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
          <p className="lbl">Floors (top floor first)</p>
          <Floors value={bform.floors} onChange={(v) => setBform({ ...bform, floors: v })} onRemoveId={(id) => setBform((prev) => ({ ...prev, removedFloors: [...(prev.removedFloors || []), id] }))} />
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 22 }}><button type="button" className="danger" onClick={removeBuilding}>Delete building</button>
            <span className="row" style={{ margin: 0 }}><button type="button" className="ghost" onClick={() => setBform(null)}>Cancel</button><button>Save</button></span></div>
        </form></div>)}
    </>
  )
}
