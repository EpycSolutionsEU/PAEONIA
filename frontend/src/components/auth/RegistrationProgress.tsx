// Compact progress indicator for the multi-step registration.
//
// It shows one node per step with a connector between them. Completed steps can
// be revisited; the label of the current step is announced above the body so the
// user always knows where they are.
import { useTranslation } from 'react-i18next'

interface RegistrationProgressProps {
  steps: readonly string[]
  // 1-based index of the active step.
  current: number
  onSelect?: (step: number) => void
  // The lowest step that may be revisited. Steps below it stay non-clickable,
  // which keeps the account-creating first step from being re-opened.
  minSelectable?: number
}

export function RegistrationProgress({
  steps,
  current,
  onSelect,
  minSelectable = 1,
}: RegistrationProgressProps) {
  const { t } = useTranslation()

  return (
    <nav aria-label={t('auth.registrationProgress.ariaLabel')}>
      <ol className="flex items-center">
        {steps.map((label, index) => {
          const step = index + 1
          const done = step < current
          const active = step === current
          const revisitable = done && onSelect !== undefined && step >= minSelectable
          return (
            <li
              key={label}
              className={`flex items-center ${index === steps.length - 1 ? 'flex-none' : 'flex-1'}`}
            >
              <StepNode
                step={step}
                label={label}
                done={done}
                active={active}
                revisitable={revisitable}
                onSelect={onSelect}
              />
              {index < steps.length - 1 && (
                <span
                  className={`mx-1.5 h-0.5 flex-1 rounded-full ${done ? 'bg-primary' : 'bg-border'}`}
                  aria-hidden="true"
                />
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {t('auth.registrationProgress.stepOf', { current, total: steps.length })} —{' '}
        <span className="text-foreground">{steps[current - 1]}</span>
      </p>
    </nav>
  )
}

interface StepNodeProps {
  step: number
  label: string
  done: boolean
  active: boolean
  revisitable: boolean
  onSelect?: (step: number) => void
}

function StepNode({ step, label, done, active, revisitable, onSelect }: StepNodeProps) {
  const { t } = useTranslation()
  const stateClass = done
    ? 'bg-primary text-white'
    : active
      ? 'bg-primary text-white ring-4 ring-primary/25'
      : 'border border-border-strong bg-surface text-muted'

  const content = done ? <CheckGlyph /> : <span>{step}</span>

  if (revisitable && onSelect !== undefined) {
    return (
      <button
        type="button"
        onClick={() => onSelect(step)}
        aria-label={t('auth.registrationProgress.goBackToStep', { step, label })}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors ${stateClass}`}
      >
        {content}
      </button>
    )
  }

  return (
    <span
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${stateClass}`}
      aria-current={active ? 'step' : undefined}
      aria-label={t('auth.registrationProgress.stepLabel', { step, label })}
    >
      {content}
    </span>
  )
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.2 5 8.7l4.5-5.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
