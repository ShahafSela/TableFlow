// Implements: F-07
import { ApiError } from '../errors'
import type { AuthService } from '../interfaces'
import type { AuthSession, ConfirmSignUpInput, ResetPasswordInput, SignInInput, SignUpInput } from '../types'
import { mockUsers } from '../../mocks/users'
import { passwordIssues } from '../../lib/validation'

const SESSION_KEY = 'tableflow.mock.session'
const USERS_KEY = 'tableflow.mock.users'

type MockAccount = {
  sub: string
  email: string
  groups: string[]
  password: string
  confirmed: boolean
}

function readSession(): AuthSession | null {
  const raw = sessionStorage.getItem(SESSION_KEY)
  if (!raw) {
    return null
  }

  try {
    return JSON.parse(raw) as AuthSession
  } catch {
    sessionStorage.removeItem(SESSION_KEY)
    return null
  }
}

function readUsers(): MockAccount[] {
  const raw = sessionStorage.getItem(USERS_KEY)
  if (!raw) {
    return mockUsers.map((user) => ({ ...user, confirmed: true }))
  }

  try {
    return JSON.parse(raw) as MockAccount[]
  } catch {
    return mockUsers.map((user) => ({ ...user, confirmed: true }))
  }
}

function writeUsers(users: MockAccount[]) {
  sessionStorage.setItem(USERS_KEY, JSON.stringify(users))
}

export function createMockAuthService(): AuthService {
  return {
    async signUp(input: SignUpInput): Promise<void> {
      const issues = passwordIssues(input.password)
      if (issues.length > 0) {
        throw new ApiError(400, `הסיסמה חייבת לכלול ${issues.join(', ')}`)
      }

      const users = readUsers()
      if (users.some((user) => user.email === input.email)) {
        throw new ApiError(400, 'כתובת האימייל כבר רשומה')
      }

      users.push({
        sub: `mock-${crypto.randomUUID()}`,
        email: input.email,
        groups: ['Customers'],
        password: input.password,
        confirmed: false,
      })
      writeUsers(users)
    },

    async confirmSignUp(input: ConfirmSignUpInput): Promise<void> {
      if (input.code !== '123456') {
        throw new ApiError(400, 'קוד האימות שגוי. במצב הדגמה השתמשו ב־123456')
      }

      const users = readUsers()
      const user = users.find((candidate) => candidate.email === input.email)
      if (!user) {
        throw new ApiError(404, 'המשתמש לא נמצא')
      }
      user.confirmed = true
      writeUsers(users)
    },

    async signIn(input: SignInInput): Promise<AuthSession> {
      const user = readUsers().find(
        (candidate) => candidate.email === input.email && candidate.password === input.password,
      )
      if (!user) {
        throw new ApiError(401, 'אימייל או סיסמה שגויים')
      }
      if (!user.confirmed) {
        throw new ApiError(401, 'יש לאמת את כתובת האימייל לפני הכניסה')
      }

      const session: AuthSession = {
        sub: user.sub,
        email: user.email,
        groups: [...user.groups],
        idToken: `mock-id-token:${user.sub}`,
      }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
      return session
    },

    async requestPasswordReset(): Promise<void> {
      // Nothing is sent in demo mode; the screen shows the code.
    },

    async resetPassword(input: ResetPasswordInput): Promise<void> {
      const users = readUsers()
      const user = users.find((candidate) => candidate.email === input.email)
      if (!user || input.code !== '123456') {
        throw new ApiError(400, 'קוד האימות שגוי. במצב הדגמה השתמשו ב־123456')
      }
      const issues = passwordIssues(input.password)
      if (issues.length > 0) {
        throw new ApiError(400, `הסיסמה חייבת לכלול ${issues.join(', ')}`)
      }
      user.password = input.password
      writeUsers(users)
    },

    async signOut(): Promise<void> {
      sessionStorage.removeItem(SESSION_KEY)
    },

    async getSession(): Promise<AuthSession | null> {
      return readSession()
    },

    async getIdToken(): Promise<string | null> {
      return readSession()?.idToken ?? null
    },
  }
}
