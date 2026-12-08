// Email address panel: shows the current address and starts an email change.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import { isValidEmail } from '../../lib/validation'
import { useSession } from '../../session/SessionContext'
import { AuthInput } from '../auth/AuthInput'
import { PasswordInput } from '../auth/PasswordInput'
import { AuthFeedback } from '../auth/AuthFeedback'
import { SecuritySection } from './SecuritySection'

export function EmailSection() {
  const { user } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length === 0) {
      setError('Enter your password to confirm the change.')
      return
    }

    setError(null)
    setSuccess(null)
    setSubmitting(true)
    try {
      const { pendingEmail } = await api.changeEmail({ email: email.trim(), password })
      setEmail('')
      setPassword('')
      setSuccess(
        `We sent a confirmation link to ${pendingEmail}. Open it to finish changing your email address.`,
      )
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SecuritySection
      title="Email address"
      description="Used to sign in and to receive security notifications."
    >
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-foreground">
        <span className="font-medium">{user?.email ?? '—'}</span>
        {user?.emailVerified ? (
          <span className="badge badge-success">Verified</span>
        ) : (
          <span className="badge bg-warning/15 text-warning">Unverified</span>
        )}
      </div>
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <AuthInput
          label="New email address"
          type="email"
          name="newEmail"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordInput
          label="Current password"
          name="confirmPassword"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
        {success !== null && <AuthFeedback variant="success">{success}</AuthFeedback>}
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? 'Sending…' : 'Send confirmation link'}
        </button>
      </form>
    </SecuritySection>
  )
}
