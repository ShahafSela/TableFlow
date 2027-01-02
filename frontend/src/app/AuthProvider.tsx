// Implements: F-07
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthSession, ConfirmSignUpInput, ResetPasswordInput, SignInInput, SignUpInput } from '../services/types'
import { AuthContext } from './authContextValue'
import { useServices } from './useServices'

export function AuthProvider({ children }: { children: ReactNode }) {
  const { auth } = useServices()
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    auth
      .getSession()
      .then((value) => {
        if (active) {
          setSession(value)
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [auth])

  const value = useMemo(
    () => ({
      session,
      loading,
      isManager: Boolean(session?.groups.includes('Managers')),
      signIn: async (input: SignInInput) => {
        const next = await auth.signIn(input)
        setSession(next)
        return next
      },
      signUp: (input: SignUpInput) => auth.signUp(input),
      confirmSignUp: (input: ConfirmSignUpInput) => auth.confirmSignUp(input),
      requestPasswordReset: (email: string) => auth.requestPasswordReset(email),
      resetPassword: (input: ResetPasswordInput) => auth.resetPassword(input),
      signOut: async () => {
        await auth.signOut()
        setSession(null)
      },
    }),
    [auth, loading, session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
