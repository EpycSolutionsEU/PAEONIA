// Dashboard aggregation.
//
// The dashboard answers one question: how did the user's money move over a
// chosen period. Income, expenses and the net cash flow are grouped per month
// and the expenses are broken down by category. Nothing is stored for this
// view; every figure is derived from the existing accounts and transactions so
// the dashboard can never display a stale or invented value.
import type { Db } from '../common/db.js'
import type {
  PublicDashboardCategory,
  PublicDashboardMonth,
  PublicDashboardSummary,
  PublicDashboardTotals,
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

// Expenses arrive as negative amounts; the aggregation flips them so the API
// and the charts always work with positive magnitudes.
const MONTHLY_SQL = `
  SELECT to_char(date_trunc('month', booked_at), 'YYYY-MM') AS month,
         COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0)::numeric(14, 2) AS income,
         COALESCE(-SUM(amount) FILTER (WHERE amount < 0), 0)::numeric(14, 2) AS expenses
    FROM transactions
   WHERE user_id = $1 AND booked_at >= $2 AND booked_at <= $3
   GROUP BY 1
   ORDER BY 1
`

const CATEGORY_SQL = `
  SELECT COALESCE(category, '') AS category,
         (-SUM(amount))::numeric(14, 2) AS total,
         COUNT(*)::int AS count
    FROM transactions
   WHERE user_id = $1 AND amount < 0 AND booked_at >= $2 AND booked_at <= $3
   GROUP BY 1
   ORDER BY 2 DESC
   LIMIT $4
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

export async function getDashboardSummary(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date = new Date(),
): Promise<PublicDashboardSummary> {
  const period = resolvePeriod(monthCount, today)

  const monthlyResult = await pool.query<MonthlyRow>(MONTHLY_SQL, [
    userId,
    period.from,
    period.to,
  ])
  const series = fillMonthlySeries(period.months, monthlyResult.rows)

  const categoryResult = await pool.query<CategoryRow>(CATEGORY_SQL, [
    userId,
    period.from,
    period.to,
    MAX_CATEGORIES,
  ])

  const categories: PublicDashboardCategory[] = categoryResult.rows.map((row) => ({
    category: row.category,
    total: row.total,
    count: row.count,
  }))

  return {
    period: { from: period.from, to: period.to, months: monthCount },
    totals: sumMonthly(series),
    monthly: series,
    categories,
  }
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
