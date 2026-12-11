// Import page: load a bank statement (CSV, PDF or Excel), see exactly which
// bookings were recognised, and store them in a chosen account.
//
// Nothing is guessed. The format is detected from the file itself, the
// recognised bookings are shown before they are stored, and every line that
// could not be read is listed instead of being silently dropped. The preview
// and the commit send the very same bytes, so the stored rows are the ones that
// were displayed.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FileSpreadsheet, Upload, X } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, ImportPreview, ImportResult } from '../lib/api'
import { Select } from '../components/ui/Select'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'

// What the file picker offers. The importer itself decides the format from the
// file's signature, so this only helps the picker filter the file list.
const ACCEPTED_FILES =
  '.csv,.pdf,.xlsx,text/csv,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// A structural CSV sample. It is the same shape the parser expects, so it is
// language-neutral and kept out of the translation resources.
const CSV_SAMPLE = 'date,amount,description,counterparty,category\n2026-01-15,12.34,Coffee,Cafe,Food'

type LoadState = 'loading' | 'ready' | 'error'

// Encodes the read bytes as standard base64. The upload travels base64-encoded
// inside the JSON body, so this is exactly what the backend decodes again.
function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

export function ImportPage() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [accountsState, setAccountsState] = useState<LoadState>('loading')
  const [accountId, setAccountId] = useState('')
  const [pastedText, setPastedText] = useState('')
  // The staged upload, already base64-encoded. Empty means nothing is staged.
  const [content, setContent] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [resultAccount, setResultAccount] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pasteTimer = useRef<number | null>(null)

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

  // Drops the pending paste timer when the page goes away.
  useEffect(() => {
    return () => {
      if (pasteTimer.current !== null) window.clearTimeout(pasteTimer.current)
    }
  }, [])

  // Reads an upload, stages it for the commit and reports what was recognised.
  const stageUpload = useCallback(
    async (bytes: Uint8Array, name: string | null): Promise<void> => {
      setError(null)
      setResult(null)
      if (bytes.length === 0) {
        setContent('')
        setFileName(null)
        setPreview(null)
        setError(t('app.import.emptyFile'))
        return
      }
      const encoded = bytesToBase64(bytes)
      setContent(encoded)
      setFileName(name)
      setPreviewing(true)
      try {
        setPreview(await api.importPreview(encoded))
      } catch (cause) {
        setPreview(null)
        setError(getErrorMessage(cause))
      } finally {
        setPreviewing(false)
      }
    },
    [t],
  )

  function closeStaged(): void {
    if (pasteTimer.current !== null) {
      window.clearTimeout(pasteTimer.current)
      pasteTimer.current = null
    }
    setPastedText('')
    setContent('')
    setFileName(null)
    setPreview(null)
  }

  function handleFile(file: File): void {
    closeStaged()
    void file
      .arrayBuffer()
      .then((buffer) => stageUpload(new Uint8Array(buffer), file.name))
      .catch(() => setError(t('app.import.fileReadError')))
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0]
    if (file !== undefined) handleFile(file)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setDragActive(false)
    const file = event.dataTransfer.files?.[0]
    if (file !== undefined) handleFile(file)
  }

  // Debounces the pasted CSV so the preview is not requested on every keystroke.
  function handlePastedText(value: string): void {
    setPastedText(value)
    if (pasteTimer.current !== null) window.clearTimeout(pasteTimer.current)
    pasteTimer.current = window.setTimeout(() => {
      pasteTimer.current = null
      if (value.trim() === '') {
        setResult(null)
        setError(null)
        setContent('')
        setFileName(null)
        setPreview(null)
        return
      }
      void stageUpload(new TextEncoder().encode(value), null)
    }, 400)
  }

  function clearAll(): void {
    closeStaged()
    setResult(null)
    setError(null)
    if (fileInputRef.current !== null) fileInputRef.current.value = ''
  }

  async function handleImport(): Promise<void> {
    setError(null)
    setResult(null)
    if (accountId === '') {
      setError(t('app.import.selectAccountFirst'))
      return
    }
    if (content === '') {
      setError(t('app.import.provideContent'))
      return
    }
    setImporting(true)
    try {
      const response = await api.importCommit({
        accountId,
        content,
        fileName: fileName ?? undefined,
      })
      setResult(response)
      setResultAccount(accounts.find((account) => account.id === accountId)?.name ?? null)
      closeStaged()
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
                  <span className="label">{t('app.import.statementFile')}</span>
                  <div
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragActive(true)
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
                      dragActive
                        ? 'border-primary bg-primary/5'
                        : 'border-border-strong bg-surface-elevated'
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
                      accept={ACCEPTED_FILES}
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
                          onClick={clearAll}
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
                    rows={6}
                    value={pastedText}
                    onChange={(event) => handlePastedText(event.target.value)}
                    placeholder={t('app.import.contentPlaceholder')}
                    className="input font-mono text-xs"
                  />
                  <p className="field-hint">{t('app.import.pasteHint')}</p>
                </div>

                <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted" aria-live="polite">
                    {previewing ? t('app.import.reading') : t('app.import.footerNote')}
                  </p>
                  <button
                    type="button"
                    disabled={importing || previewing || content === ''}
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

          {preview !== null && <PreviewPanel preview={preview} />}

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

              {result.imported > 0 && (
                <div className="mt-6">
                  <Link to="/transactions" className="btn btn-secondary btn-sm">
                    {t('app.import.result.viewTransactions')}
                  </Link>
                </div>
              )}

              <ErrorList errors={result.errors} />
            </Panel>
          )}
        </>
      )}
    </div>
  )
}

// What the importer recognised, shown before anything is stored. The rows are
// listed exactly as they would be written, so the confirmation is not a guess.
function PreviewPanel({ preview }: { preview: ImportPreview }) {
  const { t } = useTranslation()
  const format = t(`app.import.formats.${preview.format}`)

  return (
    <Panel
      title={t('app.import.preview.title')}
      description={t('app.import.preview.total', { count: preview.totalRows, format })}
    >
      {preview.truncated && (
        <p className="alert-info">
          {t('app.import.preview.truncated', { count: preview.rows.length })}
        </p>
      )}

      {preview.totalRows === 0 && preview.errors.length === 0 && (
        <PanelMessage
          title={t('app.import.preview.emptyTitle')}
          hint={t('app.import.preview.emptyHint')}
        />
      )}

      {preview.rows.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface-elevated text-xs uppercase tracking-wide text-subtle">
              <tr>
                <th className="px-3 py-2 text-left font-medium">{t('app.import.preview.columns.line')}</th>
                <th className="px-3 py-2 text-left font-medium">{t('app.import.preview.columns.date')}</th>
                <th className="px-3 py-2 text-right font-medium">{t('app.import.preview.columns.amount')}</th>
                <th className="px-3 py-2 text-left font-medium">
                  {t('app.import.preview.columns.description')}
                </th>
                <th className="px-3 py-2 text-left font-medium">
                  {t('app.import.preview.columns.counterparty')}
                </th>
                <th className="px-3 py-2 text-left font-medium">
                  {t('app.import.preview.columns.category')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {preview.rows.map((row) => (
                <tr key={row.line}>
                  <td className="tabular px-3 py-2 text-subtle">{row.line}</td>
                  <td className="tabular px-3 py-2 whitespace-nowrap text-foreground">{row.bookedAt}</td>
                  <td className="tabular px-3 py-2 whitespace-nowrap text-right text-foreground">
                    {row.amount}
                  </td>
                  <td className="px-3 py-2 text-muted">{row.description ?? '—'}</td>
                  <td className="px-3 py-2 text-muted">{row.counterparty ?? '—'}</td>
                  <td className="px-3 py-2 text-muted">{row.category ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ErrorList errors={preview.errors} />
    </Panel>
  )
}

// The lines the importer could not read. They are reported verbatim so nothing
// disappears without the user seeing it.
function ErrorList({ errors }: { errors: ImportResult['errors'] }) {
  const { t } = useTranslation()
  if (errors.length === 0) return null

  return (
    <div className="mt-5">
      <h3 className="mb-2 text-sm font-semibold text-foreground">{t('app.import.errors')}</h3>
      <ul className="space-y-1 text-sm text-danger">
        {errors.map((entry) => (
          <li key={`${entry.line}-${entry.message}`}>
            {t('app.import.line', { line: entry.line, message: entry.message })}
          </li>
        ))}
      </ul>
    </div>
  )
}

// The reference for the accepted files. It mirrors the importer exactly, so it
// never promises a format the importer does not understand.
function FormatGuide({ className }: { className?: string }) {
  const { t } = useTranslation()

  return (
    <Panel
      className={className}
      title={t('app.import.format.title')}
      description={t('app.import.format.description')}
    >
      <dl className="space-y-4">
        <FormatItem term={t('app.import.format.kinds')}>
          <p>{t('app.import.format.kindsList')}</p>
          <p>{t('app.import.format.encodingNote')}</p>
        </FormatItem>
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
        <FormatItem term={t('app.import.format.pdf')}>{t('app.import.format.pdfNote')}</FormatItem>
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
  const valueClass =
    tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : 'text-foreground'
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className={`tabular mt-2 text-xl font-semibold ${valueClass}`}>{value}</p>
    </div>
  )
}
