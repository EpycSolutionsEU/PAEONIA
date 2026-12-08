// WebAuthn helpers shared by the sign-in and account-security screens.
//
// The ceremony (browser prompt) is driven here; the backend still performs all
// verification. Any user cancellation surfaces as a normal rejected promise so
// callers can show an inline message.
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser'
import { api } from './api'
import type { Passkey, User } from './api'

// True when the current browser can perform a WebAuthn ceremony.
export function webAuthnSupported(): boolean {
  return browserSupportsWebAuthn()
}

// Runs a full passkey sign-in and resolves with the authenticated user.
export async function signInWithPasskey(email: string): Promise<User> {
  const { challengeId, options } = await api.createPasskeyLoginOptions(email)
  const response = await startAuthentication({ optionsJSON: options })
  const { user } = await api.loginWithPasskey({ challengeId, response })
  return user
}

// Registers a new passkey for the signed-in user and returns the new list.
export async function addPasskey(name?: string): Promise<Passkey[]> {
  const { challengeId, options } = await api.createPasskeyOptions()
  const response = await startRegistration({ optionsJSON: options })
  const { passkeys } = await api.registerPasskey({ challengeId, response, name })
  return passkeys
}
