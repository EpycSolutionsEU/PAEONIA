// Unit tests for the read-only financial tools and the context engine.
//
// These cover the parts that need no database: the tool framework and its
// registry, the input parsing of every tool, the tool catalogue, two runners
// against a fake database and the context engine driven by fake tools.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '../src/common/db.js'
import type { AccountRow, TransactionRow } from '../src/common/serialize.js'
import { ContextEngine } from '../src/intelligence/context.js'
import {
  createFinancialToolRegistry,
  getAccountBalancesTool,
  getAccountDetailsTool,
  getAccountsTool,
  getIncomeOverviewTool,
  getRecentTransactionsTool,
  searchTransactionsTool,
} from '../src/intelligence/financial-tools.js'
import {
  ToolError,
  ToolRegistry,
  UnknownToolError,
  type FinancialTool,
  type ToolContext,
} from '../src/intelligence/tools.js'

// --- test helpers ------------------------------------------------------------

// A minimal stand-in for the query API the services use. The handler decides
// which rows a statement returns; everything else about the pool is ignored.
function fakeDb(handler: (sql: string, params: readonly unknown[]) => unknown[]): Db {
  return {
    query: async (sql: string, params?: readonly unknown[]) => ({
      rows: handler(sql, params ?? []),
      rowCount: 1,
    }),
  } as unknown as Db
}

function toolContext(db: Db): ToolContext {
  return { db, userId: 'user-1', today: new Date(Date.UTC(2026, 11, 11)) }
}

function accountRow(overrides: Partial<AccountRow>): AccountRow {
  return {
    id: 'acc-1',
    name: 'Girokonto',
    type: 'checking',
    source: 'manual',
    currency: 'EUR',
    opening_balance: '0.00',
    balance: '0.00',
    available_balance: null,
    iban: null,
    owner_name: null,
    institution_name: null,
    institution_logo_url: null,
    description: null,
    bank_connection_id: null,
    connection_status: null,
    archived: false,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  }
}

function transactionRow(overrides: Partial<TransactionRow>): TransactionRow {
  return {
    id: 'tx-1',
    account_id: 'acc-1',
    booked_at: '2026-12-01',
    value_date: null,
    amount: '-12.00',
    currency: 'EUR',
    description: 'Coffee',
    counterparty: 'Cafe',
    counterparty_account: null,
    category: 'Food',
    status: null,
    source: 'manual',
    created_at: new Date('2026-12-01T00:00:00Z'),
    updated_at: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  }
}

type EmptyInput = Record<string, never>

// A tool that ignores its input and always returns the same value. Used to
// drive the context engine without a database.
function fakeTool<Output>(name: string, output: Output): FinancialTool<EmptyInput, Output> {
  return {
    descriptor: { name, description: `Fake ${name}.`, input: {} },
    parse() {
      return {}
    },
    async run() {
      return output
    },
  }
}

// --- registry ----------------------------------------------------------------

test('ToolRegistry lists descriptors and dispatches by name', async () => {
  let runs = 0
  const tool: FinancialTool<{ value: number }, number> = {
    descriptor: { name: 'double', description: 'Doubles a value.', input: {} },
    parse(input) {
      const record = input as { value?: unknown }
      if (typeof record.value !== 'number') {
        throw new ToolError('invalid_tool_input', '"value" is required.')
      }
      return { value: record.value }
    },
    async run(_context, input) {
      runs += 1
      return input.value * 2
    },
  }

  const registry = new ToolRegistry([tool])
  assert.deepEqual(
    registry.list().map((descriptor) => descriptor.name),
    ['double'],
  )
  assert.equal(registry.has('double'), true)
  assert.equal(registry.describe('double')?.description, 'Doubles a value.')
  assert.equal(registry.describe('missing'), null)

  const output = await registry.execute<number>(toolContext({} as Db), 'double', { value: 21 })
  assert.equal(output, 42)
  assert.equal(runs, 1)
})

test('ToolRegistry rejects a tool name that is already registered', () => {
  const registry = createFinancialToolRegistry()
  assert.throws(() => registry.register(getAccountsTool), /already registered/)
})

test('ToolRegistry.execute rejects an unknown tool', async () => {
  const registry = new ToolRegistry()
  await assert.rejects(
    registry.execute(toolContext({} as Db), 'nope', {}),
    (error: unknown) => error instanceof UnknownToolError,
  )
})

test('the registry exposes the full read-only catalogue with descriptions', () => {
  const registry = createFinancialToolRegistry()
  const names = registry
    .list()
    .map((descriptor) => descriptor.name)
    .sort()
  assert.deepEqual(names, [
    'getAccountBalances',
    'getAccountDetails',
    'getAccounts',
    'getBalanceHistory',
    'getCashflow',
    'getCategoryBreakdown',
    'getExpenseOverview',
    'getFinancialOverview',
    'getIncomeOverview',
    'getRecentTransactions',
    'getTransactionDetails',
    'searchTransactions',
  ])
  for (const descriptor of registry.list()) {
    assert.ok(descriptor.description.length > 0, `${descriptor.name} needs a description`)
    assert.equal(typeof descriptor.input, 'object')
  }
})

// --- input parsing -----------------------------------------------------------

test('getAccounts defaults includeArchived to false and rejects non-object input', () => {
  assert.deepEqual(getAccountsTool.parse({}), { includeArchived: false })
  assert.deepEqual(getAccountsTool.parse({ includeArchived: true }), { includeArchived: true })
  assert.throws(
    () => getAccountsTool.parse('not-an-object'),
    (error: unknown) => error instanceof ToolError,
  )
})

test('getRecentTransactions defaults the limit and clamps out-of-range values', () => {
  assert.equal(getRecentTransactionsTool.parse({}).limit, 10)
  assert.equal(getRecentTransactionsTool.parse({ limit: 500 }).limit, 100)
  assert.equal(getRecentTransactionsTool.parse({ limit: 0 }).limit, 1)
})

test('getIncomeOverview defaults to six months and clamps the upper bound', () => {
  assert.equal(getIncomeOverviewTool.parse({}).months, 6)
  assert.equal(getIncomeOverviewTool.parse({ months: 99 }).months, 24)
})

test('searchTransactions requires a query and trims it', () => {
  assert.throws(
    () => searchTransactionsTool.parse({}),
    (error: unknown) => error instanceof ToolError,
  )
  assert.deepEqual(searchTransactionsTool.parse({ query: '  coffee ' }), {
    query: 'coffee',
    limit: 10,
    accountId: undefined,
    from: undefined,
    to: undefined,
  })
})

test('getAccountDetails requires an accountId', () => {
  assert.throws(
    () => getAccountDetailsTool.parse({}),
    (error: unknown) => error instanceof ToolError,
  )
  assert.deepEqual(getAccountDetailsTool.parse({ accountId: 'acc-1' }), { accountId: 'acc-1' })
})

test('getAccountBalances accepts an empty input', () => {
  assert.deepEqual(getAccountBalancesTool.parse({}), {})
})

// --- runners -----------------------------------------------------------------

test('getAccounts hides archived accounts unless they are requested', async () => {
  const rows = [
    accountRow({ id: 'a1', name: 'Giro', balance: '1200.00' }),
    accountRow({ id: 'a2', name: 'Old', archived: true }),
  ]
  const context = toolContext(fakeDb(() => rows))

  const active = await getAccountsTool.run(context, getAccountsTool.parse({}))
  assert.deepEqual(
    active.accounts.map((account) => account.id),
    ['a1'],
  )
  assert.equal(active.accounts[0]?.balance, '1200.00')
  assert.equal(active.accounts[0]?.institutionName, null)

  const all = await getAccountsTool.run(context, getAccountsTool.parse({ includeArchived: true }))
  assert.deepEqual(
    all.accounts.map((account) => account.id),
    ['a1', 'a2'],
  )
})

test('getRecentTransactions maps rows and reports the total', async () => {
  const rows = [transactionRow({ id: 't1', amount: '-12.00' })]
  const context = toolContext(fakeDb((sql) => (sql.includes('COUNT(*)') ? [{ count: '1' }] : rows)))

  const result = await getRecentTransactionsTool.run(
    context,
    getRecentTransactionsTool.parse({ limit: 5 }),
  )
  assert.equal(result.total, 1)
  assert.equal(result.transactions[0]?.id, 't1')
  assert.equal(result.transactions[0]?.amount, '-12.00')
  assert.equal(result.transactions[0]?.bookedAt, '2026-12-01')
})

// --- context engine ----------------------------------------------------------

test('ContextEngine builds only the requested sections and records its sources', async () => {
  const period = { from: '2026-10-01', to: '2026-12-11', months: 3 }
  const registry = new ToolRegistry([
    fakeTool('getAccounts', { accounts: [{ id: 'a1' }] }),
    fakeTool('getAccountBalances', { accounts: [{ id: 'a1', balance: '10.00' }] }),
    fakeTool('getRecentTransactions', { transactions: [], total: 0 }),
    fakeTool('getCashflow', {
      period,
      currency: 'EUR',
      totalIncome: '100.00',
      totalExpenses: '40.00',
      net: '60.00',
      monthly: [],
    }),
    fakeTool('getCategoryBreakdown', {
      period,
      currency: 'EUR',
      categories: [{ category: 'Food', total: '40.00', count: 2 }],
    }),
    fakeTool('getBalanceHistory', {
      period,
      currency: 'EUR',
      points: [{ month: '2026-12', balance: '60.00' }],
    }),
    fakeTool('getFinancialOverview', {
      period,
      currency: 'EUR',
      totals: { income: '100.00', expenses: '40.00', net: '60.00' },
      accountCount: 1,
      activeAccountCount: 1,
      currentBalance: '60.00',
      categories: [],
      recurring: [{ label: 'Netflix' }],
    }),
  ])
  const engine = new ContextEngine(registry, () => new Date(Date.UTC(2026, 11, 11)))

  const context = await engine.build({} as Db, 'user-1', {
    sections: ['accounts', 'cashflow'],
    months: 3,
  })
  assert.deepEqual(context.sources, ['getAccounts', 'getCashflow'])
  assert.deepEqual(context.accounts, [{ id: 'a1' }])
  assert.equal(context.cashflow?.net, '60.00')
  assert.equal(context.period?.months, 3)
  assert.equal(context.period?.currency, 'EUR')
  assert.equal(context.generatedAt, '2026-12-11T00:00:00.000Z')
  assert.equal(context.balances, null)
  assert.equal(context.categories, null)
  assert.equal(context.recurring, null)
})

test('ContextEngine falls back to the overview sections', async () => {
  const registry = new ToolRegistry([
    fakeTool('getAccounts', { accounts: [] }),
    fakeTool('getAccountBalances', { accounts: [] }),
    fakeTool('getRecentTransactions', { transactions: [], total: 0 }),
    fakeTool('getCashflow', {
      period: { from: '2026-07-01', to: '2026-12-11', months: 6 },
      currency: 'EUR',
      totalIncome: '0.00',
      totalExpenses: '0.00',
      net: '0.00',
      monthly: [],
    }),
  ])
  const engine = new ContextEngine(registry, () => new Date(Date.UTC(2026, 11, 11)))

  const context = await engine.build({} as Db, 'user-1')
  assert.deepEqual(context.sources, [
    'getAccounts',
    'getAccountBalances',
    'getRecentTransactions',
    'getCashflow',
  ])
  assert.equal(context.cashflow?.net, '0.00')
  assert.equal(context.period?.months, 6)
})

test('ContextEngine uses the overview tool for the recurring section', async () => {
  const registry = new ToolRegistry([
    fakeTool('getFinancialOverview', {
      period: { from: '2026-07-01', to: '2026-12-11', months: 6 },
      currency: 'EUR',
      totals: { income: '0.00', expenses: '0.00', net: '0.00' },
      accountCount: 0,
      activeAccountCount: 0,
      currentBalance: null,
      categories: [],
      recurring: [{ label: 'Netflix', cadence: 'monthly' }],
    }),
  ])
  const engine = new ContextEngine(registry, () => new Date(Date.UTC(2026, 11, 11)))

  const context = await engine.build({} as Db, 'user-1', { sections: ['recurring'] })
  assert.deepEqual(context.sources, ['getFinancialOverview'])
  assert.deepEqual(context.recurring, [{ label: 'Netflix', cadence: 'monthly' }])
  assert.equal(context.accounts, null)
})
