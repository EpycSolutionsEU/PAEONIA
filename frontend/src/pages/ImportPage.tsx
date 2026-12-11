// CSV import page: explain the accepted format, load a file or paste its
// content, and import the bookings into a chosen account.
//
// The page stays honest about what it does: it documents the accepted columns
// and value formats up front, and afterwards reports exactly how many rows were
// imported, skipped as duplicates or rejected, listing every rejected line.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FileSpreadsheet, Upload, X } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, ImportResult } from '../lib/api'
import { Select } from '../components/ui/Select'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'

// A structural CSV sample. It is the same shape the parser expects, so it is
// language-neutral and kept out of the translation resources.
const CSV_SAMPLE = 'date,amount,description,counterparty,category\n2026-01-15,12.34,Coffee,Cafe,Food'

type LoadState = 'loading' | 'ready' | 'error'

export function ImportPage() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [accountsState, setAccountsState] = useState<LoadState>('loading')
  const [accountId, setAccountId] = useState('')
  const [content, setContent] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [resultAccount, setResultAccount] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const fetchAccounts = useCallback((): Promise<void> => {
    return api
      .listAccounts()
      .then((response) => {
        setAccounts(response.accounts)
        setAccountId((current) => (current !== '' ? current : (response.accounts[0]?.id ?? '')))
        setAccountsState('ready')
      })
      .catch(() => {
        setAccountsState('error')
      })
  }, [])

  // Reloads the accounts and shows the loading state again; used by the retry
  // action after a failed load.
  const loadAccounts = useCallback((): void => {
    setAccountsState('loading')
    void fetchAccounts()
  }, [fetchAccounts])

  useEffect(() => {
    void fetchAccounts()
  }, [fetchAccounts])

  function readFile(file: File): void {
    setError(null)
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      setContent(text)
      setFileName(file.name)
    }
    reader.onerror = () => {
      setError(t('app.import.fileReadError'))
    }
    reader.readAsText(file)
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    if (file !== undefined) readFile(file)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setDragActive(false)
    const file = event.dataTransfer.files?.[0]
    if (file !== undefined) readFile(file)
  }

  function clearFile(): void {
    setContent('')
    setFileName(null)
    if (fileInputRef.current !== null) fileInputRef.current.value = ''
  }

  async function handleImport(): Promise<void> {
    setError(null)
    setResult(null)
    if (accountId === '') {
      setError(t('app.import.selectAccountFirst'))
      return
    }
    if (content.trim().length === 0) {
      setError(t('app.import.provideContent'))
      return
    }
    setImporting(true)
    try {
      const response = await api.importCsv({
        accountId,
        content,
        fileName: fileName ?? undefined,
      })
      setResult(response)
      setResultAccount(accounts.find((account) => account.id === accountId)?.name ?? null)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('app.import.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('app.import.subtitle')}</p>
        </div>
        <Link to="/import/history" className="btn btn-secondary btn-sm shrink-0">
          {t('app.import.historyLink')}
        </Link>
      </header>

      {error !== null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      {accountsState === 'loading' ? (
        <div className="card p-6">
          <PanelSkeleton rows={4} />
        </div>
      ) : accountsState === 'error' ? (
        <div className="card p-6">
          <PanelError
            message={t('app.import.accountsError')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={() => loadAccounts()}
          />
        </div>
      ) : accounts.length === 0 ? (
        <Panel title={t('app.import.title')}>
          <PanelMessage title={t('app.import.noAccounts')} hint={t('app.import.noAccountsHint')} />
          <div className="mt-2 text-center">
            <Link to="/accounts" className="btn btn-primary btn-sm">
              {t('app.import.createAccount')}
            </Link>
          </div>
        </Panel>
      ) : (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              title={t('app.import.form.title')}
              description={t('app.import.form.description')}
            >
              <div className="space-y-5">
                <div>
                  <label className="label" htmlFor="import-account">
                    {t('app.import.account')}
                  </label>
                  <Select
                    id="import-account"
                    className="max-w-sm"
                    value={accountId}
                    onChange={setAccountId}
                    placeholder={t('app.import.selectAccount')}
                    placeholderDisabled
                    options={accounts.map((account) => ({ value: account.id, label: account.name }))}
                  />
                  <p className="field-hint">{t('app.import.accountHint')}</p>
                </div>

                <div>
                  <span className="label">{t('app.import.csvFile')}</span>
                  <div
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragActive(true)
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
                      dragActive ? 'border-primary bg-primary/5' : 'border-border-strong bg-surface-elevated'
                    }`}
                  >
                    <FileSpreadsheet className="h-6 w-6 text-muted" aria-hidden="true" />
                    <p className="text-sm text-muted">
                      {dragActive ? t('app.import.dropzoneActive') : t('app.import.dropzone')}
                    </p>
                    <label htmlFor="import-file" className="btn btn-secondary btn-sm cursor-pointer">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('app.import.chooseFile')}
                    </label>
                    <input
                      ref={fileInputRef}
                      id="import-file"
                      type="file"
                      accept=".csv,text/csv,text/plain"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                    {fileName !== null && (
                      <span className="flex max-w-full items-center gap-2 text-xs text-muted">
                        <span className="max-w-xs truncate">
                          {t('app.import.loadedFile', { name: fileName })}
                        </span>
                        <button
                          type="button"
                          onClick={clearFile}
                          aria-label={t('app.import.removeFile')}
                          className="text-subtle transition-colors hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="import-content">
                    {t('app.import.orPaste')}
                  </label>
                  <textarea
                    id="import-content"
                    rows={8}
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder={t('app.import.contentPlaceholder')}
                    className="input font-mono text-xs"
                  />
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted">{t('app.import.footerNote')}</p>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleImport()}
                    className="btn btn-primary shrink-0"
                  >
                    {importing ? t('app.import.importing') : t('app.import.action')}
                  </button>
                </div>
              </div>
            </Panel>

            <FormatGuide className="xl:col-span-1" />
          </div>

          {result !== null && (
            <Panel
              title={t('app.import.result.title')}
              description={
                resultAccount !== null
                  ? t('app.import.result.account', { name: resultAccount })
                  : undefined
              }
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <ResultMetric
                  label={t('app.import.result.imported')}
                  value={result.imported}
                  tone="success"
                />
                <ResultMetric label={t('app.import.result.skipped')} value={result.skipped} />
                <ResultMetric
                  label={t('app.import.result.failed')}
                  value={result.failed}
                  tone={result.failed > 0 ? 'danger' : undefined}
                />
              </div>

              {result.errors.length > 0 && (
                <div className="mt-6">
                  <h3 className="mb-2 text-sm font-semibold text-foreground">
                    {t('app.import.result.errors')}
                  </h3>
                  <ul className="space-y-1 text-sm text-danger">
                    {result.errors.map((entry) => (
                      <li key={`${entry.line}-${entry.message}`}>
                        {t('app.import.result.line', { line: entry.line, message: entry.message })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.imported > 0 && (
                <div className="mt-6">
                  <Link to="/transactions" className="btn btn-secondary btn-sm">
                    {t('app.import.result.viewTransactions')}
                  </Link>
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </div>
  )
}

// The reference for the accepted file format. It mirrors the parser exactly, so
// it never promises a column or a date style the importer does not understand.
function FormatGuide({ className }: { className?: string }) {
  const { t } = useTranslation()

  return (
    <Panel
      className={className}
      title={t('app.import.format.title')}
      description={t('app.import.format.description')}
    >
      <dl className="space-y-4">
        <FormatItem term={t('app.import.format.columns')}>
          <p>{t('app.import.format.requiredColumns')}</p>
          <p>{t('app.import.format.optionalColumns')}</p>
        </FormatItem>
        <FormatItem term={t('app.import.format.date')}>{t('app.import.format.dateFormats')}</FormatItem>
        <FormatItem term={t('app.import.format.amount')}>
          {t('app.import.format.amountFormats')}
        </FormatItem>
        <FormatItem term={t('app.import.format.headers')}>
          {t('app.import.format.headersNote')}
        </FormatItem>
      </dl>
      <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-elevated p-3 text-xs font-mono text-muted">
        {CSV_SAMPLE}
      </pre>
    </Panel>
  )
}

function FormatItem({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-subtle">{term}</dt>
      <dd className="mt-1 space-y-0.5 text-sm text-muted">{children}</dd>
    </div>
  )
}

function ResultMetric({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone?: 'success' | 'danger'
}) {
  const valueClass = tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : 'text-foreground'
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className={`tabular mt-2 text-xl font-semibold ${valueClass}`}>{value}</p>
    </div>
  )
}
