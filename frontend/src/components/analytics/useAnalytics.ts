// Shared data loading for the analytics pages.
//
// Every analytics page reads the same deterministic aggregation over a chosen
// period, so the period handling and the loading state live in one hook instead
// of being repeated on each page. The aggregated figures come straight from the
// backend; nothing here is estimated.
import { useCallback, useEffect, useState } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import type { Account, AnalyticsSummary } from '../../lib/api'
import { loadingState } from '../dashboard/helpers'
import type { Loadable } from '../dashboard/helpers'

// The periods the aggregation accepts without becoming expensive.
export const ANALYTICS_PERIODS = [6, 12, 24] as const
export const DEFAULT_ANALYTICS_MONTHS = 12

export interface AnalyticsState {
  months: number
  summary: Loadable<AnalyticsSummary>
  accounts: Loadable<Account[]>
  changePeriod: (next: number) => void
  retry: () => void
  retryAccounts: () => void
}

export function useAnalytics(): AnalyticsState {
  const [months, setMonths] = useState(DEFAULT_ANALYTICS_MONTHS)
  const [summary, setSummary] = useState<Loadable<AnalyticsSummary>>(loadingState)
  const [accounts, setAccounts] = useState<Loadable<Account[]>>(loadingState)

  const loadAccounts = useCallback((): Promise<void> => {
    return api
      .listAccounts()
      .then((result) => {
        setAccounts({ status: 'ready', data: result.accounts, error: null })
      })
      .catch((cause: unknown) => {
        setAccounts({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  const loadSummary = useCallback((monthCount: number): Promise<void> => {
    return api
      .getAnalytics(monthCount)
      .then((result) => {
        setSummary({ status: 'ready', data: result.summary, error: null })
      })
      .catch((cause: unknown) => {
        setSummary({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  useEffect(() => {
    void loadAccounts()
    void loadSummary(DEFAULT_ANALYTICS_MONTHS)
  }, [loadAccounts, loadSummary])

  const changePeriod = useCallback(
    (next: number): void => {
      if (next === months) return
      setMonths(next)
      setSummary(loadingState())
      void loadSummary(next)
    },
    [loadSummary, months],
  )

  const retry = useCallback((): void => {
    setSummary(loadingState())
    void loadSummary(months)
  }, [loadSummary, months])

  const retryAccounts = useCallback((): void => {
    setAccounts(loadingState())
    void loadAccounts()
  }, [loadAccounts])

  return { months, summary, accounts, changePeriod, retry, retryAccounts }
}
