// Public page to request a password reset link.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { isValidEmail } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    if (email.trim().length === 0) {
      setFieldError(t('auth.errors.emailRequired'))
      return
    }
    if (!isValidEmail(email)) {
      setFieldError(t('auth.errors.emailInvalid'))
      return
    }
    setFieldError(undefined)
    setError(null)
    setSubmitting(true)
    try {
      await api.requestPasswordReset(email.trim())
      setSent(true)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <AuthCard
        title={t('auth.forgotPassword.title')}
        description={sent ? undefined : t('auth.forgotPassword.description')}
        footer={
          <Link className="link" to="/login">
            {t('auth.common.backToSignIn')}
          </Link>
        }
      >
        {sent ? (
          <AuthStatus
            variant="success"
            title={t('auth.forgotPassword.sentTitle')}
            description={t('auth.forgotPassword.sentDescription', { email: email.trim() })}
          >
            <Link className="link" to="/login">
              {t('auth.forgotPassword.returnToSignIn')}
            </Link>
          </AuthStatus>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <AuthInput
              label={t('auth.fields.email')}
              type="email"
              name="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldError}
            />
            {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
            <AuthButton loading={submitting}>
              {submitting ? t('auth.forgotPassword.submitting') : t('auth.forgotPassword.submit')}
            </AuthButton>
          </form>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
