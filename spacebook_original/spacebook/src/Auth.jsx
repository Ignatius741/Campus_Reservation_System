import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
const Ctx = createContext()
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (!data.session) setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) { setProfile(null); setLoading(false) } })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) return
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data }) => { setProfile(data); setLoading(false) })
  }, [session])
  const refresh = useCallback(() => session && supabase.from('profiles').select('*').eq('id', session.user.id).single().then(({ data }) => setProfile(data)), [session])
  return <Ctx.Provider value={{ session, profile, loading, refresh, isAdmin: profile?.role === 'admin' }}>{children}</Ctx.Provider>
}
