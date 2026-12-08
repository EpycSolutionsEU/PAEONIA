// First-time experience: shown while the user has no accounts yet, so the
// dashboard reads as a finished starting point instead of an empty page.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export function DashboardEmptyState() {
  const { t } = useTranslation()

  const steps = [
    { title: t('app.dashboard.empty.step1Title'), text: t('app.dashboard.empty.step1Text') },
    { title: t('app.dashboard.empty.step2Title'), text: t('app.dashboard.empty.step2Text') },
    { title: t('app.dashboard.empty.step3Title'), text: t('app.dashboard.empty.step3Text') },
  ]

  return (
    <section className="card relative overflow-hidden p-6 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 h-64 w-96 rounded-full bg-primary/20 blur-3xl"
      />
      <div className="relative">
        <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {t('app.dashboard.empty.welcome')}
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">{t('app.dashboard.empty.intro')}</p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/accounts" className="btn btn-primary">
            {t('app.dashboard.empty.primaryAction')}
          </Link>
          <Link to="/import" className="btn btn-secondary">
            {t('app.dashboard.empty.secondaryAction')}
          </Link>
        </div>

        <p className="mt-9 text-xs font-medium uppercase tracking-wide text-subtle">
          {t('app.dashboard.empty.stepsTitle')}
        </p>
        <ol className="mt-3 grid gap-4 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-border bg-surface-muted/60 p-4">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary"
              >
                {index + 1}
              </span>
              <p className="mt-3 text-sm font-semibold text-foreground">{step.title}</p>
              <p className="mt-1 text-xs text-muted">{step.text}</p>
            </li>
          ))}
        </ol>

        <p className="mt-6 text-xs text-subtle">{t('app.dashboard.empty.privacyNote')}</p>
      </div>
    </section>
  )
}
