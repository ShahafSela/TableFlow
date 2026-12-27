import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCognitoAuthService } from './cognitoAuthService'

const sdk = vi.hoisted(() => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  fetchAuthSession: vi.fn(),
}))

vi.mock('amazon-cognito-identity-js', () => ({
  CognitoAuth: vi.fn(function () {
    return sdk
  }),
  sessionStorageAdapter: {},
}))

const named = (name: string) => Object.assign(new Error('raw English message'), { name })
const credentials = { email: 'a@example.com', password: 'x' }
const service = () =>
  createCognitoAuthService({ userPoolId: 'eu-north-1_test', userPoolClientId: 'test', region: 'eu-north-1' })

describe('createCognitoAuthService', () => {
  beforeEach(() => vi.resetAllMocks())

  it('translates Cognito errors', async () => {
    sdk.signUp.mockRejectedValue(named('UsernameExistsException'))
    await expect(service().signUp(credentials)).rejects.toThrow('כתובת האימייל כבר רשומה')
  })

  it('reports an unverified account', async () => {
    sdk.signIn.mockResolvedValue({ isSignedIn: false, nextStep: { signInStep: 'CONFIRM_SIGN_UP' } })
    await expect(service().signIn(credentials)).rejects.toMatchObject({
      status: 401,
      message: 'יש לאמת את כתובת האימייל לפני הכניסה',
    })
  })

  it('replaces a leftover session and reads groups from the ID token', async () => {
    sdk.signIn
      .mockRejectedValueOnce(named('UserAlreadyAuthenticatedException'))
      .mockResolvedValue({ isSignedIn: true })
    sdk.fetchAuthSession.mockResolvedValue({
      tokens: { idToken: { payload: { sub: 's', 'cognito:groups': ['Managers'] }, toString: () => 'jwt' } },
    })

    await expect(service().signIn(credentials)).resolves.toMatchObject({ groups: ['Managers'], idToken: 'jwt' })
    expect(sdk.signOut).toHaveBeenCalledOnce()
  })
})
