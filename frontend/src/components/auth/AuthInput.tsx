// Labelled text input shared by the authentication forms.
//
// It wires the label, the optional hint/error text and the input together for
// screen readers via `aria-describedby` and an explicit `aria-invalid` state.
import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'

interface AuthInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  hint?: string
  error?: string
  trailing?: ReactNode
}

export function AuthInput({ label, hint, error, trailing, className, ...props }: AuthInputProps) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const describedBy =
    [error !== undefined ? errorId : null, hint !== undefined ? hintId : null]
      .filter((value): value is string => value !== null)
      .join(' ') || undefined

  const inputClass = [
    'input',
    error !== undefined ? 'input-error' : '',
    trailing !== undefined ? 'pr-14' : '',
    className ?? '',
  ]
    .filter((value) => value.length > 0)
    .join(' ')

  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          {...props}
          id={id}
          className={inputClass}
          aria-invalid={error !== undefined ? true : undefined}
          aria-describedby={describedBy}
        />
        {trailing !== undefined && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailing}</div>
        )}
      </div>
      {error !== undefined ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : hint !== undefined ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
