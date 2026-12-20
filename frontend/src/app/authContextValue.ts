import { createContext } from 'react'
import type { AuthSession, ConfirmSignUpInput, SignInInput, SignUpInput } from '../services/types'

export type AuthContextValue = {
  session: AuthSession | null
  loading: boolean
  isManager: boolean
  signIn: (input: SignInInput) => Promise<AuthSession>
  signUp: (input: SignUpInput) => Promise<void>
  confirmSignUp: (input: ConfirmSignUpInput) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
