// Implements: F-07
import {
  CognitoAuth,
  sessionStorageAdapter,
  type JWT,
} from 'amazon-cognito-identity-js'
import { ApiError } from '../errors'
import type { AuthService } from '../interfaces'
import type { AuthSession, ConfirmSignUpInput, SignInInput, SignUpInput } from '../types'

type CognitoAuthConfig = {
  userPoolId: string
  userPoolClientId: string
  region: string
}

const COGNITO_MESSAGES: Record<string, string> = {
  NotAuthorizedException: 'אימייל או סיסמה שגויים',
  UserNotFoundException: 'אימייל או סיסמה שגויים',
  UserNotConfirmedException: 'יש לאמת את כתובת האימייל לפני הכניסה',
  UsernameExistsException: 'כתובת האימייל כבר רשומה',
  InvalidPasswordException: 'הסיסמה לא עומדת בדרישות: 8 תווים לפחות, אות גדולה, אות קטנה וספרה',
  CodeMismatchException: 'קוד האימות שגוי',
  ExpiredCodeException: 'תוקף קוד האימות פג',
  PasswordResetRequiredException: 'נדרש איפוס סיסמה. פנו למסעדה.',
  LimitExceededException: 'יותר מדי ניסיונות. נסו שוב מאוחר יותר.',
  TooManyRequestsException: 'יותר מדי ניסיונות. נסו שוב מאוחר יותר.',
}

function toApiError(error: unknown, status: number): ApiError {
  if (error instanceof ApiError) {
    return error
  }
  const name = error instanceof Error ? error.name : ''
  return new ApiError(status, COGNITO_MESSAGES[name] ?? 'הפעולה נכשלה. נסו שוב.')
}

function readGroups(token: JWT): string[] {
  const claim = token.payload['cognito:groups']
  if (Array.isArray(claim)) {
    return claim.map(String)
  }
  if (typeof claim === 'string' && claim.length > 0) {
    return claim.split(',').map((group) => group.trim())
  }
  return []
}

function toAuthSession(idToken: JWT, fallbackEmail: string): AuthSession {
  return {
    sub: String(idToken.payload.sub ?? ''),
    email: String(idToken.payload.email ?? fallbackEmail),
    groups: readGroups(idToken),
    idToken: idToken.toString(),
  }
}

export function createCognitoAuthService(config: CognitoAuthConfig): AuthService {
  const auth = new CognitoAuth({
    userPoolId: config.userPoolId,
    clientId: config.userPoolClientId,
    region: config.region,
    tokenStorage: sessionStorageAdapter,
  })

  async function readSession(fallbackEmail = ''): Promise<AuthSession | null> {
    const session = await auth.fetchAuthSession()
    const idToken = session.tokens?.idToken
    if (!idToken) {
      return null
    }
    return toAuthSession(idToken, fallbackEmail)
  }

  return {
    async signUp(input: SignUpInput): Promise<void> {
      try {
        await auth.signUp({
          username: input.email,
          password: input.password,
          options: {
            userAttributes: { email: input.email },
          },
        })
      } catch (error) {
        throw toApiError(error, 400)
      }
    },

    async confirmSignUp(input: ConfirmSignUpInput): Promise<void> {
      try {
        await auth.confirmSignUp({
          username: input.email,
          confirmationCode: input.code,
        })
      } catch (error) {
        throw toApiError(error, 400)
      }
    },

    async signIn(input: SignInInput): Promise<AuthSession> {
      try {
        const attempt = () => auth.signIn({ username: input.email, password: input.password })
        const result = await attempt().catch(async (error: unknown) => {
          // A session left in this tab blocks a new sign-in; drop it and retry once.
          if (!(error instanceof Error && error.name === 'UserAlreadyAuthenticatedException')) {
            throw error
          }
          await auth.signOut()
          return attempt()
        })
        if (!result.isSignedIn) {
          // An unverified account is reported as a next step, not as an error.
          throw new ApiError(
            401,
            result.nextStep.signInStep === 'CONFIRM_SIGN_UP'
              ? COGNITO_MESSAGES.UserNotConfirmedException
              : 'החשבון דורש שלב התחברות נוסף שעדיין לא נתמך כאן',
          )
        }
        const session = await readSession(input.email)
        if (!session) {
          throw new ApiError(401, 'ההתחברות נכשלה. נסו שוב.')
        }
        return session
      } catch (error) {
        throw toApiError(error, 401)
      }
    },

    async signOut(): Promise<void> {
      await auth.signOut()
    },

    async getSession(): Promise<AuthSession | null> {
      try {
        return await readSession()
      } catch {
        return null
      }
    },

    async getIdToken(): Promise<string | null> {
      try {
        const session = await readSession()
        return session?.idToken ?? null
      } catch {
        return null
      }
    },
  }
}
