// The deterministic reasoning engine of the PAEONIA Financial Agent.
//
// This engine is not a language model. It maps a small, explicitly bounded set
// of financial questions onto the same read-only tools the runtime exposes,
// then renders the tool output into the controlled answer format. It never
// invents a figure: every number it prints comes from a tool result or the
// assembled context, and anything it cannot answer is reported as such instead
// of being guessed. It sits behind the same `AgentReasoningEngine` seam as a
// later model, so installing the model means replacing this engine, not the
// runtime.
import type { PublicDashboardMonth } from '../types.js'
import type { AgentAnswer, AgentChart, AgentMetric, AgentTable } from './answers.js'
import type {
  AgentLocale,
  AgentReasoningEngine,
  AgentToolCall,
  AgentToolResult,
  AgentTurn,
  AgentTurnRequest,
  ReasoningAvailability,
} from './agent.js'
import type { FinancialContext } from './context.js'
import type {
  BalanceHistoryResult,
  CashflowResult,
  CategoryBreakdownResult,
  TransactionsResult,
} from './financial-tools.js'

// The model name reported for the rule-based engine. It is deliberately not a
// language-model name, so the interface never claims a model that is not there.
export const RULES_MODEL = 'paeonia-rules-1'

const DEFAULT_MONTHS = 6
const MIN_MONTHS = 1
const MAX_MONTHS = 24
const MAX_TRANSACTION_ROWS = 10
const MAX_CATEGORY_ROWS = 8
const MAX_CHART_POINTS = 12

// --- helpers -----------------------------------------------------------------

function clampMonths(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MONTHS
  return Math.min(Math.max(Math.round(value), MIN_MONTHS), MAX_MONTHS)
}

// Parses a decimal amount into integer cents so several amounts can be added
// without floating point drift. An unparsable value counts as zero.
function parseCents(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!match) return 0n
  const [, sign, whole = '0', fraction = ''] = match
  const cents = BigInt(`${whole}${fraction.padEnd(2, '0').slice(0, 2)}`)
  return sign === '-' ? -cents : cents
}

function centsToAmount(cents: bigint): string {
  const negative = cents < 0n
  const absolute = negative ? -cents : cents
  const whole = absolute / 100n
  const fraction = absolute % 100n
  return `${negative ? '-' : ''}${whole}.${fraction.toString().padStart(2, '0')}`
}

function sumAmounts(values: readonly string[]): string {
  return centsToAmount(values.reduce((total, value) => total + parseCents(value), 0n))
}

// A locale-aware amount for text, metrics and table cells.
function formatAmount(value: string, locale: AgentLocale): string {
  const number = Number(value)
  if (!Number.isFinite(number)) return value
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number)
}

// A plain two-decimal amount for chart points. The chart parses every point
// value with `Number`, so it must not carry a thousands separator or a unit.
function decimalValue(value: string): string {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(2) : '0'
}

function monthLabel(month: string, locale: AgentLocale): string {
  const date = new Date(`${month}-01T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return month
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function dateLabel(value: string, locale: AgentLocale): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
}

// --- copy --------------------------------------------------------------------

interface EngineCopy {
  noAccounts: string
  balanceSummary: (count: number, amount: string, currency: string) => string
  balanceMultiCurrency: (count: number) => string
  totalBalance: string
  accountColumn: string
  currencyColumn: string
  balanceColumn: string
  amountColumn: string
  countColumn: string
  expensesSummary: (months: number, amount: string, currency: string) => string
  expensesLabel: string
  expensesChartTitle: string
  expensesSeries: string
  incomeSummary: (months: number, amount: string, currency: string) => string
  incomeLabel: string
  incomeChartTitle: string
  incomeSeries: string
  cashflowSummary: (months: number) => string
  netLabel: string
  cashflowChartTitle: string
  categoriesSummary: (months: number, category: string, amount: string, currency: string) => string
  categoriesEmpty: string
  categoryColumn: string
  categoriesSeries: string
  categoriesChartTitle: string
  topCategoryLabel: string
  uncategorized: string
  transactionsSummary: (shown: number, total: number) => string
  transactionsEmpty: string
  dateColumn: string
  descriptionColumn: string
  noDescription: string
  balanceHistorySummary: (months: number) => string
  balanceSeries: string
  balanceChartTitle: string
  balanceHistoryEmpty: string
  searchSummary: (count: number, query: string) => string
  searchEmpty: (query: string) => string
  insufficientData: string
  helpIntro: string
  helpExamples: readonly string[]
}

function periodPhraseDe(months: number): string {
  return months === 1 ? 'Im letzten Monat' : `In den letzten ${months} Monaten`
}

function periodPhraseEn(months: number): string {
  return months === 1 ? 'In the last month' : `In the last ${months} months`
}

const GERMAN: EngineCopy = {
  noAccounts: 'Es sind noch keine Konten hinterlegt.',
  balanceSummary: (count, amount, currency) =>
    `Du verfügst über ${count} ${count === 1 ? 'Konto' : 'Konten'} mit einem Gesamtsaldo von ${amount} ${currency}.`,
  balanceMultiCurrency: (count) =>
    `Du verfügst über ${count} ${count === 1 ? 'Konto' : 'Konten'}. Die Salden verteilen sich auf mehrere Währungen.`,
  totalBalance: 'Gesamtsaldo',
  accountColumn: 'Konto',
  currencyColumn: 'Währung',
  balanceColumn: 'Saldo',
  amountColumn: 'Betrag',
  countColumn: 'Buchungen',
  expensesSummary: (months, amount, currency) =>
    `${periodPhraseDe(months)} hast du ${amount} ${currency} ausgegeben.`,
  expensesLabel: 'Ausgaben',
  expensesChartTitle: 'Ausgaben pro Monat',
  expensesSeries: 'Ausgaben',
  incomeSummary: (months, amount, currency) =>
    `${periodPhraseDe(months)} sind ${amount} ${currency} eingegangen.`,
  incomeLabel: 'Einnahmen',
  incomeChartTitle: 'Einnahmen pro Monat',
  incomeSeries: 'Einnahmen',
  cashflowSummary: (months) => `${periodPhraseDe(months)} sah dein Cashflow so aus:`,
  netLabel: 'Überschuss',
  cashflowChartTitle: 'Cashflow pro Monat',
  categoriesSummary: (months, category, amount, currency) =>
    `${periodPhraseDe(months)} war ${category} mit ${amount} ${currency} deine größte Ausgabenkategorie.`,
  categoriesEmpty: 'Ich habe in diesem Zeitraum keine Ausgabenkategorien gefunden.',
  categoryColumn: 'Kategorie',
  categoriesSeries: 'Ausgaben',
  categoriesChartTitle: 'Top-Kategorien',
  topCategoryLabel: 'Größte Kategorie',
  uncategorized: 'Ohne Kategorie',
  transactionsSummary: (shown, total) =>
    shown >= total
      ? `Das sind deine letzten ${shown} Buchungen.`
      : `Hier sind die letzten ${shown} von ${total} Buchungen.`,
  transactionsEmpty: 'Ich habe keine Buchungen gefunden.',
  dateColumn: 'Datum',
  descriptionColumn: 'Beschreibung',
  noDescription: 'Ohne Beschreibung',
  balanceHistorySummary: (months) =>
    months === 1
      ? 'So hat sich dein Saldo im letzten Monat entwickelt.'
      : `So hat sich dein Saldo über die letzten ${months} Monate entwickelt.`,
  balanceSeries: 'Saldo',
  balanceChartTitle: 'Saldo-Verlauf',
  balanceHistoryEmpty: 'Ich habe keinen Saldo-Verlauf gefunden.',
  searchSummary: (count, query) =>
    `Ich habe ${count} ${count === 1 ? 'Buchung' : 'Buchungen'} zu „${query}“ gefunden.`,
  searchEmpty: (query) => `Ich habe keine Buchung zu „${query}“ gefunden.`,
  insufficientData: 'Dazu liegen mir gerade keine Daten vor.',
  helpIntro:
    'Ich bin der PAEONIA Financial Agent und beantworte Fragen zu deinen eigenen ' +
    'Finanzdaten – jeder Wert stammt direkt aus deinen Konten und Buchungen. ' +
    'Frag mich zum Beispiel:',
  helpExamples: [
    'Wie hoch ist mein Kontostand?',
    'Wie viel habe ich in den letzten 6 Monaten ausgegeben?',
    'Wie sah mein Cashflow aus?',
    'Wofür gebe ich am meisten aus?',
    'Suche nach Amazon',
    'Wie hat sich mein Saldo entwickelt?',
  ],
}

const ENGLISH: EngineCopy = {
  noAccounts: 'There are no accounts yet.',
  balanceSummary: (count, amount, currency) =>
    `You have ${count} ${count === 1 ? 'account' : 'accounts'} with a total balance of ${amount} ${currency}.`,
  balanceMultiCurrency: (count) =>
    `You have ${count} ${count === 1 ? 'account' : 'accounts'}. The balances are spread across several currencies.`,
  totalBalance: 'Total balance',
  accountColumn: 'Account',
  currencyColumn: 'Currency',
  balanceColumn: 'Balance',
  amountColumn: 'Amount',
  countColumn: 'Entries',
  expensesSummary: (months, amount, currency) =>
    `${periodPhraseEn(months)} you spent ${amount} ${currency}.`,
  expensesLabel: 'Expenses',
  expensesChartTitle: 'Expenses per month',
  expensesSeries: 'Expenses',
  incomeSummary: (months, amount, currency) =>
    `${periodPhraseEn(months)} you received ${amount} ${currency}.`,
  incomeLabel: 'Income',
  incomeChartTitle: 'Income per month',
  incomeSeries: 'Income',
  cashflowSummary: (months) => `${periodPhraseEn(months)} your cash flow looked like this:`,
  netLabel: 'Net',
  cashflowChartTitle: 'Cash flow per month',
  categoriesSummary: (months, category, amount, currency) =>
    `${periodPhraseEn(months)} your largest expense category was ${category} with ${amount} ${currency}.`,
  categoriesEmpty: 'I found no expense categories in this period.',
  categoryColumn: 'Category',
  categoriesSeries: 'Expenses',
  categoriesChartTitle: 'Top categories',
  topCategoryLabel: 'Largest category',
  uncategorized: 'Uncategorised',
  transactionsSummary: (shown, total) =>
    shown >= total
      ? `These are your last ${shown} transactions.`
      : `Here are the last ${shown} of ${total} transactions.`,
  transactionsEmpty: 'I found no transactions.',
  dateColumn: 'Date',
  descriptionColumn: 'Description',
  noDescription: 'No description',
  balanceHistorySummary: (months) =>
    months === 1
      ? 'This is how your balance developed in the last month.'
      : `This is how your balance developed over the last ${months} months.`,
  balanceSeries: 'Balance',
  balanceChartTitle: 'Balance over time',
  balanceHistoryEmpty: 'I found no balance history.',
  searchSummary: (count, query) =>
    `I found ${count} ${count === 1 ? 'transaction' : 'transactions'} for “${query}”.`,
  searchEmpty: (query) => `I found no transaction for “${query}”.`,
  insufficientData: 'I do not have any data for that right now.',
  helpIntro:
    'I am the PAEONIA Financial Agent and I answer questions about your own ' +
    'financial data – every figure comes straight from your accounts and ' +
    'bookings. For example, ask me:',
  helpExamples: [
    'What is my balance?',
    'How much did I spend in the last 6 months?',
    'How was my cash flow?',
    'What do I spend the most on?',
    'Search for Amazon',
    'How did my balance develop?',
  ],
}

const COPY: Record<AgentLocale, EngineCopy> = { de: GERMAN, en: ENGLISH }

// --- intent, period and query detection --------------------------------------

type Intent =
  | 'balance'
  | 'income'
  | 'expenses'
  | 'cashflow'
  | 'categories'
  | 'transactions'
  | 'balanceHistory'
  | 'search'
  | 'help'

function hasAny(text: string, needles: readonly string[]): boolean {
  return needles.some((needle) => text.includes(needle))
}

// Pulls the searched term out of a search question. The transactions search is
// a substring match over description, counterparty and category, so only the
// term itself is kept and the surrounding words are stripped.
function extractSearchQuery(message: string): string | null {
  const cleaned = message.replace(/[?!.]+$/g, '').trim()
  const preposition = /\b(?:nach|for|about|zu|ueber|über|mit|with|von|from)\b\s+(.+)$/i.exec(
    cleaned,
  )
  let term = preposition?.[1] ?? cleaned
  if (!preposition) {
    term = term.replace(/\b(?:kannst du|can you|zeige mir|show me|bitte)\b/gi, ' ')
  }
  term = term
    .replace(/\b(?:suche|such|sucht|finde|find|search)\b/gi, ' ')
    .replace(
      /\b(?:transaktionen|transaktion|buchungen|buchung|umsätze|umsaetze|umsatz|transactions|transaction|entries|entry)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim()
  return term.length > 0 ? term : null
}

function detectIntent(message: string): { intent: Intent; query: string | null } {
  // Keywords of both languages are matched, so a question is understood no
  // matter which language the interface currently shows.
  const text = ` ${message.toLowerCase()} `

  const searchQuery = extractSearchQuery(message)
  if (
    searchQuery !== null &&
    hasAny(text, [' suche ', ' such ', ' sucht ', ' finde ', ' find ', ' search '])
  ) {
    return { intent: 'search', query: searchQuery }
  }
  if (hasAny(text, ['kategorie', 'category', 'wofuer', 'wofür', 'womit ', 'breakdown'])) {
    return { intent: 'categories', query: null }
  }
  if (hasAny(text, ['verlauf', 'entwicklung', 'trend', 'history', 'over time', 'über die zeit', 'ueber die zeit'])) {
    return { intent: 'balanceHistory', query: null }
  }
  if (hasAny(text, ['einnahme', 'income', 'verdient', 'earned', 'gehalt', 'salary', 'eingegangen'])) {
    return { intent: 'income', query: null }
  }
  if (hasAny(text, ['ausgabe', 'ausgaben', 'expense', 'spending', 'ausgegeben', 'spent', 'kosten'])) {
    return { intent: 'expenses', query: null }
  }
  if (hasAny(text, ['cashflow', 'cash flow', 'überschuss', 'ueberschuss', 'ersparnis', 'savings', 'gespart'])) {
    return { intent: 'cashflow', query: null }
  }
  if (hasAny(text, ['transaktion', 'buchung', 'umsatz', 'umsaetze', 'umsätze', 'transaction', 'entry'])) {
    return { intent: 'transactions', query: null }
  }
  if (
    hasAny(text, [
      'kontostand',
      'saldo',
      'guthaben',
      'balance',
      'wie viel geld',
      'wieviel geld',
      'how much money',
      'konto',
      'konten',
      'account',
      'money',
    ])
  ) {
    return { intent: 'balance', query: null }
  }
  return { intent: 'help', query: null }
}

function parseMonths(message: string): number | null {
  const text = message.toLowerCase()
  const months = /(\d{1,2})\s*(?:monat|monate|month|months)/.exec(text)
  if (months?.[1] !== undefined) return clampMonths(Number(months[1]))
  const years = /(\d{1,2})\s*(?:jahr|jahre|year|years)/.exec(text)
  if (years?.[1] !== undefined) return clampMonths(Number(years[1]) * 12)
  if (/\b(?:letzten|letzte|last)\s+monat\b/.test(text)) return 1
  if (/\b(?:dieses|diesem|letztes|letzten|letzte|this|last)\s+jahr\b/.test(text)) return 12
  if (/\b(?:this|last)\s+year\b/.test(text)) return 12
  return null
}

interface Plan {
  intent: Intent
  months: number
  // Whether the message named a period explicitly.
  periodExplicit: boolean
  query: string | null
}

function buildPlan(message: string, context: FinancialContext): Plan {
  const detection = detectIntent(message)
  const parsed = parseMonths(message)
  return {
    intent: detection.intent,
    months: parsed ?? context.period?.months ?? DEFAULT_MONTHS,
    periodExplicit: parsed !== null,
    query: detection.query,
  }
}

// --- tool planning -----------------------------------------------------------

// Decides which extra tools a question needs. On the first step (no results
// yet) a section the context does not already carry is fetched; the answer is
// then rendered on the next step from the results.
function plannedToolCalls(
  plan: Plan,
  context: FinancialContext,
  results: readonly AgentToolResult[],
): AgentToolCall[] {
  if (results.length > 0) return []

  switch (plan.intent) {
    case 'categories':
      return [{ name: 'getCategoryBreakdown', input: { months: plan.months } }]
    case 'balanceHistory':
      return [{ name: 'getBalanceHistory', input: { months: plan.months } }]
    case 'search':
      return plan.query === null
        ? []
        : [{ name: 'searchTransactions', input: { query: plan.query, limit: MAX_TRANSACTION_ROWS } }]
    case 'expenses':
    case 'income':
    case 'cashflow':
      return plan.periodExplicit && plan.months !== (context.period?.months ?? DEFAULT_MONTHS)
        ? [{ name: 'getCashflow', input: { months: plan.months } }]
        : []
    default:
      return []
  }
}

// --- rendering ---------------------------------------------------------------

interface NormalizedCashflow {
  currency: string
  totalIncome: string
  totalExpenses: string
  net: string
  monthly: PublicDashboardMonth[]
}

function resultOf<T>(results: readonly AgentToolResult[], name: string): T | null {
  for (const entry of results) {
    if (entry.name === name) return entry.output as T
  }
  return null
}

function cashflowData(
  context: FinancialContext,
  results: readonly AgentToolResult[],
): NormalizedCashflow | null {
  const fromTool = resultOf<CashflowResult>(results, 'getCashflow')
  if (fromTool !== null) {
    return {
      currency: fromTool.currency,
      totalIncome: fromTool.totalIncome,
      totalExpenses: fromTool.totalExpenses,
      net: fromTool.net,
      monthly: fromTool.monthly,
    }
  }
  if (context.cashflow !== null && context.period !== null) {
    return {
      currency: context.period.currency,
      totalIncome: context.cashflow.totalIncome,
      totalExpenses: context.cashflow.totalExpenses,
      net: context.cashflow.net,
      monthly: context.cashflow.monthly,
    }
  }
  return null
}

function categoryLabel(category: string, copy: EngineCopy): string {
  return category.trim().length === 0 ? copy.uncategorized : category
}

function renderBalance(locale: AgentLocale, context: FinancialContext): AgentAnswer {
  const copy = COPY[locale]
  const balances = context.balances ?? []
  if (balances.length === 0) {
    return { text: copy.noAccounts }
  }

  // Amounts of different currencies are never added together, so the totals are
  // grouped by currency.
  const groups = new Map<string, string[]>()
  for (const entry of balances) {
    const list = groups.get(entry.currency)
    if (list === undefined) groups.set(entry.currency, [entry.balance])
    else list.push(entry.balance)
  }

  const metrics: AgentMetric[] = [...groups.entries()].map(([currency, values]) => ({
    label: copy.totalBalance,
    value: formatAmount(sumAmounts(values), locale),
    unit: currency,
  }))
  const table: AgentTable = {
    columns: [copy.accountColumn, copy.currencyColumn, copy.balanceColumn],
    rows: balances.map((entry) => [
      entry.name,
      entry.currency,
      formatAmount(entry.balance, locale),
    ]),
  }

  const currencies = [...groups.keys()]
  const primary = currencies[0]
  const text =
    currencies.length === 1 && primary !== undefined
      ? copy.balanceSummary(
          balances.length,
          formatAmount(sumAmounts(groups.get(primary) ?? []), locale),
          primary,
        )
      : copy.balanceMultiCurrency(balances.length)

  return { text, metrics, table }
}

function renderExpenses(
  locale: AgentLocale,
  plan: Plan,
  request: AgentTurnRequest,
): AgentAnswer {
  const copy = COPY[locale]
  const data = cashflowData(request.context, request.toolResults)
  if (data === null) return { text: copy.insufficientData }

  const monthly = data.monthly.slice(-MAX_CHART_POINTS)
  const chart: AgentChart = {
    type: 'bar',
    title: copy.expensesChartTitle,
    series: [
      {
        name: copy.expensesSeries,
        points: monthly.map((month) => ({
          label: monthLabel(month.month, locale),
          value: decimalValue(month.expenses),
        })),
      },
    ],
  }
  return {
    text: copy.expensesSummary(plan.months, formatAmount(data.totalExpenses, locale), data.currency),
    metrics: [
      { label: copy.expensesLabel, value: formatAmount(data.totalExpenses, locale), unit: data.currency },
    ],
    chart,
  }
}

function renderIncome(locale: AgentLocale, plan: Plan, request: AgentTurnRequest): AgentAnswer {
  const copy = COPY[locale]
  const data = cashflowData(request.context, request.toolResults)
  if (data === null) return { text: copy.insufficientData }

  const monthly = data.monthly.slice(-MAX_CHART_POINTS)
  const chart: AgentChart = {
    type: 'bar',
    title: copy.incomeChartTitle,
    series: [
      {
        name: copy.incomeSeries,
        points: monthly.map((month) => ({
          label: monthLabel(month.month, locale),
          value: decimalValue(month.income),
        })),
      },
    ],
  }
  return {
    text: copy.incomeSummary(plan.months, formatAmount(data.totalIncome, locale), data.currency),
    metrics: [
      { label: copy.incomeLabel, value: formatAmount(data.totalIncome, locale), unit: data.currency },
    ],
    chart,
  }
}

function renderCashflow(locale: AgentLocale, plan: Plan, request: AgentTurnRequest): AgentAnswer {
  const copy = COPY[locale]
  const data = cashflowData(request.context, request.toolResults)
  if (data === null) return { text: copy.insufficientData }

  const monthly = data.monthly.slice(-MAX_CHART_POINTS)
  const labels = monthly.map((month) => monthLabel(month.month, locale))
  const chart: AgentChart = {
    type: 'bar',
    title: copy.cashflowChartTitle,
    series: [
      {
        name: copy.incomeSeries,
        points: monthly.map((month, index) => ({
          label: labels[index] ?? month.month,
          value: decimalValue(month.income),
        })),
      },
      {
        name: copy.expensesSeries,
        points: monthly.map((month, index) => ({
          label: labels[index] ?? month.month,
          value: decimalValue(month.expenses),
        })),
      },
    ],
  }
  return {
    text: copy.cashflowSummary(plan.months),
    metrics: [
      { label: copy.incomeLabel, value: formatAmount(data.totalIncome, locale), unit: data.currency },
      { label: copy.expensesLabel, value: formatAmount(data.totalExpenses, locale), unit: data.currency },
      { label: copy.netLabel, value: formatAmount(data.net, locale), unit: data.currency },
    ],
    chart,
  }
}

function renderCategories(locale: AgentLocale, plan: Plan, request: AgentTurnRequest): AgentAnswer {
  const copy = COPY[locale]
  const result = resultOf<CategoryBreakdownResult>(request.toolResults, 'getCategoryBreakdown')
  const categories = result?.categories ?? request.context.categories
  const currency = result?.currency ?? request.context.period?.currency ?? 'EUR'
  if (categories === null || categories.length === 0) {
    return { text: copy.categoriesEmpty }
  }

  const top = categories[0]
  if (top === undefined) return { text: copy.categoriesEmpty }

  const rows = categories.slice(0, MAX_CATEGORY_ROWS)
  const table: AgentTable = {
    columns: [copy.categoryColumn, copy.amountColumn, copy.countColumn],
    rows: rows.map((entry) => [
      categoryLabel(entry.category, copy),
      formatAmount(entry.total, locale),
      String(entry.count),
    ]),
  }
  const chart: AgentChart = {
    type: 'bar',
    title: copy.categoriesChartTitle,
    series: [
      {
        name: copy.categoriesSeries,
        points: rows.map((entry) => ({
          label: categoryLabel(entry.category, copy),
          value: decimalValue(entry.total),
        })),
      },
    ],
  }
  return {
    text: copy.categoriesSummary(
      plan.months,
      categoryLabel(top.category, copy),
      formatAmount(top.total, locale),
      currency,
    ),
    metrics: [
      { label: copy.topCategoryLabel, value: formatAmount(top.total, locale), unit: currency },
    ],
    table,
    chart,
  }
}

function renderTransactions(locale: AgentLocale, context: FinancialContext): AgentAnswer {
  const copy = COPY[locale]
  const data = context.recentTransactions
  if (data === null || data.transactions.length === 0) {
    return { text: copy.transactionsEmpty }
  }

  const table: AgentTable = {
    columns: [copy.dateColumn, copy.descriptionColumn, copy.amountColumn],
    rows: data.transactions.slice(0, MAX_TRANSACTION_ROWS).map((entry) => [
      dateLabel(entry.bookedAt, locale),
      entry.description ?? entry.counterparty ?? copy.noDescription,
      formatAmount(entry.amount, locale),
    ]),
  }
  return { text: copy.transactionsSummary(table.rows.length, data.total), table }
}

function renderBalanceHistory(
  locale: AgentLocale,
  plan: Plan,
  request: AgentTurnRequest,
): AgentAnswer {
  const copy = COPY[locale]
  const result = resultOf<BalanceHistoryResult>(request.toolResults, 'getBalanceHistory')
  const points = result?.points ?? request.context.balanceHistory
  const currency = result?.currency ?? request.context.period?.currency ?? 'EUR'
  if (points === null || points.length === 0) {
    return { text: copy.balanceHistoryEmpty }
  }

  const chart: AgentChart = {
    type: 'line',
    title: copy.balanceChartTitle,
    series: [
      {
        name: copy.balanceSeries,
        points: points.map((point) => ({
          label: monthLabel(point.month, locale),
          value: decimalValue(point.balance),
        })),
      },
    ],
  }
  const last = points[points.length - 1]
  return {
    text: copy.balanceHistorySummary(plan.months),
    metrics:
      last === undefined
        ? undefined
        : [{ label: copy.balanceSeries, value: formatAmount(last.balance, locale), unit: currency }],
    chart,
  }
}

function renderSearch(locale: AgentLocale, plan: Plan, request: AgentTurnRequest): AgentAnswer {
  const copy = COPY[locale]
  const query = plan.query ?? ''
  const result = resultOf<TransactionsResult>(request.toolResults, 'searchTransactions')
  if (result === null || result.transactions.length === 0) {
    return { text: copy.searchEmpty(query) }
  }

  const table: AgentTable = {
    columns: [copy.dateColumn, copy.descriptionColumn, copy.amountColumn],
    rows: result.transactions.slice(0, MAX_TRANSACTION_ROWS).map((entry) => [
      dateLabel(entry.bookedAt, locale),
      entry.description ?? entry.counterparty ?? copy.noDescription,
      formatAmount(entry.amount, locale),
    ]),
  }
  return { text: copy.searchSummary(table.rows.length, query), table }
}

function renderHelp(locale: AgentLocale): AgentAnswer {
  const copy = COPY[locale]
  const text = [copy.helpIntro, ...copy.helpExamples.map((example) => `• ${example}`)].join('\n')
  return { text }
}

function renderAnswer(plan: Plan, request: AgentTurnRequest, locale: AgentLocale): AgentAnswer {
  switch (plan.intent) {
    case 'balance':
      return renderBalance(locale, request.context)
    case 'expenses':
      return renderExpenses(locale, plan, request)
    case 'income':
      return renderIncome(locale, plan, request)
    case 'cashflow':
      return renderCashflow(locale, plan, request)
    case 'categories':
      return renderCategories(locale, plan, request)
    case 'transactions':
      return renderTransactions(locale, request.context)
    case 'balanceHistory':
      return renderBalanceHistory(locale, plan, request)
    case 'search':
      return renderSearch(locale, plan, request)
    case 'help':
      return renderHelp(locale)
  }
}

// --- engine ------------------------------------------------------------------

// The default engine: deterministic, read-only and honest about its limits. It
// answers the questions it can answer from the tool output and says so when a
// question is outside its small catalogue instead of guessing.
export class DeterministicReasoningEngine implements AgentReasoningEngine {
  availability(): ReasoningAvailability {
    return { available: true, model: RULES_MODEL }
  }

  respond(request: AgentTurnRequest): Promise<AgentTurn> {
    const plan = buildPlan(request.message, request.context)
    const toolCalls = plannedToolCalls(plan, request.context, request.toolResults)
    if (toolCalls.length > 0) {
      return Promise.resolve({ toolCalls, answer: null })
    }
    return Promise.resolve({ toolCalls: [], answer: renderAnswer(plan, request, request.locale) })
  }
}
