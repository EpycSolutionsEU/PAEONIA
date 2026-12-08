// Overview page with key figures for accounts and transactions.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../lib/api'
import type { Account } from '../lib/api'
import { formatAmount } from '../lib/format'

export function DashboardPage() {
  const { t } = useTranslation()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactionTotal, setTransactionTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([api.listAccounts(), api.listTransactions({ limit: 1 })])
      .then(([accountsResult, transactionsResult]) => {
        if (!active) return
        setAccounts(accountsResult.accounts)
        setTransactionTotal(transactionsResult.total)
      })
      .catch((cause) => {
        if (active) setError(getErrorMessage(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const activeAccounts = accounts.filter((account) => !account.archived)
  const totalBalance = activeAccounts.reduce((sum, account) => sum + Number(account.balance), 0)

  if (loading) {
    return <p className="text-muted">{t('app.dashboard.loading')}</p>
  }

  if (error !== null) {
    return (
      <p className="alert-danger" role="alert">
        {error}
      </p>
    )
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">{t('app.dashboard.title')}</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label={t('app.dashboard.accounts')} value={String(accounts.length)} />
        <MetricCard
          label={t('app.dashboard.totalBalance')}
          value={formatAmount(totalBalance, 'EUR')}
        />
        <MetricCard label={t('app.dashboard.transactions')} value={String(transactionTotal)} />
      </div>
    </div>
  )
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-6">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
    </div>
  )
}
