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
        const message = error instanceof Error ? error.message : 'Sign-up failed'
        throw new ApiError(400, message)
      }
    },

    async confirmSignUp(input: ConfirmSignUpInput): Promise<void> {
      try {
        await auth.confirmSignUp({
          username: input.email,
          confirmationCode: input.code,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Confirmation failed'
        throw new ApiError(400, message)
      }
    },

    async signIn(input: SignInInput): Promise<AuthSession> {
      try {
        const result = await auth.signIn({
          username: input.email,
          password: input.password,
        })
        if (!result.isSignedIn) {
          throw new ApiError(401, `Additional sign-in step required: ${result.nextStep.signInStep}`)
        }
        const session = await readSession(input.email)
        if (!session) {
          throw new ApiError(401, 'Cognito did not return an ID token')
        }
        return session
      } catch (error) {
        if (error instanceof ApiError) {
          throw error
        }
        const message = error instanceof Error ? error.message : 'Sign-in failed'
        throw new ApiError(401, message)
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
