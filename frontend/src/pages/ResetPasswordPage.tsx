// Public page to set a new password from a reset link.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { MIN_PASSWORD_LENGTH } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { PasswordInput } from '../components/auth/PasswordInput'
import { PasswordStrength } from '../components/auth/PasswordStrength'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'

interface FieldErrors {
  password?: string
  confirm?: string
}

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    const nextErrors: FieldErrors = {}
    if (password.length === 0) {
      nextErrors.password = t('auth.errors.newPasswordChoose')
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = t('auth.errors.passwordMin', { count: MIN_PASSWORD_LENGTH })
    }
    if (confirm.length === 0) {
      nextErrors.confirm = t('auth.errors.newPasswordRepeat')
    } else if (confirm !== password) {
      nextErrors.confirm = t('auth.errors.passwordsDoNotMatch')
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setSubmitting(true)
    try {
      await api.resetPassword({ token, password })
      setDone(true)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  if (token.length === 0) {
    return (
      <AuthLayout>
        <AuthCard title={t('auth.resetPassword.missingTokenTitle')}>
          <AuthStatus
            variant="error"
            title={t('auth.resetPassword.incompleteTitle')}
            description={t('auth.resetPassword.incompleteDescription')}
          >
            <Link className="link" to="/forgot-password">
              {t('auth.resetPassword.requestNewLink')}
            </Link>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard
        title={done ? t('auth.resetPassword.doneTitle') : t('auth.resetPassword.title')}
        description={done ? undefined : t('auth.resetPassword.description')}
        footer={
          <Link className="link" to="/login">
            {t('auth.common.backToSignIn')}
          </Link>
        }
      >
        {done ? (
          <AuthStatus
            variant="success"
            title={t('auth.resetPassword.doneStatusTitle')}
            description={t('auth.resetPassword.doneStatusDescription')}
          >
            <Link className="btn btn-primary btn-block" to="/login">
              {t('auth.common.signIn')}
            </Link>
          </AuthStatus>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <PasswordInput
                label={t('auth.fields.newPassword')}
                name="password"
                autoComplete="new-password"
                required
                autoFocus
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                error={fieldErrors.password}
                hint={t('auth.hints.passwordMin', { count: MIN_PASSWORD_LENGTH })}
              />
              <PasswordStrength password={password} />
            </div>
            <PasswordInput
              label={t('auth.fields.confirmNewPassword')}
              name="confirm"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              error={fieldErrors.confirm}
            />
            {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
            <AuthButton loading={submitting}>
              {submitting ? t('auth.resetPassword.submitting') : t('auth.resetPassword.submit')}
            </AuthButton>
          </form>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
