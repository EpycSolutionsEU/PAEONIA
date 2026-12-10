// Password field with a visibility toggle, built on AuthInput.
import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { AuthInput } from './AuthInput'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  label: string
  hint?: string
  error?: string
}

export function PasswordInput({ label, hint, error, ...props }: PasswordInputProps) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const toggleLabel = visible ? t('auth.passwordToggle.hide') : t('auth.passwordToggle.show')

  return (
    <AuthInput
      {...props}
      label={label}
      hint={hint}
      error={error}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          className="mr-1 rounded-md p-1.5 text-subtle transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOffGlyph /> : <EyeGlyph />}
        </button>
      }
    />
  )
}

function EyeGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <path
        d="M2.5 10S5.5 4.5 10 4.5 17.5 10 17.5 10 14.5 15.5 10 15.5 2.5 10 2.5 10Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function EyeOffGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <path
        d="M3.5 3.5 16.5 16.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M7.6 5.1A7 7 0 0 1 10 4.7c4.5 0 7.5 5.3 7.5 5.3a12 12 0 0 1-2.6 3.2M5.2 6.4A12.4 12.4 0 0 0 2.5 10s3 5.3 7.5 5.3c1 0 1.9-.3 2.7-.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
