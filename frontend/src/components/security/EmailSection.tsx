// Email address panel: shows the current address and starts an email change.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../../lib/api'
import { isValidEmail } from '../../lib/validation'
import { useSession } from '../../session/SessionContext'
import { AuthInput } from '../auth/AuthInput'
import { PasswordInput } from '../auth/PasswordInput'
import { AuthFeedback } from '../auth/AuthFeedback'
import { SecuritySection } from './SecuritySection'

export function EmailSection() {
  const { t } = useTranslation()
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
      setError(t('security.email.errors.invalid'))
      return
    }
    if (password.length === 0) {
      setError(t('security.email.errors.passwordRequired'))
      return
    }

    setError(null)
    setSuccess(null)
    setSubmitting(true)
    try {
      const { pendingEmail } = await api.changeEmail({ email: email.trim(), password })
      setEmail('')
      setPassword('')
      setSuccess(t('security.email.success', { email: pendingEmail }))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SecuritySection
      title={t('security.email.title')}
      description={t('security.email.description')}
    >
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-foreground">
        <span className="font-medium">{user?.email ?? '—'}</span>
        {user?.emailVerified ? (
          <span className="badge badge-success">{t('security.email.verified')}</span>
        ) : (
          <span className="badge bg-warning/15 text-warning">
            {t('security.email.unverified')}
          </span>
        )}
      </div>
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <AuthInput
          label={t('security.email.newEmail')}
          type="email"
          name="newEmail"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordInput
          label={t('security.email.currentPassword')}
          name="confirmPassword"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
        {success !== null && <AuthFeedback variant="success">{success}</AuthFeedback>}
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? t('security.email.sending') : t('security.email.sendConfirm')}
        </button>
      </form>
    </SecuritySection>
  )
}
