// Controlled cloud-preference fields shared by the registration cloud step and
// the account settings page.
//
// PAEONIA has no synchronisation service yet. The `available` flag makes that
// explicit: while it is false the controls only record the user's interest and
// never suggest that data is being synchronised.
import { useTranslation } from 'react-i18next'
import type { CloudPreferences } from '../../lib/api'

interface CloudPreferenceFieldsProps {
  values: CloudPreferences
  onChange: (patch: Partial<CloudPreferences>) => void
  available: boolean
}

export function CloudPreferenceFields({ values, onChange, available }: CloudPreferenceFieldsProps) {
  const { t } = useTranslation()

  return (
    <div className="space-y-4">
      {available ? (
        <p className="alert-info">{t('profile.cloud.availableNote')}</p>
      ) : (
        <p className="alert-info">{t('profile.cloud.unavailableNote')}</p>
      )}

      <ToggleRow
        label={t('profile.cloud.enableSyncLabel')}
        description={
          available
            ? t('profile.cloud.enableSyncDescriptionAvailable')
            : t('profile.cloud.enableSyncDescriptionUnavailable')
        }
        checked={values.syncOptIn}
        onChange={(checked) =>
          onChange({ syncOptIn: checked, multiDeviceSync: checked ? values.multiDeviceSync : false })
        }
      />

      <div className="pl-1">
        <ToggleRow
          label={t('profile.cloud.multiDeviceLabel')}
          description={
            values.syncOptIn
              ? t('profile.cloud.multiDeviceDescriptionOn')
              : t('profile.cloud.multiDeviceDescriptionOff')
          }
          checked={values.multiDeviceSync}
          disabled={!values.syncOptIn}
          onChange={(checked) => onChange({ multiDeviceSync: checked })}
        />
      </div>
    </div>
  )
}

interface ToggleRowProps {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

function ToggleRow({ label, description, checked, disabled = false, onChange }: ToggleRowProps) {
  return (
    <label
      className={`flex items-start gap-3 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="space-y-0.5">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted">{description}</span>
      </span>
    </label>
  )
}
