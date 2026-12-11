// Dashboard aggregation.
//
// The dashboard answers one question: how did the user's money move over a
// chosen period. Income, expenses and the net cash flow are grouped per month
// and the expenses are broken down by category. Nothing is stored for this
// view; every figure is derived from the existing accounts and transactions so
// the dashboard can never display a stale or invented value.
import type { Db } from '../common/db.js'
import type {
  PublicDashboardBalancePoint,
  PublicDashboardCategory,
  PublicDashboardMonth,
  PublicDashboardSummary,
  PublicDashboardTotals,
  PublicRecurringCadence,
  PublicRecurringPayment,
} from '../types.js'

export interface PeriodRange {
  // First day of the range and the last day it covers, both `YYYY-MM-DD`.
  from: string
  to: string
  // The month keys of the range, oldest first, as `YYYY-MM`.
  months: string[]
}

export interface MonthlyRow {
  month: string
  income: string
  expenses: string
}

export interface CategoryRow {
  category: string
  total: string
  count: number
}

const MAX_CATEGORIES = 8

// The analytics area presents the same aggregation as the dashboard, but as a
// dedicated analysis instead of a compact overview: its lists are not trimmed
// to the dashboard's panel size. The generous caps only guard against
// pathological data and are far above what a personal account holds.
const MAX_ANALYTICS_CATEGORIES = 50

// The primary currency the period figures are reported in. PAEONIA has no
// exchange rates, so amounts of different currencies are never added together;
// the currency that covers the most active accounts wins. The ordering matches
// the client's balance grouping so both agree on the primary currency.
const PRIMARY_CURRENCY_SQL = `
  SELECT currency
    FROM accounts
   WHERE user_id = $1
   GROUP BY currency
   ORDER BY COUNT(*) FILTER (WHERE archived = FALSE) DESC, currency ASC
   LIMIT 1
`

// Transactions are scoped to the primary currency. Foreign currency bookings
// are skipped instead of being silently mixed into the totals. A transaction
// without its own currency falls back to its account's currency. The
// placeholder is passed in so each query keeps its own parameter numbering.
function currencyScope(placeholder: string): string {
  return `COALESCE(t.currency, a.currency) = ${placeholder}`
}

// Expenses arrive as negative amounts; the aggregation flips them so the API
// and the charts always work with positive magnitudes.
const MONTHLY_SQL = `
  SELECT to_char(date_trunc('month', t.booked_at), 'YYYY-MM') AS month,
         COALESCE(SUM(t.amount) FILTER (WHERE t.amount > 0), 0)::numeric(14, 2) AS income,
         COALESCE(-SUM(t.amount) FILTER (WHERE t.amount < 0), 0)::numeric(14, 2) AS expenses
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
   WHERE t.user_id = $1 AND t.booked_at >= $2 AND t.booked_at <= $3
     AND ${currencyScope('$4')}
   GROUP BY 1
   ORDER BY 1
`

const CATEGORY_SQL = `
  SELECT COALESCE(t.category, '') AS category,
         (-SUM(t.amount))::numeric(14, 2) AS total,
         COUNT(*)::int AS count
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
   WHERE t.user_id = $1 AND t.amount < 0 AND t.booked_at >= $2 AND t.booked_at <= $3
     AND ${currencyScope('$4')}
   GROUP BY 1
   ORDER BY 2 DESC
   LIMIT $5
`

// The opening balances of the primary currency. Together with the monthly
// movements below this rebuilds the balance at the end of every month.
const OPENING_BALANCE_SQL = `
  SELECT COALESCE(SUM(opening_balance), 0)::numeric(14, 2) AS opening
    FROM accounts
   WHERE user_id = $1 AND currency = $2
`

// The net movement per month over the whole history, so the running balance the
// period starts on is complete. Foreign currency bookings are excluded.
const MONTHLY_NET_SQL = `
  SELECT to_char(date_trunc('month', t.booked_at), 'YYYY-MM') AS month,
         COALESCE(SUM(t.amount), 0)::numeric(14, 2) AS net
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
   WHERE t.user_id = $1
     AND ${currencyScope('$2')}
   GROUP BY 1
   ORDER BY 1
`

// Every booking of the period with a counterparty or description, which is the
// raw material the recurring detection groups by. The label prefers the
// counterparty and falls back to the description.
const RECURRING_SQL = `
  SELECT COALESCE(NULLIF(BTRIM(t.counterparty), ''), NULLIF(BTRIM(t.description), ''), '') AS label,
         t.category,
         t.amount,
         t.booked_at AS "bookedAt"
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
   WHERE t.user_id = $1 AND t.booked_at >= $2 AND t.booked_at <= $3
     AND ${currencyScope('$4')}
   ORDER BY t.booked_at DESC
`

// Builds the inclusive date range and the ordered month keys for the given
// number of months, ending with the month that contains `today`. All arithmetic
// uses UTC so the result does not depend on the server's time zone.
export function resolvePeriod(monthCount: number, today: Date): PeriodRange {
  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  const startIndex = month - (monthCount - 1)

  const months: string[] = []
  for (let offset = 0; offset < monthCount; offset += 1) {
    months.push(monthKey(new Date(Date.UTC(year, startIndex + offset, 1))))
  }

  return {
    from: toDateString(new Date(Date.UTC(year, startIndex, 1))),
    to: toDateString(today),
    months,
  }
}

// Merges the queried months into a dense series: months without bookings are
// filled with zeros so a chart always shows the full period instead of
// collapsing the gaps.
export function fillMonthlySeries(
  months: readonly string[],
  rows: readonly MonthlyRow[],
): PublicDashboardMonth[] {
  const byMonth = new Map<string, MonthlyRow>()
  for (const row of rows) {
    byMonth.set(row.month, row)
  }

  return months.map((month) => {
    const row = byMonth.get(month)
    const income = row?.income ?? '0.00'
    const expenses = row?.expenses ?? '0.00'
    return { month, income, expenses, net: subtractAmounts(income, expenses) }
  })
}

// Adds the monthly series up to the totals of the whole period.
export function sumMonthly(series: readonly PublicDashboardMonth[]): PublicDashboardTotals {
  let income = 0
  let expenses = 0
  for (const entry of series) {
    income += toCents(entry.income)
    expenses += toCents(entry.expenses)
  }
  return {
    income: fromCents(income),
    expenses: fromCents(expenses),
    net: fromCents(income - expenses),
  }
}

// One month of net movement, used to roll the balance forward.
export interface BalanceMovementRow {
  month: string
  net: string
}

// Rebuilds the balance at the end of every month in the period from the opening
// balance plus the net movement of every month up to it. Movements before the
// period are folded into the balance the period starts on, so the series starts
// at the real balance and never at zero.
export function buildBalanceSeries(
  months: readonly string[],
  openingBalance: string,
  movements: readonly BalanceMovementRow[],
): PublicDashboardBalancePoint[] {
  const firstMonth = months[0]
  if (firstMonth === undefined) return []

  const ordered = [...movements].sort((left, right) => left.month.localeCompare(right.month))
  let running = toCents(openingBalance)
  let index = 0
  let upcoming = ordered[index]

  while (upcoming !== undefined && upcoming.month < firstMonth) {
    running += toCents(upcoming.net)
    index += 1
    upcoming = ordered[index]
  }

  return months.map((month) => {
    while (upcoming !== undefined && upcoming.month <= month) {
      running += toCents(upcoming.net)
      index += 1
      upcoming = ordered[index]
    }
    return { month, balance: fromCents(running) }
  })
}

// A single booking as far as the recurring detection is concerned.
export interface RecurringCandidate {
  label: string
  category: string | null
  amount: string
  bookedAt: string
}

// How many different months a payment has to appear in to count as recurring,
// and how far a single amount may deviate from the median before the payment is
// treated as a one-off rather than a fixed repeat.
const MIN_RECURRING_MONTHS = 3
const RECURRING_AMOUNT_TOLERANCE = 0.5
const MAX_RECURRING_PAYMENTS = 6
const MAX_ANALYTICS_RECURRING = 50

// Finds the payments that repeat with a stable amount over several months.
//
// The detection is deliberately plain: bookings are grouped by their label
// (counterparty first, description as the fallback) and their direction, and a
// group only counts when it appears in at least three different months and its
// amounts stay close to their median. Nothing is inferred or estimated, so a
// period without repeats simply yields an empty list.
export function detectRecurringPayments(
  rows: readonly RecurringCandidate[],
  limit: number = MAX_RECURRING_PAYMENTS,
): PublicRecurringPayment[] {
  const groups = new Map<string, RecurringCandidate[]>()
  for (const row of rows) {
    const label = normalizeLabel(row.label)
    if (label.length === 0) continue
    const direction = toCents(row.amount) < 0 ? 'expense' : 'income'
    const key = `${direction}|${label.toLowerCase()}`
    const bucket = groups.get(key)
    if (bucket === undefined) groups.set(key, [{ ...row, label }])
    else bucket.push({ ...row, label })
  }

  const detected: PublicRecurringPayment[] = []
  for (const bucket of groups.values()) {
    const first = bucket[0]
    if (first === undefined) continue

    const months = new Set<string>()
    for (const row of bucket) months.add(row.bookedAt.slice(0, 7))
    if (months.size < MIN_RECURRING_MONTHS) continue

    const magnitudes = bucket.map((row) => Math.abs(toCents(row.amount)))
    const median = medianOf(magnitudes)
    if (median <= 0) continue
    const stable = magnitudes.every(
      (value) => Math.abs(value - median) <= median * RECURRING_AMOUNT_TOLERANCE,
    )
    if (!stable) continue

    const sorted = [...bucket].sort((left, right) => left.bookedAt.localeCompare(right.bookedAt))
    const last = sorted[sorted.length - 1]
    if (last === undefined) continue
    const totalCents = bucket.reduce((sum, row) => sum + toCents(row.amount), 0)

    detected.push({
      label: first.label,
      category: first.category,
      direction: totalCents < 0 ? 'expense' : 'income',
      averageAmount: fromCents(Math.round(totalCents / bucket.length)),
      occurrences: bucket.length,
      months: months.size,
      lastAmount: last.amount,
      lastBookedAt: last.bookedAt,
      cadence: classifyCadence([...months]),
    })
  }

  return detected
    .sort(
      (left, right) =>
        Math.abs(Number(right.averageAmount)) - Math.abs(Number(left.averageAmount)),
    )
    .slice(0, limit)
}

// Trims a label and collapses inner whitespace so the same payee is grouped
// even when it is written with different spacing.
function normalizeLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

// The typical distance between the months of a series, turned into a readable
// cadence. The median keeps a single irregular month from dominating.
function classifyCadence(months: readonly string[]): PublicRecurringCadence {
  const indices = months.map(monthIndex).sort((left, right) => left - right)
  const gaps: number[] = []
  for (let i = 1; i < indices.length; i += 1) {
    const current = indices[i]
    const previous = indices[i - 1]
    if (current === undefined || previous === undefined) continue
    gaps.push(current - previous)
  }

  const gap = gaps.length === 0 ? 1 : medianOf(gaps)
  if (gap <= 1) return 'monthly'
  if (gap <= 4) return 'quarterly'
  if (gap <= 14) return 'yearly'
  return 'irregular'
}

function monthIndex(month: string): number {
  const [yearPart, monthPart] = month.split('-')
  return Number(yearPart) * 12 + (Number(monthPart) - 1)
}

function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
  }
  return sorted[middle] ?? 0
}

// The compact dashboard view: the category and recurring lists are trimmed so
// the panels stay in balance with the charts beside them.
export async function getDashboardSummary(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date = new Date(),
): Promise<PublicDashboardSummary> {
  return aggregateSummary(pool, userId, monthCount, today, MAX_CATEGORIES, MAX_RECURRING_PAYMENTS)
}

// The same aggregation for the analytics area, with the untrimmed lists. The
// figures are identical to the dashboard's; only the display caps differ.
export async function getAnalyticsSummary(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date = new Date(),
): Promise<PublicDashboardSummary> {
  return aggregateSummary(
    pool,
    userId,
    monthCount,
    today,
    MAX_ANALYTICS_CATEGORIES,
    MAX_ANALYTICS_RECURRING,
  )
}

// The shared aggregation both summaries are derived from. Every figure comes
// straight from the user's own accounts and transactions.
async function aggregateSummary(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date,
  categoryLimit: number,
  recurringLimit: number,
): Promise<PublicDashboardSummary> {
  const period = resolvePeriod(monthCount, today)
  const currency = await resolvePrimaryCurrency(pool, userId)

  const monthlyResult = await pool.query<MonthlyRow>(MONTHLY_SQL, [
    userId,
    period.from,
    period.to,
    currency,
  ])
  const series = fillMonthlySeries(period.months, monthlyResult.rows)

  const categoryResult = await pool.query<CategoryRow>(CATEGORY_SQL, [
    userId,
    period.from,
    period.to,
    currency,
    categoryLimit,
  ])

  const categories: PublicDashboardCategory[] = categoryResult.rows.map((row) => ({
    category: row.category,
    total: row.total,
    count: row.count,
  }))

  const [openingResult, netResult, recurringResult] = await Promise.all([
    pool.query<{ opening: string }>(OPENING_BALANCE_SQL, [userId, currency]),
    pool.query<BalanceMovementRow>(MONTHLY_NET_SQL, [userId, currency]),
    pool.query<RecurringCandidate>(RECURRING_SQL, [userId, period.from, period.to, currency]),
  ])

  return {
    period: { from: period.from, to: period.to, months: monthCount },
    currency,
    totals: sumMonthly(series),
    monthly: series,
    categories,
    balance: buildBalanceSeries(period.months, openingResult.rows[0]?.opening ?? '0.00', netResult.rows),
    recurring: detectRecurringPayments(recurringResult.rows, recurringLimit),
  }
}

// Picks the currency the dashboard reports in. `EUR` is the fallback for a
// user without any accounts, so the summary is always well defined.
export async function resolvePrimaryCurrency(pool: Db, userId: string): Promise<string> {
  const result = await pool.query<{ currency: string }>(PRIMARY_CURRENCY_SQL, [userId])
  return result.rows[0]?.currency ?? 'EUR'
}

// Money is handled in whole cents so additions and subtractions stay exact and
// no floating point remainder can appear in a displayed amount.
function toCents(value: string | number): number {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function fromCents(value: number): string {
  return (value / 100).toFixed(2)
}

function subtractAmounts(minuend: string, subtrahend: string): string {
  return fromCents(toCents(minuend) - toCents(subtrahend))
}

function monthKey(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`
}

function toDateString(value: Date): string {
  return value.toISOString().slice(0, 10)
}
