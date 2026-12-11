// Import history: the log of past CSV imports.
//
// Every import attempt is recorded with what it did — how many bookings were
// added, skipped as duplicates or rejected — so the page reports only what
// really happened. It does not re-read the imported files; the run is a
// summary, not a copy of the content.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import type { ImportRun } from '../lib/api'
import { formatDateTime } from '../lib/format'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'

interface HistoryData {
  runs: ImportRun[]
  total: number
}

export function ImportHistoryPage() {
  const { t } = useTranslation()
  const [history, setHistory] = useState<Loadable<HistoryData>>(loadingState)

  const loadHistory = useCallback((): Promise<void> => {
    return api
      .listImportHistory()
      .then((result) => {
        setHistory({ status: 'ready', data: result, error: null })
      })
      .catch((cause: unknown) => {
        setHistory({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  function retry(): void {
    setHistory(loadingState())
    void loadHistory()
  }

  const runs = history.data?.runs ?? []
  const total = history.data?.total ?? 0

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('app.importHistory.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('app.importHistory.subtitle')}</p>
        </div>
        <Link to="/import" className="btn btn-secondary btn-sm shrink-0">
          {t('app.importHistory.newImport')}
        </Link>
      </header>

      <Panel
        title={t('app.importHistory.runs.title')}
        description={
          history.status === 'ready' && runs.length > 0
            ? t('app.importHistory.runs.count', { count: total })
            : undefined
        }
      >
        {history.status === 'loading' ? (
          <PanelSkeleton rows={5} />
        ) : history.status === 'error' ? (
          <PanelError
            message={t('app.importHistory.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={retry}
          />
        ) : runs.length === 0 ? (
          <PanelMessage
            title={t('app.importHistory.emptyTitle')}
            hint={t('app.importHistory.emptyHint')}
          />
        ) : (
          <RunsTable runs={runs} />
        )}
      </Panel>
    </div>
  )
}

function RunsTable({ runs }: { runs: ImportRun[] }) {
  const { t } = useTranslation()

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-subtle">
            <th scope="col" className="pb-2 font-medium whitespace-nowrap">
              {t('app.importHistory.columns.when')}
            </th>
            <th scope="col" className="pb-2 pl-4 font-medium">
              {t('app.importHistory.columns.account')}
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              {t('app.importHistory.columns.imported')}
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              {t('app.importHistory.columns.skipped')}
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              {t('app.importHistory.columns.failed')}
            </th>
            <th scope="col" className="pb-2 pl-4 font-medium">
              {t('app.importHistory.columns.file')}
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id} className="border-t border-border">
              <th
                scope="row"
                className="py-2.5 pr-4 text-left font-normal whitespace-nowrap text-muted"
              >
                {formatDateTime(run.createdAt)}
              </th>
              <td className="py-2.5 pl-4 text-foreground">
                {run.accountId !== null && run.accountName !== null ? (
                  <Link
                    to={`/accounts/${encodeURIComponent(run.accountId)}`}
                    className="hover:text-primary"
                  >
                    {run.accountName}
                  </Link>
                ) : (
                  run.accountName ?? t('app.importHistory.unknownAccount')
                )}
              </td>
              <td className="tabular py-2.5 pl-4 text-right text-success">{run.imported}</td>
              <td className="tabular py-2.5 pl-4 text-right text-muted">{run.skipped}</td>
              <td
                className={`tabular py-2.5 pl-4 text-right ${run.failed > 0 ? 'text-danger' : 'text-muted'}`}
              >
                {run.failed}
              </td>
              <td className="max-w-[16rem] truncate py-2.5 pl-4 text-muted">
                {run.fileName ?? t('app.importHistory.pastedContent')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
