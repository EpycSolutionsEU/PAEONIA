// Labelled rule that separates two groups of authentication methods.
//
// Centralising it keeps the "or" separator identical everywhere it is used
// (social sign-in, passkeys, additional factors).

interface AuthDividerProps {
  label?: string
}

export function AuthDivider({ label = 'or' }: AuthDividerProps) {
  return (
    <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-subtle">
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      <span>{label}</span>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  )
}
