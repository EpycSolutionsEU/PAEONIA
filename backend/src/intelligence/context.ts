// The Context Engine of the PAEONIA Financial Intelligence.
//
// The agent must never receive the whole of a user's financial history with
// every request. Instead it asks the Context Engine for exactly the sections it
// needs, and the engine assembles only those by calling the read-only tools.
// The result records which tools were used, so an answer can always name its
// data source. Nothing is cached and nothing is invented: every value is read
// back from a tool.
import type { Db } from '../common/db.js'
import type {
  PublicDashboardBalancePoint,
  PublicDashboardCategory,
  PublicDashboardMonth,
  PublicDashboardPeriod,
  PublicRecurringPayment,
} from '../types.js'
import {
  createFinancialToolRegistry,
  type FinancialOverviewResult,
  type ToolAccountBalance,
  type ToolAccountSummary,
  type TransactionsResult,
} from './financial-tools.js'
import { ToolRegistry, type ToolContext } from './tools.js'

// The context sections the agent may request. Each one maps onto exactly one
// tool, so a section can never pull in more data than its tool returns.
export type ContextSection =
  | 'accounts'
  | 'balances'
  | 'recentTransactions'
  | 'cashflow'
  | 'categories'
  | 'balanceHistory'
  | 'recurring'

export const CONTEXT_SECTIONS: readonly ContextSection[] = [
  'accounts',
  'balances',
  'recentTransactions',
  'cashflow',
  'categories',
  'balanceHistory',
  'recurring',
]

// A broad but still bounded default: who the user is (accounts, balances) and
// how their money moved (cash flow).
const DEFAULT_SECTIONS: readonly ContextSection[] = [
  'accounts',
  'balances',
  'cashflow',
  'recentTransactions',
]

export interface ContextRequest {
  // Which sections to build. Defaults to the overview set above.
  sections?: readonly ContextSection[]
  // Period for the aggregations, clamped by the tools.
  months?: number
  // How many recent transactions to include.
  transactionLimit?: number
  // Restrict the recent transactions to a single account.
  accountId?: string
}

export interface ContextPeriod {
  from: string
  to: string
  months: number
  currency: string
}

export interface ContextCashflow {
  totalIncome: string
  totalExpenses: string
  net: string
  monthly: PublicDashboardMonth[]
}

export interface FinancialContext {
  generatedAt: string
  // The tools that produced this context, in call order.
  sources: string[]
  period: ContextPeriod | null
  accounts: ToolAccountSummary[] | null
  balances: ToolAccountBalance[] | null
  recentTransactions: TransactionsResult | null
  cashflow: ContextCashflow | null
  categories: PublicDashboardCategory[] | null
  balanceHistory: PublicDashboardBalancePoint[] | null
  recurring: PublicRecurringPayment[] | null
}

// Turns a tool's period plus its currency into the single context period.
function toContextPeriod(period: PublicDashboardPeriod, currency: string): ContextPeriod {
  return { from: period.from, to: period.to, months: period.months, currency }
}

export class ContextEngine {
  constructor(
    private readonly registry: ToolRegistry = createFinancialToolRegistry(),
    private readonly today: () => Date = () => new Date(),
  ) {}

  async build(db: Db, userId: string, request: ContextRequest = {}): Promise<FinancialContext> {
    const context: ToolContext = { db, userId, today: this.today() }
    const sections = new Set<ContextSection>(request.sections ?? DEFAULT_SECTIONS)

    const result: FinancialContext = {
      generatedAt: context.today.toISOString(),
      sources: [],
      period: null,
      accounts: null,
      balances: null,
      recentTransactions: null,
      cashflow: null,
      categories: null,
      balanceHistory: null,
      recurring: null,
    }

    // Runs a tool, records it as a data source and returns its output.
    const run = async <Output>(name: string, input: unknown): Promise<Output> => {
      const output = await this.registry.execute<Output>(context, name, input)
      result.sources.push(name)
      return output
    }

    if (sections.has('accounts')) {
      const data = await run<{ accounts: ToolAccountSummary[] }>('getAccounts', {})
      result.accounts = data.accounts
    }

    if (sections.has('balances')) {
      const data = await run<{ accounts: ToolAccountBalance[] }>('getAccountBalances', {})
      result.balances = data.accounts
    }

    if (sections.has('recentTransactions')) {
      result.recentTransactions = await run<TransactionsResult>('getRecentTransactions', {
        limit: request.transactionLimit,
        accountId: request.accountId,
      })
    }

    if (sections.has('cashflow')) {
      const data = await run<{
        period: PublicDashboardPeriod
        currency: string
        totalIncome: string
        totalExpenses: string
        net: string
        monthly: PublicDashboardMonth[]
      }>('getCashflow', { months: request.months })
      result.cashflow = {
        totalIncome: data.totalIncome,
        totalExpenses: data.totalExpenses,
        net: data.net,
        monthly: data.monthly,
      }
      result.period ??= toContextPeriod(data.period, data.currency)
    }

    if (sections.has('categories')) {
      const data = await run<{
        period: PublicDashboardPeriod
        currency: string
        categories: PublicDashboardCategory[]
      }>('getCategoryBreakdown', { months: request.months })
      result.categories = data.categories
      result.period ??= toContextPeriod(data.period, data.currency)
    }

    if (sections.has('balanceHistory')) {
      const data = await run<{
        period: PublicDashboardPeriod
        currency: string
        points: PublicDashboardBalancePoint[]
      }>('getBalanceHistory', { months: request.months })
      result.balanceHistory = data.points
      result.period ??= toContextPeriod(data.period, data.currency)
    }

    if (sections.has('recurring')) {
      const data = await run<FinancialOverviewResult>('getFinancialOverview', {
        months: request.months,
      })
      result.recurring = data.recurring
      result.period ??= toContextPeriod(data.period, data.currency)
    }

    return result
  }
}
