// CSV import page: upload or paste CSV content and import it into an account.
import { useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, ImportResult } from '../lib/api'

export function ImportPage() {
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
      setError('The file could not be read.')
    }
    reader.readAsText(file)
  }

  async function handleImport(): Promise<void> {
    setError(null)
    setResult(null)
    if (accountId === '') {
      setError('Select an account first.')
      return
    }
    if (content.trim().length === 0) {
      setError('Provide CSV content via upload or by pasting it below.')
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
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">Import</h1>

      <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="import-account">
            Account
          </label>
          <select
            id="import-account"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            className="w-full max-w-sm rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="" disabled>
              Select an account
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="import-file">
            CSV file
          </label>
          <input
            id="import-file"
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={handleFileChange}
            className="block w-full max-w-sm text-sm text-foreground"
          />
          {fileName !== null && (
            <p className="mt-1 text-xs text-muted">Loaded file: {fileName}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="import-content">
            Or paste CSV content
          </label>
          <textarea
            id="import-content"
            rows={10}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={'date,amount,description,counterparty,category\n2026-01-15,12.34,Coffee,Cafe,Food'}
            className="w-full rounded-md border border-border px-3 py-2 font-mono text-xs focus:border-primary focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={importing}
          onClick={() => void handleImport()}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60"
        >
          {importing ? 'Importing...' : 'Import'}
        </button>
      </div>

      {error !== null && (
        <p className="mt-6 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {result !== null && (
        <div className="mt-6 rounded-xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-foreground">Import result</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <ResultMetric label="Imported" value={result.imported} />
            <ResultMetric label="Skipped" value={result.skipped} />
            <ResultMetric label="Failed" value={result.failed} />
          </div>
          {result.errors.length > 0 && (
            <div className="mt-6">
              <h3 className="mb-2 text-sm font-semibold text-foreground">Errors</h3>
              <ul className="space-y-1 text-sm text-danger">
                {result.errors.map((entry) => (
                  <li key={`${entry.line}-${entry.message}`}>
                    Line {entry.line}: {entry.message}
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
