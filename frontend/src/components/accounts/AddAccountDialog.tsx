// Modal flow for adding an account.
//
// There are exactly two ways in: connect a real bank through the open-banking
// provider, or enter the details by hand. The two paths are kept as separate
// steps so the choice is obvious, and the connect step lists the institutions
// the active provider offers. The dialog only collects input; every request
// goes through the shared API client so no credential ever touches the client.
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Check,
  Landmark,
  LoaderCircle,
  Pencil,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { ACCOUNT_TYPES, api, getErrorMessage } from '../../lib/api'
import type { AccountType, BankInstitution } from '../../lib/api'
import { Select } from '../ui/Select'

type Step = 'choose' | 'connect' | 'manual'

interface AddAccountDialogProps {
  onClose: () => void
  // Called after a manual account was created so the list can reload.
  onCreated: () => void
}

interface ManualFormState {
  name: string
  type: AccountType
  currency: string
  openingBalance: string
  institutionName: string
  iban: string
  description: string
}

const INITIAL_MANUAL_FORM: ManualFormState = {
  name: '',
  type: 'checking',
  currency: 'EUR',
  openingBalance: '0.00',
  institutionName: '',
  iban: '',
  description: '',
}

export function AddAccountDialog({ onClose, onCreated }: AddAccountDialogProps) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const requestedInstitutions = useRef(false)
  const focusedOnMount = useRef(false)

  const [step, setStep] = useState<Step>('choose')

  // Institutions are fetched lazily the first time the connect step is shown.
  // `null` means "not loaded yet", which is also the loading state.
  const [institutions, setInstitutions] = useState<BankInstitution[] | null>(null)
  const [institutionsError, setInstitutionsError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)

  const [manual, setManual] = useState<ManualFormState>(INITIAL_MANUAL_FORM)
  const [creating, setCreating] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)

  // Move focus into the dialog once so keyboard and screen-reader users start
  // here, and let Escape close it.
  useEffect(() => {
    if (!focusedOnMount.current) {
      focusedOnMount.current = true
      dialogRef.current?.focus()
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  useEffect(() => {
    if (step !== 'connect' || requestedInstitutions.current) return
    requestedInstitutions.current = true
    void api
      .listBankInstitutions()
      .then((result) => {
        setInstitutions(result.institutions)
      })
      .catch((cause: unknown) => {
        setInstitutionsError(getErrorMessage(cause))
      })
  }, [step])

  function startConnect(): void {
    if (selectedId === '') return
    setConnectError(null)
    setConnecting(true)
    void api
      .createBankConnection(selectedId)
      .then((result) => {
        // Leave the app for the provider's authorization page. On success we
        // navigate away, so the button intentionally stays in its busy state.
        window.location.assign(result.authorizationUrl)
      })
      .catch((cause: unknown) => {
        setConnecting(false)
        setConnectError(getErrorMessage(cause))
      })
  }

  function submitManual(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setManualError(null)
    setCreating(true)
    const currency = manual.currency.trim().toUpperCase()
    void api
      .createAccount({
        name: manual.name.trim(),
        type: manual.type,
        currency: currency.length > 0 ? currency : 'EUR',
        openingBalance: manual.openingBalance.trim().length > 0 ? manual.openingBalance.trim() : '0.00',
        institutionName: manual.institutionName.trim() || null,
        iban: manual.iban.trim() || null,
        description: manual.description.trim() || null,
      })
      .then(() => {
        onCreated()
        onClose()
      })
      .catch((cause: unknown) => {
        setManualError(getErrorMessage(cause))
      })
      .finally(() => {
        setCreating(false)
      })
  }

  const normalisedQuery = query.trim().toLowerCase()
  const visibleInstitutions =
    institutions === null
      ? []
      : normalisedQuery.length === 0
        ? institutions
        : institutions.filter((institution) => institution.name.toLowerCase().includes(normalisedQuery))

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-overlay p-4 sm:items-center"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-account-title"
        tabIndex={-1}
        className="card flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden shadow-pop outline-none"
      >
        <div className="panel-head">
          <div className="flex min-w-0 items-center gap-2">
            {step !== 'choose' && (
              <button
                type="button"
                className="icon-button h-8 w-8"
                aria-label={t('profile.accounts.add.back')}
                onClick={() => {
                  setStep('choose')
                  setConnectError(null)
                }}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <h2 id="add-account-title" className="panel-title">
              {step === 'choose'
                ? t('profile.accounts.add.chooseTitle')
                : step === 'connect'
                  ? t('profile.accounts.add.connectTitle')
                  : t('profile.accounts.add.manualTitle')}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button h-8 w-8"
            aria-label={t('profile.accounts.add.close')}
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="panel-body min-h-0 overflow-y-auto">
          {step === 'choose' && (
            <div className="space-y-3">
              <ChoiceCard
                icon={<Landmark className="h-5 w-5" aria-hidden="true" />}
                title={t('profile.accounts.add.connectTitle')}
                description={t('profile.accounts.add.connectDescription')}
                onClick={() => setStep('connect')}
              />
              <ChoiceCard
                icon={<Pencil className="h-5 w-5" aria-hidden="true" />}
                title={t('profile.accounts.add.manualTitle')}
                description={t('profile.accounts.add.manualDescription')}
                onClick={() => setStep('manual')}
              />
            </div>
          )}

          {step === 'connect' && (
            <div className="space-y-4">
              <p className="alert-info flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('profile.accounts.add.readOnlyNote')}</span>
              </p>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  className="input pl-9"
                  placeholder={t('profile.accounts.add.institutionPlaceholder')}
                  aria-label={t('profile.accounts.add.searchInstitution')}
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>

              {institutionsError !== null ? (
                <p className="alert-danger" role="alert">
                  {institutionsError}
                </p>
              ) : institutions === null ? (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {t('profile.accounts.add.loadingInstitutions')}
                </p>
              ) : institutions.length === 0 ? (
                <p className="py-8 text-center text-sm text-subtle">
                  {t('profile.accounts.add.noInstitutions')}
                </p>
              ) : visibleInstitutions.length === 0 ? (
                <p className="py-8 text-center text-sm text-subtle">
                  {t('profile.accounts.add.noMatches')}
                </p>
              ) : (
                <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                  {visibleInstitutions.map((institution) => {
                    const selected = institution.id === selectedId
                    return (
                      <li key={institution.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(institution.id)}
                          aria-pressed={selected}
                          className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                            selected
                              ? 'border-primary bg-primary/10'
                              : 'border-border hover:border-border-strong hover:bg-surface-muted/60'
                          }`}
                        >
                          <InstitutionLogo institution={institution} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {institution.name}
                            </span>
                            {institution.country !== null && (
                              <span className="block text-xs text-subtle">{institution.country}</span>
                            )}
                          </span>
                          {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}

              {connectError !== null && (
                <p className="alert-danger" role="alert">
                  {connectError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setStep('choose')}>
                  {t('profile.accounts.add.back')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={selectedId === '' || connecting}
                  onClick={startConnect}
                >
                  {connecting ? (
                    <>
                      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      {t('profile.accounts.add.connecting')}
                    </>
                  ) : (
                    t('profile.accounts.add.connect')
                  )}
                </button>
              </div>
            </div>
          )}

          {step === 'manual' && (
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={submitManual}>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="manual-name">
                  {t('profile.accounts.name')}
                </label>
                <input
                  id="manual-name"
                  type="text"
                  required
                  className="input"
                  value={manual.name}
                  onChange={(event) => setManual({ ...manual, name: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="manual-type">
                  {t('profile.accounts.type')}
                </label>
                <Select
                  id="manual-type"
                  value={manual.type}
                  onChange={(type) => setManual({ ...manual, type: type as AccountType })}
                  options={ACCOUNT_TYPES.map((type) => ({
                    value: type,
                    label: t(`profile.accountTypes.${type}`),
                  }))}
                />
              </div>
              <div>
                <label className="label" htmlFor="manual-currency">
                  {t('profile.accounts.currency')}
                </label>
                <input
                  id="manual-currency"
                  type="text"
                  maxLength={3}
                  className="input uppercase"
                  value={manual.currency}
                  onChange={(event) => setManual({ ...manual, currency: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="manual-opening">
                  {t('profile.accounts.openingBalance')}
                </label>
                <input
                  id="manual-opening"
                  type="text"
                  inputMode="decimal"
                  className="input"
                  value={manual.openingBalance}
                  onChange={(event) => setManual({ ...manual, openingBalance: event.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="manual-institution">
                  {t('profile.accounts.institutionOptional')}
                </label>
                <input
                  id="manual-institution"
                  type="text"
                  className="input"
                  value={manual.institutionName}
                  onChange={(event) => setManual({ ...manual, institutionName: event.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="manual-iban">
                  {t('profile.accounts.ibanOptional')}
                </label>
                <input
                  id="manual-iban"
                  type="text"
                  className="input"
                  autoComplete="off"
                  spellCheck={false}
                  value={manual.iban}
                  onChange={(event) => setManual({ ...manual, iban: event.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="manual-description">
                  {t('profile.accounts.description')}
                </label>
                <input
                  id="manual-description"
                  type="text"
                  className="input"
                  value={manual.description}
                  onChange={(event) => setManual({ ...manual, description: event.target.value })}
                />
              </div>

              {manualError !== null && (
                <p className="alert-danger sm:col-span-2" role="alert">
                  {manualError}
                </p>
              )}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" className="btn btn-secondary" onClick={() => setStep('choose')}>
                  {t('profile.accounts.add.back')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? t('profile.accounts.creating') : t('profile.accounts.createAccount')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

function ChoiceCard({
  icon,
  title,
  description,
  onClick,
}: {
  icon: ReactNode
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-xl border border-border bg-surface-muted/50 p-4 text-left transition-colors hover:border-primary/50 hover:bg-surface-elevated"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs text-muted">{description}</span>
      </span>
    </button>
  )
}

// The provider logo when it has one, otherwise a neutral monogram, so the list
// never shows a broken image.
function InstitutionLogo({ institution }: { institution: BankInstitution }) {
  if (institution.logoUrl !== null && institution.logoUrl.length > 0) {
    return (
      <img
        src={institution.logoUrl}
        alt=""
        className="h-8 w-8 shrink-0 rounded-md bg-surface-elevated object-contain"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary"
    >
      <Landmark className="h-4 w-4" />
    </span>
  )
}
