// One-time display of freshly generated backup codes.
import { useTranslation } from 'react-i18next'
import { CopyButton } from './CopyButton'

interface BackupCodesPanelProps {
  codes: string[]
  onDismiss: () => void
}

export function BackupCodesPanel({ codes, onDismiss }: BackupCodesPanelProps) {
  const { t } = useTranslation()

  return (
    <div className="rounded-lg border border-warning/40 bg-warning/10 p-4">
      <p className="text-sm font-medium text-foreground">{t('security.backupCodes.title')}</p>
      <p className="mt-1 text-xs text-muted">{t('security.backupCodes.description')}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm text-foreground sm:grid-cols-3">
        {codes.map((code) => (
          <li key={code} className="rounded bg-surface px-2 py-1 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <CopyButton value={codes.join('\n')} label={t('security.backupCodes.copy')} />
        <button type="button" className="btn btn-secondary btn-sm" onClick={onDismiss}>
          {t('security.backupCodes.done')}
        </button>
      </div>
    </div>
  )
}
