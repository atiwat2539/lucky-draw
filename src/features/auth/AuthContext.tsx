import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { Profile, UserRole } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  assignedEventIds: Set<string>
  loading: boolean
  isAdmin: boolean
  isStaff: boolean
  isViewer: boolean
  canManageEvent: (eventId: string, createdBy?: string | null) => boolean
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signUp: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ error: Error | null; needsEmailConfirmation: boolean }>
  signOut: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<{ error: Error | null }>
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [assignedEventIds, setAssignedEventIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  const loadProfileAndAssignments = useCallback(async (userId: string) => {
    const [{ data: profileData }, { data: staffData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('event_staff').select('event_id').eq('user_id', userId),
    ])

    setProfile((profileData as Profile | null) ?? null)
    setAssignedEventIds(
      new Set(((staffData as Array<{ event_id: string }> | null) ?? []).map((r) => r.event_id))
    )
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let mounted = true

    async function initAuth() {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession()
        if (!mounted) return
        setSession(initialSession)
        if (initialSession?.user) {
          await loadProfileAndAssignments(initialSession.user.id)
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    void initAuth()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) {
        void loadProfileAndAssignments(nextSession.user.id)
      } else {
        setProfile(null)
        setAssignedEventIds(new Set())
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadProfileAndAssignments])

  const role: UserRole | null = profile?.is_active ? profile.role : null
  const isAdmin = role === 'admin'
  const isStaff = role === 'staff'
  const isViewer = role === 'viewer'

  const canManageEvent = useCallback(
    (eventId: string, createdBy?: string | null) => {
      if (isAdmin) return true
      if (!isStaff || !session?.user) return false
      if (assignedEventIds.has(eventId)) return true
      if (createdBy && createdBy === session.user.id) return true
      return false
    },
    [isAdmin, isStaff, assignedEventIds, session]
  )

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? new Error(error.message) : null }
  }, [])

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    })
    return {
      error: error ? new Error(error.message) : null,
      needsEmailConfirmation: Boolean(!error && data.user && !data.session),
    }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setAssignedEventIds(new Set())
  }, [])

  const sendPasswordReset = useCallback(async (email: string) => {
    const redirectTo = `${window.location.origin}/reset-password`
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
    return { error: error ? new Error(error.message) : null }
  }, [])

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    return { error: error ? new Error(error.message) : null }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user) {
      await loadProfileAndAssignments(session.user.id)
    }
  }, [session, loadProfileAndAssignments])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      assignedEventIds,
      loading,
      isAdmin,
      isStaff,
      isViewer,
      canManageEvent,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
    }),
    [
      session,
      profile,
      assignedEventIds,
      loading,
      isAdmin,
      isStaff,
      isViewer,
      canManageEvent,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      updatePassword,
      refreshProfile,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
