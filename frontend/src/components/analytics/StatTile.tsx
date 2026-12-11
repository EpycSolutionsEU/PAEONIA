// A single headline figure with a tone, used across the analytics pages.
//
// The tone only colours the number, and only where the figure has a direction
// (income, expense or plain). While the aggregation loads, the number is
// replaced by a neutral placeholder rather than a guessed value.
type StatTone = 'income' | 'expense' | 'neutral'

const TONE_CLASS: Record<StatTone, string> = {
  income: 'text-success',
  expense: 'text-danger',
  neutral: 'text-foreground',
}

interface StatTileProps {
  label: string
  value: string
  hint?: string
  tone?: StatTone
  loading?: boolean
}

export function StatTile({ label, value, hint, tone = 'neutral', loading = false }: StatTileProps) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      {loading ? (
        <span
          aria-hidden="true"
          className="mt-2 block h-6 w-24 animate-pulse rounded bg-surface-elevated"
        />
      ) : (
        <p className={`tabular mt-2 text-xl font-semibold ${TONE_CLASS[tone]}`}>{value}</p>
      )}
      {hint !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}
