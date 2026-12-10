// CSV import page: upload or paste CSV content and import it into an account.
import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../lib/api'
import type { Account, ImportResult } from '../lib/api'
import { Select } from '../components/ui/Select'

export function ImportPage() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [accountId, setAccountId] = useState('')
  const [content, setContent] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    let active = true
    api
      .listAccounts()
      .then((response) => {
        if (!active) return
        setAccounts(response.accounts)
        setAccountId(response.accounts[0]?.id ?? '')
      })
      .catch((cause) => {
        if (active) setError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [])

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    if (file === undefined) return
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
      const response = await api.importCsv({ accountId, content })
      setResult(response)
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
      </header>

      <div className="card space-y-4 p-6">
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
        </div>

        <div>
          <label className="label" htmlFor="import-file">
            {t('app.import.csvFile')}
          </label>
          <input
            id="import-file"
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={handleFileChange}
            className="block w-full max-w-sm text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-primary-hover"
          />
          {fileName !== null && (
            <p className="mt-1 text-xs text-muted">
              {t('app.import.loadedFile', { name: fileName })}
            </p>
          )}
        </div>

        <div>
          <label className="label" htmlFor="import-content">
            {t('app.import.orPaste')}
          </label>
          <textarea
            id="import-content"
            rows={10}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={t('app.import.contentPlaceholder')}
            className="input font-mono text-xs"
          />
        </div>

        <button
          type="button"
          disabled={importing}
          onClick={() => void handleImport()}
          className="btn btn-primary"
        >
          {importing ? t('app.import.importing') : t('app.import.action')}
        </button>
      </div>

      {error !== null && (
        <p className="alert-danger mt-6" role="alert">
          {error}
        </p>
      )}

      {result !== null && (
        <div className="card mt-6 p-6">
          <h2 className="mb-4 text-lg font-semibold text-foreground">
            {t('app.import.result.title')}
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <ResultMetric label={t('app.import.result.imported')} value={result.imported} />
            <ResultMetric label={t('app.import.result.skipped')} value={result.skipped} />
            <ResultMetric label={t('app.import.result.failed')} value={result.failed} />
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
        </div>
      )}
    </div>
  )
}

function ResultMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-foreground">{value}</p>
    </div>
  )
}
