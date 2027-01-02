import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCognitoAuthService } from './cognitoAuthService'

const sdk = vi.hoisted(() => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  resetPassword: vi.fn(),
  confirmResetPassword: vi.fn(),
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

  it('asks for a reset code without revealing whether the account exists', async () => {
    await service().requestPasswordReset('a@example.com')
    expect(sdk.resetPassword).toHaveBeenCalledWith({ username: 'a@example.com' })

    sdk.resetPassword.mockRejectedValue(named('UserNotFoundException'))
    await expect(service().requestPasswordReset('b@example.com')).resolves.toBeUndefined()

    sdk.resetPassword.mockRejectedValue(named('LimitExceededException'))
    await expect(service().requestPasswordReset('a@example.com')).rejects.toThrow('יותר מדי ניסיונות')
  })

  it('sets a new password with the code', async () => {
    const input = { email: 'a@example.com', code: '123456', password: 'NewPass1' }
    await service().resetPassword(input)
    expect(sdk.confirmResetPassword).toHaveBeenCalledWith({
      username: 'a@example.com', confirmationCode: '123456', newPassword: 'NewPass1',
    })

    for (const name of ['CodeMismatchException', 'UserNotFoundException']) {
      sdk.confirmResetPassword.mockRejectedValue(named(name))
      await expect(service().resetPassword(input)).rejects.toThrow('קוד האימות שגוי')
    }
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
