// Overview page with key figures for accounts and transactions.
import { useEffect, useState } from 'react'
import { api, getErrorMessage } from '../lib/api'
import type { Account } from '../lib/api'
import { formatAmount } from '../lib/format'

export function DashboardPage() {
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
    return <p className="text-slate-500">Loading dashboard...</p>
  }

  if (error !== null) {
    return (
      <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
        {error}
      </p>
    )
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Accounts" value={String(accounts.length)} />
        <MetricCard
          label="Total balance (active accounts)"
          value={formatAmount(totalBalance, 'EUR')}
        />
        <MetricCard label="Transactions" value={String(transactionTotal)} />
      </div>
    </div>
  )
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  )
}
