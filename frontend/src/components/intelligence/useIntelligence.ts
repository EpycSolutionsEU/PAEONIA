// Shared data loading for the intelligence pages.
//
// The findings and the analysis both read a deterministic report over a chosen
// period, so the period handling and the loading state live in one hook instead
// of being repeated on each page. The figures come straight from the backend;
// nothing here is estimated.
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import type { Account } from '../../lib/api'
import { loadingState } from '../dashboard/helpers'
import type { Loadable } from '../dashboard/helpers'
import { DEFAULT_ANALYTICS_MONTHS } from '../analytics/useAnalytics'

export interface IntelligenceState<T> {
  months: number
  report: Loadable<T>
  accounts: Loadable<Account[]>
  changePeriod: (next: number) => void
  retry: () => void
  retryAccounts: () => void
}

// Loads a period-based intelligence report together with the account list the
// shared frame needs. `load` is called whenever the period changes.
export function useIntelligenceReport<T>(
  load: (months: number) => Promise<T>,
): IntelligenceState<T> {
  const [months, setMonths] = useState(DEFAULT_ANALYTICS_MONTHS)
  const [report, setReport] = useState<Loadable<T>>(loadingState)
  const [accounts, setAccounts] = useState<Loadable<Account[]>>(loadingState)

  // The loader is kept in a ref so a caller passing an inline callback does not
  // retrigger the initial effect on every render. The latest behaviour is always
  // used, and the effect below only runs once.
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  }, [load])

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

  const loadReport = useCallback((monthCount: number): Promise<void> => {
    return loadRef
      .current(monthCount)
      .then((data) => {
        setReport({ status: 'ready', data, error: null })
      })
      .catch((cause: unknown) => {
        setReport({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  useEffect(() => {
    void loadAccounts()
    void loadReport(DEFAULT_ANALYTICS_MONTHS)
  }, [loadAccounts, loadReport])

  const changePeriod = useCallback(
    (next: number): void => {
      if (next === months) return
      setMonths(next)
      setReport(loadingState())
      void loadReport(next)
    },
    [loadReport, months],
  )

  const retry = useCallback((): void => {
    setReport(loadingState())
    void loadReport(months)
  }, [loadReport, months])

  const retryAccounts = useCallback((): void => {
    setAccounts(loadingState())
    void loadAccounts()
  }, [loadAccounts])

  return { months, report, accounts, changePeriod, retry, retryAccounts }
}
