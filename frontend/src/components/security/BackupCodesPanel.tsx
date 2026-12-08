// One-time display of freshly generated backup codes.
import { CopyButton } from './CopyButton'

interface BackupCodesPanelProps {
  codes: string[]
  onDismiss: () => void
}

export function BackupCodesPanel({ codes, onDismiss }: BackupCodesPanelProps) {
  return (
    <div className="rounded-lg border border-warning/40 bg-warning/10 p-4">
      <p className="text-sm font-medium text-foreground">Save your backup codes</p>
      <p className="mt-1 text-xs text-muted">
        Each code can be used once. Store them somewhere safe — they will not be shown again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-foreground sm:grid-cols-3">
        {codes.map((code) => (
          <li key={code} className="rounded bg-surface px-2 py-1 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <CopyButton value={codes.join('\n')} label="Copy codes" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={onDismiss}>
          Done
        </button>
      </div>
    </div>
  )
}
