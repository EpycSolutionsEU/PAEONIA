// Deterministic intelligence reports.
//
// The three reports behind the intelligence pages — findings, the period
// comparison and the data quality inventory — are derived entirely from the
// user's own accounts and transactions. There is no model and no guesswork:
// every figure is counted or aggregated on read, and a finding is only produced
// when the data behind it actually exists.
import type { Db } from '../common/db.js'
import { getAnalyticsSummary } from '../dashboard/service.js'
import type {
  PublicAnalysisCategory,
  PublicAnalysisReport,
  PublicDashboardSummary,
  PublicDashboardTotals,
  PublicDataQualityCheck,
  PublicDataQualityReport,
  PublicInsight,
  PublicInsightsReport,
} from '../types.js'

// A period without any booking yields no findings and no gaps worth listing.
const MAX_GAP_MONTHS = 24

// --- Findings ---------------------------------------------------------------

// Builds the findings of a period. Each finding exists only when the figures it
// describes exist, so an empty period produces an empty list instead of a wall
// of zeroes.
export async function getInsightsReport(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date = new Date(),
): Promise<PublicInsightsReport> {
  const current = await getAnalyticsSummary(pool, userId, monthCount, today)
  const [transactionCount, previous] = await Promise.all([
    countTransactions(pool, userId, current.period.from, current.period.to),
    getAnalyticsSummary(pool, userId, monthCount, dayBefore(current.period.from)),
  ])

  if (transactionCount === 0) {
    return {
      period: current.period,
      currency: current.currency,
      transactionCount: 0,
      insights: [],
    }
  }

  const insights: PublicInsight[] = []

  // The net movement of the period: the headline finding.
  const netCents = toCents(current.totals.net)
  insights.push({
    code: 'netCashflow',
    tone: netCents > 0 ? 'positive' : netCents < 0 ? 'warning' : 'neutral',
    values: { net: current.totals.net },
  })

  // Income and expenses compared with the preceding period of equal length.
  const expensesChange = percentChange(current.totals.expenses, previous.totals.expenses)
  if (expensesChange !== null) {
    insights.push({
      code: 'expensesChange',
      tone: Number(expensesChange) > 0 ? 'warning' : 'positive',
      values: {
        current: current.totals.expenses,
        previous: previous.totals.expenses,
        change: expensesChange,
      },
    })
  }

  const incomeChange = percentChange(current.totals.income, previous.totals.income)
  if (incomeChange !== null) {
    insights.push({
      code: 'incomeChange',
      tone: Number(incomeChange) >= 0 ? 'positive' : 'warning',
      values: {
        current: current.totals.income,
        previous: previous.totals.income,
        change: incomeChange,
      },
    })
  }

  // The savings rate: how much of the income was not spent.
  const savingsRate = ratio(current.totals.net, current.totals.income)
  if (savingsRate !== null) {
    insights.push({
      code: 'savingsRate',
      tone: Number(savingsRate) >= 0.1 ? 'positive' : 'neutral',
      values: { rate: savingsRate, net: current.totals.net, income: current.totals.income },
    })
  }

  // The largest expense category of the period.
  const top = current.categories[0]
  if (top !== undefined) {
    const share = ratio(top.total, current.totals.expenses)
    insights.push({
      code: 'topCategory',
      tone: 'neutral',
      values: {
        category: top.category === '' ? 'uncategorized' : top.category,
        total: top.total,
        count: String(top.count),
        share: share ?? '0',
      },
    })
  }

  // The monthly burden of the recurring payments detected for the period.
  const recurringExpenses = current.recurring.filter((entry) => entry.direction === 'expense')
  if (recurringExpenses.length > 0) {
    const monthlyCents = recurringExpenses.reduce(
      (sum, entry) => sum + Math.abs(toCents(entry.averageAmount)),
      0,
    )
    insights.push({
      code: 'recurringBurden',
      tone: 'neutral',
      values: {
        monthly: fromCents(monthlyCents),
        count: String(recurringExpenses.length),
      },
    })
  }

  return {
    period: current.period,
    currency: current.currency,
    transactionCount,
    insights,
  }
}

// --- Period comparison ------------------------------------------------------

// Compares the chosen period against the one immediately before it, at the same
// length. The figures are identical to the dashboard's; only the comparison and
// the shares are added.
export async function getAnalysisReport(
  pool: Db,
  userId: string,
  monthCount: number,
  today: Date = new Date(),
): Promise<PublicAnalysisReport> {
  const current = await getAnalyticsSummary(pool, userId, monthCount, today)
  const previous = await getAnalyticsSummary(pool, userId, monthCount, dayBefore(current.period.from))

  return {
    period: current.period,
    currency: current.currency,
    current: current.totals,
    previous: previous.totals,
    change: {
      income: percentChange(current.totals.income, previous.totals.income),
      expenses: percentChange(current.totals.expenses, previous.totals.expenses),
      net: percentChange(current.totals.net, previous.totals.net),
    },
    savingsRate: ratio(current.totals.net, current.totals.income),
    average: averagePerMonth(current.totals, monthCount),
    activeMonths: current.monthly.filter(
      (month) => toCents(month.income) !== 0 || toCents(month.expenses) !== 0,
    ).length,
    monthly: current.monthly,
    categories: buildCategoryComparison(current, previous),
  }
}

// Adds the share of the period's expenses and the previous period's total to
// every category of the current period.
function buildCategoryComparison(
  current: PublicDashboardSummary,
  previous: PublicDashboardSummary,
): PublicAnalysisCategory[] {
  const previousByCategory = new Map<string, string>()
  for (const category of previous.categories) {
    previousByCategory.set(category.category, category.total)
  }

  return current.categories.map((category) => ({
    category: category.category,
    total: category.total,
    count: category.count,
    share: ratio(category.total, current.totals.expenses) ?? '0',
    previousTotal: previousByCategory.get(category.category) ?? '0.00',
  }))
}

// --- Data quality -----------------------------------------------------------

interface QualityCountRow {
  total: number
  uncategorized: number
  missing_counterparty: number
  missing_description: number
  foreign_currency: number
}

const QUALITY_COUNT_SQL = `
  SELECT COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE t.category IS NULL OR BTRIM(t.category) = '')::int AS uncategorized,
         COUNT(*) FILTER (WHERE t.counterparty IS NULL OR BTRIM(t.counterparty) = '')::int AS missing_counterparty,
         COUNT(*) FILTER (WHERE t.description IS NULL OR BTRIM(t.description) = '')::int AS missing_description,
         COUNT(*) FILTER (WHERE t.currency IS NOT NULL AND t.currency <> a.currency)::int AS foreign_currency
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
   WHERE t.user_id = $1
`

// Counts the bookings that look like repeated bookings of the same movement:
// identical account, date, amount and counterparty.
const DUPLICATE_SQL = `
  SELECT COALESCE(SUM(c - 1), 0)::int AS count
    FROM (
      SELECT COUNT(*) AS c
        FROM transactions
       WHERE user_id = $1
       GROUP BY account_id, booked_at, amount,
                COALESCE(counterparty, ''), COALESCE(description, '')
      HAVING COUNT(*) > 1
    ) duplicate_groups
`

const ACCOUNT_COUNT_SQL = `
  SELECT COUNT(*)::int AS total,
         COUNT(*) FILTER (
           WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.account_id = a.id)
         )::int AS without_transactions
    FROM accounts a
   WHERE a.user_id = $1
`

const BOOKED_MONTHS_SQL = `
  SELECT DISTINCT to_char(date_trunc('month', booked_at), 'YYYY-MM') AS month
    FROM transactions
   WHERE user_id = $1
   ORDER BY 1
`

const IMPORT_COUNT_SQL = `
  SELECT COUNT(*)::int AS total, COALESCE(SUM(failed), 0)::int AS failed_rows
    FROM import_runs
   WHERE user_id = $1
`

// Inventories how complete the recorded data is. Nothing is interpolated: a
// check flags exactly the records it counted.
export async function getDataQualityReport(
  pool: Db,
  userId: string,
): Promise<PublicDataQualityReport> {
  const [quality, duplicates, accounts, months, imports] = await Promise.all([
    pool.query<QualityCountRow>(QUALITY_COUNT_SQL, [userId]),
    pool.query<{ count: number }>(DUPLICATE_SQL, [userId]),
    pool.query<{ total: number; without_transactions: number }>(ACCOUNT_COUNT_SQL, [userId]),
    pool.query<{ month: string }>(BOOKED_MONTHS_SQL, [userId]),
    pool.query<{ total: number; failed_rows: number }>(IMPORT_COUNT_SQL, [userId]),
  ])

  const counts = quality.rows[0] ?? {
    total: 0,
    uncategorized: 0,
    missing_counterparty: 0,
    missing_description: 0,
    foreign_currency: 0,
  }
  const accountCounts = accounts.rows[0] ?? { total: 0, without_transactions: 0 }
  const duplicateCount = duplicates.rows[0]?.count ?? 0

  const checks: PublicDataQualityCheck[] = [
    check('uncategorized', counts.uncategorized, counts.total),
    check('missingCounterparty', counts.missing_counterparty, counts.total),
    check('missingDescription', counts.missing_description, counts.total),
    check('foreignCurrency', counts.foreign_currency, counts.total),
    check('duplicateSuspects', duplicateCount, counts.total),
    check('accountsWithoutTransactions', accountCounts.without_transactions, accountCounts.total),
  ]

  return {
    transactions: counts.total,
    accounts: accountCounts.total,
    checks,
    gapMonths: findGapMonths(months.rows.map((row) => row.month)),
    imports: {
      total: imports.rows[0]?.total ?? 0,
      failedRows: imports.rows[0]?.failed_rows ?? 0,
    },
  }
}

// A check is a caution as soon as it flags anything; a clean count is reported
// as good so the page can show the positive state just as clearly.
function check(code: string, count: number, total: number): PublicDataQualityCheck {
  return { code, status: count > 0 ? 'warning' : 'good', count, total }
}

// The months between the first and the last recorded booking that hold no
// booking at all. The list is capped so a very sparse history stays readable.
function findGapMonths(months: readonly string[]): string[] {
  if (months.length < 2) return []
  const present = new Set(months)
  const first = months[0]
  const last = months[months.length - 1]
  if (first === undefined || last === undefined) return []

  const gaps: string[] = []
  let index = monthIndex(first)
  const end = monthIndex(last)
  while (index <= end && gaps.length < MAX_GAP_MONTHS) {
    const key = monthFromIndex(index)
    if (!present.has(key)) gaps.push(key)
    index += 1
  }
  return gaps
}

// --- Shared arithmetic ------------------------------------------------------

// The day before an ISO date. Used to place the comparison period directly in
// front of the reported one.
function dayBefore(isoDate: string): Date {
  const date = new Date(`${isoDate}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date
}

async function countTransactions(
  pool: Db,
  userId: string,
  from: string,
  to: string,
): Promise<number> {
  const result = await pool.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM transactions WHERE user_id = $1 AND booked_at >= $2 AND booked_at <= $3',
    [userId, from, to],
  )
  return Number(result.rows[0]?.count ?? '0')
}

// Relative change as a fraction of the previous value, or null when there is
// nothing to compare against. The magnitude is used so a negative baseline does
// not flip the sign of the change.
function percentChange(current: string, previous: string): string | null {
  const base = Number(previous)
  if (!Number.isFinite(base) || base === 0) return null
  const change = (Number(current) - base) / Math.abs(base)
  return Number.isFinite(change) ? change.toFixed(4) : null
}

// A share of a total, as a fraction, or null when the total is zero.
function ratio(part: string, whole: string): string | null {
  const total = Number(whole)
  if (!Number.isFinite(total) || total === 0) return null
  const value = Number(part) / total
  return Number.isFinite(value) ? value.toFixed(4) : null
}

function averagePerMonth(totals: PublicDashboardTotals, months: number): PublicDashboardTotals {
  const divisor = months > 0 ? months : 1
  return {
    income: fromCents(Math.round(toCents(totals.income) / divisor)),
    expenses: fromCents(Math.round(toCents(totals.expenses) / divisor)),
    net: fromCents(Math.round(toCents(totals.net) / divisor)),
  }
}

function monthIndex(month: string): number {
  const [yearPart, monthPart] = month.split('-')
  return Number(yearPart) * 12 + (Number(monthPart) - 1)
}

function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, '0')}`
}

function toCents(value: string | number): number {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function fromCents(value: number): string {
  return (value / 100).toFixed(2)
}
