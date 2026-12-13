import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Ico } from './Icons'
const Ctx = createContext(null)
export const useUI = () => useContext(Ctx)
const KIND = { ok: 'success', success: 'success', err: 'error', error: 'error', warn: 'warn', info: 'info' }
const TITLE = { success: 'Done', error: 'Something went wrong', warn: 'Heads up', info: 'Notice' }
const ICON = { success: 'check', error: 'x', warn: 'alert', info: 'info' }

// In-page toast messages and confirm dialog (they replace the browser's alert() and confirm() pop-ups)
export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]), [dlg, setDlg] = useState(null), n = useRef(0)
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback((type, message, title) => {
    const id = ++n.current, kind = KIND[type] || 'info'
    setToasts((t) => [...t.slice(-3), { id, kind, message, title: title || TITLE[kind] }])
    setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4500)
  }, [dismiss])
  const confirm = useCallback((o) => new Promise((resolve) => setDlg({ ...o, resolve })), [])
  const close = (v) => { dlg?.resolve(v); setDlg(null) }
  useEffect(() => {
    if (!dlg) return
    const k = (e) => { if (e.key === 'Escape') { dlg.resolve(false); setDlg(null) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [dlg])
  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">{toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} role="status">
          <span className="tic"><Ico n={ICON[t.kind]} s={17} /></span>
          <div className="tbody"><b>{t.title}</b><p>{t.message}</p></div>
          <button className="tx" aria-label="Dismiss message" onClick={() => dismiss(t.id)}><Ico n="x" s={15} /></button>
          <i className="tbar" style={{ animationDuration: t.kind === 'error' ? '7s' : '4.5s' }} />
        </div>))}</div>
      {dlg && (
        <div className="modal" onClick={() => close(false)}>
          <div className="dlg confirm" role="alertdialog" aria-modal="true" aria-labelledby="cf-t" onClick={(e) => e.stopPropagation()}>
            <span className={`cfic ${dlg.danger ? 'bad' : ''}`}><Ico n={dlg.danger ? 'trash' : 'info'} s={24} /></span>
            <h3 id="cf-t">{dlg.title || 'Are you sure?'}</h3><p className="muted">{dlg.message}</p>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 22 }}>
              <button className="ghost" onClick={() => close(false)}>{dlg.cancelLabel || 'Cancel'}</button>
              <button autoFocus className={dlg.danger ? 'bad' : ''} onClick={() => close(true)}>{dlg.confirmLabel || 'Confirm'}</button></div>
          </div></div>)}
    </Ctx.Provider>
  )
}
