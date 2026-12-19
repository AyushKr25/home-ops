import { supabase } from '@/lib/supabase'
import { Business, BusinessMember, Profile, UserRole } from '@/types'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react'

interface AuthContextType {
  user: Profile | null
  business: Business | null
  membership: BusinessMember | null
  role: UserRole | null
  problem: string
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [membership, setMembership] = useState<BusinessMember | null>(null)
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  const [problem, setProblem] = useState('')
  const version = useRef(0)

  async function refreshSession() {
    const key = ++version.current
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (key !== version.current) return
      if (!session) {
        setUser(null)
        setBusiness(null)
        setMembership(null)
        setProblem('')
        return
      }
      const { data, error } = await supabase
        .from('business_members')
        .select('*, business:businesses(*), profile:profiles(*)')
        .eq('user_id', session.user.id)
        .single()
      if (error || !data?.business || !data.profile) throw new Error('No active membership')
      if (key !== version.current) return
      setMembership(data)
      setBusiness(data.business)
      setUser(data.profile)
      setProblem('')
    } catch {
      if (key !== version.current) return
      setUser(null)
      setMembership(null)
      setBusiness(null)
      setProblem(
        'Unable to open this account. Check your connection or ask the administrator to check access.',
      )
    } finally {
      if (key === version.current) setLoading(false)
    }
  }

  useEffect(() => {
    // Avoid calling Auth while its callback holds the session lock.
    let timer: ReturnType<typeof setTimeout>
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      clearTimeout(timer)
      if (event === 'SIGNED_OUT' || !session) {
        version.current++
        setUser(null)
        setBusiness(null)
        setMembership(null)
        setLoading(false)
        setProblem('')
        queryClient.clear()
        document.documentElement.classList.remove('dark')
        return
      }
      timer = setTimeout(refreshSession, 0)
    })
    return () => {
      version.current++
      clearTimeout(timer)
      subscription.unsubscribe()
    }
  }, [queryClient])

  async function signIn(email: string, password: string) {
    setProblem('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) await refreshSession()
    return { error }
  }
  async function signUp(email: string, password: string, fullName: string) {
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: window.location.origin + '/login',
      },
    })
    return { error }
  }
  async function signOut() {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) throw error
  }
  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        membership,
        role: membership?.role || null,
        loading,
        problem,
        signIn,
        signUp,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function useBusiness() {
  const { business, membership, role } = useAuth()
  return { business, membership, role }
}
