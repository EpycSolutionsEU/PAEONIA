// The read-only financial tools of the PAEONIA Financial Intelligence.
//
// Every tool reuses an existing backend service, keeps the calling user in
// scope and returns a trimmed payload. Aggregations (income, expenses, cash
// flow, categories, balance history) are the same deterministic figures the
// dashboard already computes, so the agent and the UI always agree. Nothing
// here writes data or invents a value.
import { getAccount, listAccounts } from '../accounts/service.js'
import { getDashboardSummary } from '../dashboard/service.js'
import { getTransaction, listTransactions } from '../transactions/service.js'
import { NotFoundError } from '../common/errors.js'
import type {
  AccountSource,
  AccountType,
  PublicAccount,
  PublicDashboardBalancePoint,
  PublicDashboardCategory,
  PublicDashboardMonth,
  PublicDashboardPeriod,
  PublicRecurringPayment,
  PublicTransaction,
} from '../types.js'
import {
  asToolInput,
  readOptionalBoolean,
  readOptionalDate,
  readOptionalInteger,
  readOptionalString,
  readRequiredString,
  ToolRegistry,
  type FinancialTool,
} from './tools.js'

const DEFAULT_MONTHS = 6
const MAX_MONTHS = 24
const DEFAULT_TRANSACTION_LIMIT = 10
const MAX_TRANSACTION_LIMIT = 100

// An empty input, used by the tools that take no arguments.
type NoInput = Record<string, never>

// --- output shapes -----------------------------------------------------------

// A trimmed account. Master data that is not needed to answer financial
// questions stays out of the agent's reach.
export interface ToolAccountSummary {
  id: string
  name: string
  type: AccountType
  source: AccountSource
  currency: string
  openingBalance: string
  balance: string
  institutionName: string | null
  archived: boolean
}

export interface ToolAccountBalance {
  id: string
  name: string
  currency: string
  balance: string
}

export interface ToolTransactionSummary {
  id: string
  accountId: string
  bookedAt: string
  amount: string
  currency: string | null
  description: string | null
  counterparty: string | null
  category: string | null
  source: string
}

export interface TransactionsResult {
  transactions: ToolTransactionSummary[]
  total: number
}

export interface IncomeOverviewResult {
  period: PublicDashboardPeriod
  currency: string
  totalIncome: string
  monthly: { month: string; income: string }[]
}

export interface ExpenseOverviewResult {
  period: PublicDashboardPeriod
  currency: string
  totalExpenses: string
  monthly: { month: string; expenses: string }[]
}

export interface CashflowResult {
  period: PublicDashboardPeriod
  currency: string
  totalIncome: string
  totalExpenses: string
  net: string
  monthly: PublicDashboardMonth[]
}

export interface BalanceHistoryResult {
  period: PublicDashboardPeriod
  currency: string
  points: PublicDashboardBalancePoint[]
}

export interface CategoryBreakdownResult {
  period: PublicDashboardPeriod
  currency: string
  categories: PublicDashboardCategory[]
}

export interface FinancialOverviewResult {
  period: PublicDashboardPeriod
  currency: string
  totals: { income: string; expenses: string; net: string }
  accountCount: number
  activeAccountCount: number
  currentBalance: string | null
  categories: PublicDashboardCategory[]
  recurring: PublicRecurringPayment[]
}

// --- mappers -----------------------------------------------------------------

function toToolAccount(account: PublicAccount): ToolAccountSummary {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    source: account.source,
    currency: account.currency,
    openingBalance: account.openingBalance,
    balance: account.balance,
    institutionName: account.institutionName,
    archived: account.archived,
  }
}

function toToolTransaction(transaction: PublicTransaction): ToolTransactionSummary {
  return {
    id: transaction.id,
    accountId: transaction.accountId,
    bookedAt: transaction.bookedAt,
    amount: transaction.amount,
    currency: transaction.currency,
    description: transaction.description,
    counterparty: transaction.counterparty,
    category: transaction.category,
    source: transaction.source,
  }
}

// --- shared input readers ----------------------------------------------------

function readMonths(record: Record<string, unknown>): number {
  return readOptionalInteger(record, 'months', { min: 1, max: MAX_MONTHS }) ?? DEFAULT_MONTHS
}

function readLimit(record: Record<string, unknown>): number {
  return (
    readOptionalInteger(record, 'limit', { min: 1, max: MAX_TRANSACTION_LIMIT }) ??
    DEFAULT_TRANSACTION_LIMIT
  )
}

// --- tools -------------------------------------------------------------------

export const getAccountsTool: FinancialTool<{ includeArchived: boolean }, { accounts: ToolAccountSummary[] }> = {
  descriptor: {
    name: 'getAccounts',
    description:
      'List the accounts of the requesting user together with their derived balance and currency.',
    input: {
      includeArchived: {
        type: 'boolean',
        description: 'Include archived accounts as well. Defaults to false.',
        required: false,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { includeArchived: readOptionalBoolean(record, 'includeArchived') ?? false }
  },
  async run(context, input) {
    const accounts = await listAccounts(context.db, context.userId)
    const visible = input.includeArchived
      ? accounts
      : accounts.filter((account) => !account.archived)
    return { accounts: visible.map(toToolAccount) }
  },
}

export const getAccountDetailsTool: FinancialTool<{ accountId: string }, { account: ToolAccountSummary }> = {
  descriptor: {
    name: 'getAccountDetails',
    description: 'Read a single account of the requesting user by its id.',
    input: {
      accountId: { type: 'string', description: 'The id of the account.', required: true },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { accountId: readRequiredString(record, 'accountId', 64) }
  },
  async run(context, input) {
    const account = await getAccount(context.db, context.userId, input.accountId)
    if (account === null) {
      throw new NotFoundError('The account was not found.')
    }
    return { account: toToolAccount(account) }
  },
}

export const getAccountBalancesTool: FinancialTool<NoInput, { accounts: ToolAccountBalance[] }> = {
  descriptor: {
    name: 'getAccountBalances',
    description:
      'List the derived balance of every account of the requesting user. Amounts of different currencies are never added together.',
    input: {},
  },
  parse() {
    return {}
  },
  async run(context) {
    const accounts = await listAccounts(context.db, context.userId)
    return {
      accounts: accounts.map((account) => ({
        id: account.id,
        name: account.name,
        currency: account.currency,
        balance: account.balance,
      })),
    }
  },
}

export const getRecentTransactionsTool: FinancialTool<{ limit: number; accountId?: string }, TransactionsResult> = {
  descriptor: {
    name: 'getRecentTransactions',
    description: 'List the most recent transactions of the requesting user, newest first.',
    input: {
      limit: {
        type: 'integer',
        description: 'Maximum number of transactions. Defaults to 10.',
        required: false,
        minimum: 1,
        maximum: MAX_TRANSACTION_LIMIT,
      },
      accountId: {
        type: 'string',
        description: 'Restrict the list to a single account.',
        required: false,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return {
      limit: readLimit(record),
      accountId: readOptionalString(record, 'accountId', 64),
    }
  },
  async run(context, input) {
    const result = await listTransactions(context.db, context.userId, {
      sort: 'date_desc',
      limit: input.limit,
      offset: 0,
      accountId: input.accountId,
    })
    return { transactions: result.transactions.map(toToolTransaction), total: result.total }
  },
}

export const searchTransactionsTool: FinancialTool<
  { query: string; limit: number; accountId?: string; from?: string; to?: string },
  TransactionsResult
> = {
  descriptor: {
    name: 'searchTransactions',
    description:
      'Search the transactions of the requesting user by free text over description, counterparty and category.',
    input: {
      query: {
        type: 'string',
        description: 'The text to search for.',
        required: true,
      },
      limit: {
        type: 'integer',
        description: 'Maximum number of matches. Defaults to 10.',
        required: false,
        minimum: 1,
        maximum: MAX_TRANSACTION_LIMIT,
      },
      accountId: {
        type: 'string',
        description: 'Restrict the search to a single account.',
        required: false,
      },
      from: {
        type: 'string',
        description: 'Only bookings on or after this date (YYYY-MM-DD).',
        required: false,
      },
      to: {
        type: 'string',
        description: 'Only bookings on or before this date (YYYY-MM-DD).',
        required: false,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return {
      query: readRequiredString(record, 'query', 120),
      limit: readLimit(record),
      accountId: readOptionalString(record, 'accountId', 64),
      from: readOptionalDate(record, 'from'),
      to: readOptionalDate(record, 'to'),
    }
  },
  async run(context, input) {
    const result = await listTransactions(context.db, context.userId, {
      sort: 'date_desc',
      limit: input.limit,
      offset: 0,
      accountId: input.accountId,
      from: input.from,
      to: input.to,
      search: input.query,
    })
    return { transactions: result.transactions.map(toToolTransaction), total: result.total }
  },
}

export const getTransactionDetailsTool: FinancialTool<{ transactionId: string }, { transaction: ToolTransactionSummary }> = {
  descriptor: {
    name: 'getTransactionDetails',
    description: 'Read a single transaction of the requesting user by its id.',
    input: {
      transactionId: {
        type: 'string',
        description: 'The id of the transaction.',
        required: true,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { transactionId: readRequiredString(record, 'transactionId', 64) }
  },
  async run(context, input) {
    const transaction = await getTransaction(context.db, context.userId, input.transactionId)
    if (transaction === null) {
      throw new NotFoundError('The transaction was not found.')
    }
    return { transaction: toToolTransaction(transaction) }
  },
}

export const getIncomeOverviewTool: FinancialTool<{ months: number }, IncomeOverviewResult> = {
  descriptor: {
    name: 'getIncomeOverview',
    description: 'Income per month and in total over the given number of months.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const summary = await getDashboardSummary(context.db, context.userId, input.months, context.today)
    return {
      period: summary.period,
      currency: summary.currency,
      totalIncome: summary.totals.income,
      monthly: summary.monthly.map((month) => ({ month: month.month, income: month.income })),
    }
  },
}

export const getExpenseOverviewTool: FinancialTool<{ months: number }, ExpenseOverviewResult> = {
  descriptor: {
    name: 'getExpenseOverview',
    description: 'Expenses per month and in total over the given number of months.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const summary = await getDashboardSummary(context.db, context.userId, input.months, context.today)
    return {
      period: summary.period,
      currency: summary.currency,
      totalExpenses: summary.totals.expenses,
      monthly: summary.monthly.map((month) => ({ month: month.month, expenses: month.expenses })),
    }
  },
}

export const getCashflowTool: FinancialTool<{ months: number }, CashflowResult> = {
  descriptor: {
    name: 'getCashflow',
    description: 'Income, expenses and net cash flow per month and in total.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const summary = await getDashboardSummary(context.db, context.userId, input.months, context.today)
    return {
      period: summary.period,
      currency: summary.currency,
      totalIncome: summary.totals.income,
      totalExpenses: summary.totals.expenses,
      net: summary.totals.net,
      monthly: summary.monthly,
    }
  },
}

export const getBalanceHistoryTool: FinancialTool<{ months: number }, BalanceHistoryResult> = {
  descriptor: {
    name: 'getBalanceHistory',
    description: 'The balance at the end of every month of the period, derived from opening balances and bookings.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const summary = await getDashboardSummary(context.db, context.userId, input.months, context.today)
    return {
      period: summary.period,
      currency: summary.currency,
      points: summary.balance,
    }
  },
}

export const getCategoryBreakdownTool: FinancialTool<{ months: number }, CategoryBreakdownResult> = {
  descriptor: {
    name: 'getCategoryBreakdown',
    description: 'Expenses grouped by category over the period, largest first.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const summary = await getDashboardSummary(context.db, context.userId, input.months, context.today)
    return {
      period: summary.period,
      currency: summary.currency,
      categories: summary.categories,
    }
  },
}

export const getFinancialOverviewTool: FinancialTool<{ months: number }, FinancialOverviewResult> = {
  descriptor: {
    name: 'getFinancialOverview',
    description:
      'A compact overview: period totals, account counts, the current balance, the top expense categories and the recurring payments.',
    input: {
      months: {
        type: 'integer',
        description: 'Number of months to cover. Defaults to 6.',
        required: false,
        minimum: 1,
        maximum: MAX_MONTHS,
      },
    },
  },
  parse(input) {
    const record = asToolInput(input)
    return { months: readMonths(record) }
  },
  async run(context, input) {
    const [accounts, summary] = await Promise.all([
      listAccounts(context.db, context.userId),
      getDashboardSummary(context.db, context.userId, input.months, context.today),
    ])
    const latest = summary.balance[summary.balance.length - 1]
    return {
      period: summary.period,
      currency: summary.currency,
      totals: summary.totals,
      accountCount: accounts.length,
      activeAccountCount: accounts.filter((account) => !account.archived).length,
      currentBalance: latest?.balance ?? null,
      categories: summary.categories,
      recurring: summary.recurring,
    }
  },
}

// The full read-only tool set. The registry is the single place that knows all
// of them, so adding a tool later means adding it here.
export function createFinancialToolRegistry(): ToolRegistry {
  return new ToolRegistry([
    getAccountsTool,
    getAccountDetailsTool,
    getAccountBalancesTool,
    getRecentTransactionsTool,
    searchTransactionsTool,
    getTransactionDetailsTool,
    getIncomeOverviewTool,
    getExpenseOverviewTool,
    getCashflowTool,
    getBalanceHistoryTool,
    getCategoryBreakdownTool,
    getFinancialOverviewTool,
  ])
}
