export const getTheme = () => localStorage.getItem('theme') || 'light'
export function applyTheme(t = getTheme()) {
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}
export function setTheme(t) { localStorage.setItem('theme', t); applyTheme(t) }
