// Segmented selector for choosing between available authentication methods.
//
// It is generic over the method key so callers keep their own string unions
// while the presentation stays consistent across the sign-in steps.
export interface AuthMethodOption<T extends string> {
  value: T
  label: string
}

interface AuthMethodSelectorProps<T extends string> {
  label: string
  options: readonly AuthMethodOption<T>[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
}

export function AuthMethodSelector<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: AuthMethodSelectorProps<T>) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            disabled={disabled}
            aria-pressed={active}
            className={`segmented-item${active ? ' segmented-item-active' : ''}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
