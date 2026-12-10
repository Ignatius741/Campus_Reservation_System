// Campus scene used on the login screen and dashboard banner (swap for a real photo via /public if you like).
export default function Skyline({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FCE3B8" /><stop offset="1" stopColor="#F4B97A" /></linearGradient></defs>
      <rect width="1200" height="800" fill="url(#sk)" /><circle cx="940" cy="230" r="70" fill="#FFF3D6" />
      <path d="M0 560 Q300 400 600 520 T1200 480 V800 H0Z" fill="#8FB58A" />
      <rect x="520" y="300" width="520" height="250" fill="#B4513A" /><path d="M492 304 L780 190 L1068 304Z" fill="#8E3B2A" />
      {[0, 1, 2, 3, 4].map((c) => [0, 1].map((r) => <rect key={c + '-' + r} x={560 + c * 98} y={334 + r * 100} width="52" height="60" rx="5" fill="#FFE7B0" />))}
      <rect x="752" y="450" width="56" height="100" fill="#5C2A20" />
      <path d="M0 640 Q400 580 900 640 T1200 620 V800 H0Z" fill="#4E8A5A" />
      {[[60, 600], [190, 640], [1090, 610], [1160, 650], [470, 650]].map(([x, y]) => <g key={x}><rect x={x - 5} y={y} width="10" height="70" fill="#4A3426" /><circle cx={x} cy={y} r="60" fill="#2F6B3E" /></g>)}
    </svg>
  )
}
