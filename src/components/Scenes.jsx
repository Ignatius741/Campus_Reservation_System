// Illustrated room scenes. To use real photos, replace <RoomScene/> with an <img> (see README).
const WALL = { pod: '#EADFCB', lec: '#D9DED5', lab: '#DDE6EE', grp: '#F0E3D0' }
export const sceneFor = (type = '') => /multimedia/i.test(type) ? 'pod' : /math|class|lecture|audit/i.test(type) ? 'lec' : /ict|meeting|office|conference/i.test(type) ? 'grp' : /computer|lab|studio/i.test(type) ? 'lab' : 'pod'
export function RoomScene({ kind = 'pod' }) {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="400" height="260" fill={WALL[kind]} /><rect y="190" width="400" height="70" fill="#C9A87C" />
      {kind === 'pod' && <g><rect x="250" y="36" width="116" height="96" rx="6" fill="#BFE3F2" /><path d="M308 36v96M250 84h116" stroke="#fff" strokeWidth="4" />
        <rect x="80" y="150" width="230" height="14" rx="4" fill="#8A5A35" /><rect x="96" y="164" width="8" height="48" fill="#6D4528" /><rect x="286" y="164" width="8" height="48" fill="#6D4528" />
        <rect x="120" y="108" width="46" height="42" rx="10" fill="#14532D" /><rect x="214" y="108" width="46" height="42" rx="10" fill="#2F7A48" />
        <path d="M60 40v70" stroke="#6D4528" strokeWidth="3" /><circle cx="60" cy="40" r="16" fill="#F59E0B" /><circle cx="340" cy="200" r="22" fill="#4E8A5A" /><rect x="330" y="214" width="20" height="22" rx="3" fill="#B4513A" /></g>}
      {kind === 'lec' && <g><rect x="90" y="24" width="220" height="86" rx="6" fill="#fff" /><rect x="100" y="34" width="120" height="8" rx="4" fill="#14532D" opacity=".5" /><rect x="100" y="52" width="180" height="6" rx="3" fill="#B8C4B9" />
        {[0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => <rect key={r + '-' + c} x={24 + c * 40 - r * 4} y={140 + r * 34} width={28 + r * 4} height={20 + r * 4} rx="7" fill={r % 2 ? '#2F7A48' : '#14532D'} />))}</g>}
      {kind === 'lab' && <g>{[0, 1, 2, 3].map((c) => <g key={c}><rect x={34 + c * 90} y="104" width="64" height="44" rx="4" fill="#1F2A37" /><rect x={40 + c * 90} y="110" width="52" height="32" fill="#7DB7E8" /><circle cx={66 + c * 90} cy="206" r="18" fill="#14532D" /></g>)}<rect x="20" y="158" width="360" height="14" rx="4" fill="#B9A27A" /></g>}
      {kind === 'grp' && <g><ellipse cx="200" cy="170" rx="110" ry="32" fill="#8A5A35" /><rect x="194" y="170" width="12" height="46" fill="#6D4528" />
        {[[110, 150], [290, 150], [150, 126], [250, 126]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="20" fill={i % 2 ? '#2F7A48' : '#14532D'} />)}
        {[120, 200, 280].map((x) => <g key={x}><path d={`M${x} 0v30`} stroke="#6D4528" strokeWidth="2" /><path d={`M${x - 18} 46q18-26 36 0z`} fill="#F59E0B" /></g>)}</g>}
    </svg>
  )
}
