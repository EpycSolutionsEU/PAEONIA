// Password change form for the account security area.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
      nextErrors.currentPassword = t('security.password.errors.currentRequired')
    }
    if (newPassword.length === 0) {
      nextErrors.newPassword = t('security.password.errors.newRequired')
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      nextErrors.newPassword = t('security.password.errors.tooShort', {
        count: MIN_PASSWORD_LENGTH,
      })
    }
    if (confirm.length === 0) {
      nextErrors.confirm = t('security.password.errors.confirmRequired')
    } else if (confirm !== newPassword) {
      nextErrors.confirm = t('security.password.errors.mismatch')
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
      setSuccess(t('security.password.success'))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SecuritySection
      title={t('security.password.title')}
      description={t('security.password.description')}
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <PasswordInput
          label={t('security.password.current')}
          name="currentPassword"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          error={fieldErrors.currentPassword}
        />
        <div>
          <PasswordInput
            label={t('security.password.new')}
            name="newPassword"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={fieldErrors.newPassword}
            hint={t('security.password.hint', { count: MIN_PASSWORD_LENGTH })}
          />
          <PasswordStrength password={newPassword} />
        </div>
        <PasswordInput
          label={t('security.password.confirm')}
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
          {submitting ? t('security.password.updating') : t('security.password.change')}
        </button>
      </form>
    </SecuritySection>
  )
}
