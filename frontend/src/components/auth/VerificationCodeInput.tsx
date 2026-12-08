// Segmented one-time-code input shared by the second-factor, email
// verification and device-confirmation screens.
//
// Each box holds a single digit; typing advances to the next box, backspace
// steps back and a pasted code fills every box at once. The whole group is
// exposed to assistive technology through one accessible label.
import { useEffect, useId, useRef } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

interface VerificationCodeInputProps {
  label: string
  value: string
  onChange: (value: string) => void
  length?: number
  error?: string
  hint?: string
  disabled?: boolean
  autoFocus?: boolean
  onComplete?: (value: string) => void
}

export function VerificationCodeInput({
  label,
  value,
  onChange,
  length = 6,
  error,
  hint,
  disabled = false,
  autoFocus = false,
  onComplete,
}: VerificationCodeInputProps) {
  const { t } = useTranslation()
  const groupId = useId()
  const errorId = `${groupId}-error`
  const hintId = `${groupId}-hint`
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])

  const digits = Array.from({ length }, (_, index) => value[index] ?? '')

  const describedBy =
    [error !== undefined ? errorId : null, hint !== undefined ? hintId : null]
      .filter((id): id is string => id !== null)
      .join(' ') || undefined

  useEffect(() => {
    if (autoFocus) {
      inputsRef.current[0]?.focus()
    }
  }, [autoFocus])

  function focusAt(index: number): void {
    const target = inputsRef.current[Math.max(0, Math.min(index, length - 1))]
    target?.focus()
    target?.select()
  }

  function commit(next: string): void {
    const trimmed = next.slice(0, length)
    onChange(trimmed)
    if (trimmed.length === length) {
      onComplete?.(trimmed)
    }
  }

  function handleChange(index: number, raw: string): void {
    const incoming = raw.replace(/\D/g, '')
    const next = digits.slice()
    if (incoming.length === 0) {
      next[index] = ''
      commit(next.join(''))
      return
    }
    let cursor = index
    for (const char of incoming) {
      if (cursor >= length) break
      next[cursor] = char
      cursor += 1
    }
    commit(next.join(''))
    focusAt(cursor)
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Backspace' && digits[index] === '') {
      event.preventDefault()
      focusAt(index - 1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusAt(index - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      focusAt(index + 1)
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>): void {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '')
    if (pasted.length === 0) return
    event.preventDefault()
    commit(pasted)
    focusAt(pasted.length)
  }

  return (
    <div>
      <span className="label" id={groupId}>
        {label}
      </span>
      <div
        className="mt-1.5 flex gap-1.5 sm:gap-2"
        role="group"
        aria-labelledby={groupId}
        aria-describedby={describedBy}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputsRef.current[index] = element
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={digit}
            disabled={disabled}
            aria-label={t('auth.verificationCode.digitLabel', {
              label,
              index: index + 1,
              total: length,
            })}
            aria-invalid={error !== undefined ? true : undefined}
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={handlePaste}
            onFocus={(event) => event.target.select()}
            className={[
              'input h-12 w-full min-w-0 px-0 text-center text-lg font-semibold sm:h-14 sm:text-xl',
              error !== undefined ? 'input-error' : '',
            ]
              .filter((value) => value.length > 0)
              .join(' ')}
          />
        ))}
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
