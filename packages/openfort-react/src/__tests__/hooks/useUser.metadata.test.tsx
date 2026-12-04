import { ChainTypeEnum, EmbeddedState } from '@openfort/openfort-js'
import { act, render } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockOpenfortClient, type MockOpenfortClient } from '../mocks/openfortClient.js'

let mockClient: MockOpenfortClient

vi.mock('../../openfort/core', () => ({
  createOpenfortClient: () => mockClient,
}))
vi.mock('../../components/Openfort/useOpenfort', () => {
  const hook = () => ({
    walletConfig: undefined,
    chainType: ChainTypeEnum.EVM,
    setChainType: () => {},
    uiConfig: { walletConnectName: undefined },
    open: false,
    route: null,
    connector: null,
  })
  return { useOpenfort: hook, useOpenfortConfig: hook, useOpenfortRouting: hook }
})
vi.mock('../../wallets/useExternalConnectors', () => ({
  mapBridgeConnectorsToWalletProps: () => [],
}))
vi.mock('../../hooks/useConnectLifecycle', () => ({
  useConnectLifecycle: () => {},
}))
vi.mock('../../ethereum/OpenfortEthereumBridgeContext', () => ({
  OpenfortEthereumBridgeContext: { Provider: ({ children }: { children?: ReactNode }) => children },
}))
vi.mock('../../hooks/openfort/auth/useConnectToWalletPostAuth.js', () => ({
  useConnectToWalletPostAuth: () => ({ tryUseWallet: async () => ({}) }),
}))

const { CoreOpenfortProvider } = await import('../../openfort/CoreOpenfortProvider.js')
const { useEmailAuth } = await import('../../hooks/openfort/auth/useEmailAuth.js')
const { useEmailOtpAuth } = await import('../../hooks/openfort/auth/useEmailOtpAuth.js')
const { useGuestAuth } = await import('../../hooks/openfort/auth/useGuestAuth.js')
const { usePhoneOtpAuth } = await import('../../hooks/openfort/auth/usePhoneOtpAuth.js')
const { useUser } = await import('../../hooks/openfort/useUser.js')

const metadata = { acceptedTerms: true, termsVersion: '2026-11', consent: { marketing: false } }

type Hooks = {
  emailAuth: ReturnType<typeof useEmailAuth>
  emailOtpAuth: ReturnType<typeof useEmailOtpAuth>
  guestAuth: ReturnType<typeof useGuestAuth>
  phoneOtpAuth: ReturnType<typeof usePhoneOtpAuth>
  user: ReturnType<typeof useUser>
}

describe('useUser metadata after sign-in', () => {
  beforeEach(() => {
    mockClient = createMockOpenfortClient()
    mockClient.user.get.mockImplementation(async () => ({ id: 'usr_1', linkedAccounts: [], metadata }))
    const logIn = vi.fn(async () => {
      mockClient._test.setEmbeddedState(EmbeddedState.EMBEDDED_SIGNER_NOT_CONFIGURED)
      return { token: 'session-token', user: { id: 'usr_1', linkedAccounts: [] } }
    })
    Object.assign(mockClient.auth, {
      logInWithEmailPassword: logIn,
      signUpWithEmailPassword: logIn,
      logInWithEmailOtp: logIn,
      logInWithPhoneOtp: logIn,
      linkPhoneOtp: vi.fn(async () => ({ token: 'session-token', user: { id: 'usr_1', linkedAccounts: [] } })),
      signUpGuest: logIn,
    })
  })

  afterEach(() => {
    mockClient._test.reset()
  })

  async function mountHooks() {
    let hooks!: Hooks
    function Probe() {
      hooks = {
        emailAuth: useEmailAuth(),
        emailOtpAuth: useEmailOtpAuth(),
        guestAuth: useGuestAuth(),
        phoneOtpAuth: usePhoneOtpAuth(),
        user: useUser(),
      }
      return null
    }
    await act(async () => {
      render(
        createElement(
          CoreOpenfortProvider,
          { openfortConfig: { baseConfiguration: { publishableKey: 'pk' } } },
          createElement(Probe)
        )
      )
    })
    await act(async () => {
      mockClient._test.setEmbeddedState(EmbeddedState.UNAUTHENTICATED)
    })
    return () => hooks
  }

  it.each([
    ['email and password sign-in', (h: Hooks) => h.emailAuth.signInEmail({ email: 'a@b.co', password: 'pw' })],
    ['email and password sign-up', (h: Hooks) => h.emailAuth.signUpEmail({ email: 'a@b.co', password: 'pw' })],
    ['email OTP', (h: Hooks) => h.emailOtpAuth.signInEmailOtp({ email: 'a@b.co', otp: '123456' })],
    ['phone OTP', (h: Hooks) => h.phoneOtpAuth.logInWithPhoneOtp({ phoneNumber: '+34600000000', otp: '123456' })],
    ['guest sign-up', (h: Hooks) => h.guestAuth.signUpGuest()],
  ])('returns the metadata set from the backend after %s', async (_method, signIn) => {
    const getHooks = await mountHooks()

    let result!: Awaited<ReturnType<typeof signIn>>
    await act(async () => {
      result = await signIn(getHooks())
    })

    expect(result.error).toBeUndefined()
    expect(result.user?.metadata).toEqual(metadata)
    expect(getHooks().user.user?.metadata).toEqual(metadata)
  })

  it('returns refreshed user with metadata after linkPhoneOtp', async () => {
    const getHooks = await mountHooks()

    let result!: Awaited<ReturnType<Hooks['phoneOtpAuth']['linkPhoneOtp']>>
    await act(async () => {
      result = await getHooks().phoneOtpAuth.linkPhoneOtp({ phoneNumber: '+34600000000', otp: '123456' })
    })

    expect(result.error).toBeUndefined()
    expect(result.user?.metadata).toEqual(metadata)
    expect(getHooks().user.user?.metadata).toEqual(metadata)
  })

  it('keeps the hydrated user when the state machine triggers a concurrent user fetch', async () => {
    const getHooks = await mountHooks()

    let resolveFirst!: (u: unknown) => void
    let resolveSecond!: (u: unknown) => void
    mockClient.user.get
      .mockReturnValueOnce(new Promise((r) => (resolveFirst = r)))
      .mockReturnValueOnce(new Promise((r) => (resolveSecond = r)))
    mockClient.auth.logInWithEmailPassword.mockImplementationOnce(async () => ({
      token: 'session-token',
      user: { id: 'usr_1', linkedAccounts: [] },
    }))

    let pendingSignIn!: ReturnType<Hooks['emailAuth']['signInEmail']>
    await act(async () => {
      pendingSignIn = getHooks().emailAuth.signInEmail({ email: 'a@b.co', password: 'pw' })
    })

    await act(async () => {
      mockClient._test.setEmbeddedState(EmbeddedState.EMBEDDED_SIGNER_NOT_CONFIGURED)
    })

    let result!: Awaited<typeof pendingSignIn>
    await act(async () => {
      resolveFirst({ id: 'usr_1', linkedAccounts: [], metadata: { acceptedTerms: false } })
      resolveSecond({ id: 'usr_1', linkedAccounts: [], metadata })
      result = await pendingSignIn
    })

    expect(result.error).toBeUndefined()
    expect(result.user?.metadata).toEqual(metadata)
    expect(getHooks().user.user?.metadata).toEqual(metadata)
  })

  it('falls back to the sign-in user if client.user.get fails transiently', async () => {
    const getHooks = await mountHooks()
    mockClient.user.get.mockRejectedValue(new Error('network blip'))

    let result!: Awaited<ReturnType<Hooks['emailAuth']['signInEmail']>>
    await act(async () => {
      result = await getHooks().emailAuth.signInEmail({ email: 'a@b.co', password: 'pw' })
    })

    expect(result.error).toBeUndefined()
    expect(result.user).toEqual({ id: 'usr_1', linkedAccounts: [] })
    expect(getHooks().user.user).toEqual({ id: 'usr_1', linkedAccounts: [] })
  })
})
