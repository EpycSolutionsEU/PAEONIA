// Settings · Appearance: the theme and the language of the interface.
//
// These are the settings that genuinely exist on the client. The theme and the
// language are applied immediately and remembered on the device. Everything
// that is not an appearance decision lives in its own tab of this page; the
// areas that are not settings at all are only linked to, so nothing is offered
// here twice.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ChevronRight, Cloud, Database } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { SUPPORTED_LANGUAGES } from '../i18n'
import { setTheme, useTheme } from '../lib/theme'
import type { Theme } from '../lib/theme'
import { Panel } from '../components/dashboard/Panel'

const THEMES: readonly Theme[] = ['light', 'dark']

// The areas that own data or infrastructure the settings page only points to.
interface SettingLink {
  to: string
  labelKey: string
  hintKey: string
  icon: LucideIcon
}

const LINKS: readonly SettingLink[] = [
  {
    to: '/cloud',
    labelKey: 'app.settings.links.cloud',
    hintKey: 'app.settings.links.cloudHint',
    icon: Cloud,
  },
  {
    to: '/data',
    labelKey: 'app.settings.links.data',
    hintKey: 'app.settings.links.dataHint',
    icon: Database,
  },
]

export function SettingsPage() {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const language = i18n.language

  return (
    <div className="space-y-6">
      <Panel
        title={t('app.settings.appearance.title')}
        description={t('app.settings.appearance.description')}
      >
        <div className="space-y-5">
          <SettingRow
            label={t('app.settings.appearance.themeLabel')}
            hint={t('app.settings.appearance.themeHint')}
          >
            <SegmentedControl
              ariaLabel={t('app.settings.appearance.themeLabel')}
              options={THEMES.map((value) => ({
                value,
                label: t(`app.settings.appearance.theme.${value}`),
                active: theme === value,
              }))}
              onChange={(value) => setTheme(value as Theme)}
            />
          </SettingRow>

          <SettingRow
            label={t('app.settings.appearance.languageLabel')}
            hint={t('app.settings.appearance.languageHint')}
          >
            <SegmentedControl
              ariaLabel={t('app.settings.appearance.languageLabel')}
              options={SUPPORTED_LANGUAGES.map((entry) => ({
                value: entry.code,
                label: entry.label,
                active: language === entry.code,
              }))}
              onChange={(code) => void i18n.changeLanguage(code)}
            />
          </SettingRow>
        </div>
      </Panel>

      <Panel
        title={t('app.settings.links.title')}
        description={t('app.settings.links.description')}
      >
        <ul className="divide-y divide-border">
          {LINKS.map(({ to, labelKey, hintKey, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="group flex items-center gap-3 py-3">
                <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground group-hover:text-primary">
                    {t(labelKey)}
                  </span>
                  <span className="block text-xs text-muted">{t(hintKey)}</span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

// One settings row: the label and its hint on one side, the control on the
// other, stacking on narrow screens.
function SettingRow({
  label,
  hint,
  children,
}: {
  label: string
  hint: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

interface SegmentedOption {
  value: string
  label: string
  active: boolean
}

// A two-or-more way switch that mirrors the segmented control used elsewhere.
function SegmentedControl({
  ariaLabel,
  options,
  onChange,
}: {
  ariaLabel: string
  options: readonly SegmentedOption[]
  onChange: (value: string) => void
}) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.active}
          onClick={() => onChange(option.value)}
          className={`segmented-item${option.active ? ' segmented-item-active' : ''}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
