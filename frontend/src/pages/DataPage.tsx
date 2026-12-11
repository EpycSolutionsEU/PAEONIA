// Data management: what PAEONIA stores, how to take it with you and how to
// remove it.
//
// The page reports only what actually exists. The counts come from the backend,
// the export reads the recorded bookings and the deletion is a real, confirmed
// action — nothing here claims a capability the product does not keep.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Trash2 } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { DataDeletion, DataOverview } from '../lib/api'
import { formatDate } from '../lib/format'
import { Panel, PanelError, PanelSkeleton } from '../components/dashboard/Panel'
import { loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'

export function DataPage() {
  const { t } = useTranslation()
  const [overview, setOverview] = useState<Loadable<DataOverview>>(loadingState)
  const [exporting, setExporting] = useState(false)
  const [exported, setExported] = useState<number | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleted, setDeleted] = useState<DataDeletion | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const loadOverview = useCallback((): Promise<void> => {
    return api
      .getDataOverview()
      .then((result) => {
        setOverview({ status: 'ready', data: result.overview, error: null })
      })
      .catch((cause: unknown) => {
        setOverview({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  function retry(): void {
    setOverview(loadingState())
    void loadOverview()
  }

  // The backend returns the CSV content inside the usual envelope; the download
  // itself is built in the browser from a blob.
  function download(): void {
    setExporting(true)
    setExportError(null)
    setExported(null)
    api
      .exportData()
      .then((result) => {
        const blob = new Blob([result.content], { type: 'text/csv;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = result.fileName
        document.body.append(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
        setExported(result.rows)
      })
      .catch((cause: unknown) => {
        setExportError(getErrorMessage(cause))
      })
      .finally(() => {
        setExporting(false)
      })
  }

  function removeAll(): void {
    if (!window.confirm(t('app.data.danger.confirm'))) return
    setDeleting(true)
    setDeleteError(null)
    setDeleted(null)
    api
      .deleteAllData()
      .then((result) => {
        setDeleted(result.deleted)
        return loadOverview()
      })
      .catch((cause: unknown) => {
        setDeleteError(getErrorMessage(cause))
      })
      .finally(() => {
        setDeleting(false)
      })
  }

  const data = overview.data
  const hasBookings = data !== null && data.transactions.total > 0

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t('app.data.title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{t('app.data.subtitle')}</p>
      </header>

      {overview.status === 'error' ? (
        <Panel title={t('app.data.overview.title')}>
          <PanelError
            message={t('app.data.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={retry}
          />
        </Panel>
      ) : (
        <>
          <Panel
            title={t('app.data.overview.title')}
            description={t('app.data.overview.description')}
          >
            {data === null ? (
              <PanelSkeleton rows={2} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <Metric
                  label={t('app.data.overview.accounts')}
                  value={String(data.accounts.total)}
                  hint={t('app.data.overview.accountsActive', {
                    active: data.accounts.active,
                    archived: data.accounts.archived,
                  })}
                />
                <Metric
                  label={t('app.data.overview.transactions')}
                  value={String(data.transactions.total)}
                  hint={
                    data.transactions.firstBookedAt !== null &&
                    data.transactions.lastBookedAt !== null
                      ? t('app.data.overview.transactionsRange', {
                          from: formatDate(data.transactions.firstBookedAt),
                          to: formatDate(data.transactions.lastBookedAt),
                        })
                      : t('app.data.overview.transactionsNoRange')
                  }
                />
                <Metric
                  label={t('app.data.overview.imports')}
                  value={String(data.imports.total)}
                  hint={t('app.data.overview.importsRecorded', { count: data.imports.total })}
                />
              </div>
            )}
          </Panel>

          <Panel title={t('app.data.export.title')} description={t('app.data.export.description')}>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={download}
                  disabled={exporting || !hasBookings}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {exporting ? t('app.data.export.exporting') : t('app.data.export.action')}
                </button>
                {data !== null && data.transactions.total === 0 && (
                  <span className="text-xs text-subtle">{t('app.data.export.empty')}</span>
                )}
                {exported !== null && (
                  <span className="text-xs text-muted" role="status">
                    {t('app.data.export.ready', { count: exported })}
                  </span>
                )}
              </div>
              {exportError !== null && (
                <p className="alert-danger" role="alert">
                  {exportError}
                </p>
              )}
            </div>
          </Panel>

          <Panel title={t('app.data.danger.title')} description={t('app.data.danger.description')}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={removeAll}
                  disabled={deleting}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {deleting ? t('app.data.danger.deleting') : t('app.data.danger.action')}
                </button>
                <span className="text-xs text-subtle">{t('app.data.danger.warning')}</span>
              </div>
              {deleted !== null && (
                <p className="alert-success" role="status">
                  {t('app.data.danger.done', {
                    accounts: deleted.accounts,
                    transactions: deleted.transactions,
                    imports: deleted.imports,
                  })}
                </p>
              )}
              {deleteError !== null && (
                <p className="alert-danger" role="alert">
                  {deleteError}
                </p>
              )}
            </div>
          </Panel>
        </>
      )}
    </div>
  )
}

// One figure of the inventory: a label, the count and a short qualifier.
function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-elevated p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className="tabular mt-1.5 text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  )
}
