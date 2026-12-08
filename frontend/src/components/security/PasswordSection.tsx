// Password change form for the account security area.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import { MIN_PASSWORD_LENGTH } from '../../lib/validation'
import { PasswordInput } from '../auth/PasswordInput'
import { PasswordStrength } from '../auth/PasswordStrength'
import { AuthFeedback } from '../auth/AuthFeedback'
import { SecuritySection } from './SecuritySection'

interface FieldErrors {
  currentPassword?: string
  newPassword?: string
  confirm?: string
}

export function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    const nextErrors: FieldErrors = {}
    if (currentPassword.length === 0) {
      nextErrors.currentPassword = 'Enter your current password.'
    }
    if (newPassword.length === 0) {
      nextErrors.newPassword = 'Choose a new password.'
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      nextErrors.newPassword = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    }
    if (confirm.length === 0) {
      nextErrors.confirm = 'Repeat your new password.'
    } else if (confirm !== newPassword) {
      nextErrors.confirm = 'The passwords do not match.'
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setSuccess(null)
    setSubmitting(true)
    try {
      await api.changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirm('')
      setSuccess('Your password has been changed. Other devices were signed out.')
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SecuritySection
      title="Password"
      description="Choose a strong password you do not reuse anywhere else."
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <PasswordInput
          label="Current password"
          name="currentPassword"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          error={fieldErrors.currentPassword}
        />
        <div>
          <PasswordInput
            label="New password"
            name="newPassword"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={fieldErrors.newPassword}
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          />
          <PasswordStrength password={newPassword} />
        </div>
        <PasswordInput
          label="Confirm new password"
          name="confirmNewPassword"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={fieldErrors.confirm}
        />
        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
        {success !== null && <AuthFeedback variant="success">{success}</AuthFeedback>}
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? 'Updating…' : 'Change password'}
        </button>
      </form>
    </SecuritySection>
  )
}
