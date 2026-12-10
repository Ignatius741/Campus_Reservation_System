const t = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const dateOf = (d) => new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
export const fmt = (s, e) => `${dateOf(s)}, ${t(s)} - ${t(e)}`
export const timeRange = (s, e) => `${t(s)} - ${t(e)}`
export const friendly = (e) =>
  e.code === '23P01' ? 'That time slot overlaps an existing reservation. Please choose another time.'
  : e.code === '23503' ? 'Cannot delete: this item is still in use elsewhere.' : e.message
export const todayStr = () => new Date().toLocaleDateString('en-CA')
export const byFloor = (a, b) => (a.floors?.sort_order ?? 99) - (b.floors?.sort_order ?? 99) || a.name.localeCompare(b.name, undefined, { numeric: true })
export const EQUIP = ['Air conditioning', 'Chairs', 'Floor tiles', 'Lights', 'Projector']
export const COND = { working: ['Working', 'ok'], needs_repair: ['Needs repair', 'warn'], broken: ['Broken', 'bad'], missing: ['Missing', 'bad'] }
export const PRI = { high: 'High', medium: 'Medium', low: 'Low' }
export const shortDate = (d) => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
