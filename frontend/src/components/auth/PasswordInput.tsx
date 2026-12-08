// Password field with a visibility toggle, built on AuthInput.
import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'
import { AuthInput } from './AuthInput'

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  label: string
  hint?: string
  error?: string
}

export function PasswordInput({ label, hint, error, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const toggleLabel = visible ? 'Hide password' : 'Show password'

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
          className="rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      }
    />
  )
}
