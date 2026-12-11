// Unit tests for the PAEONIA Financial Agent runtime and its conversation store.
//
// Nothing here needs a database: the runtime is driven by a stub reasoning
// engine and a registry of fake tools, and the conversation service runs
// against a scripted query interface that returns canned rows.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '../src/common/db.js'
import { NotFoundError } from '../src/common/errors.js'
import type { AgentAnswer } from '../src/intelligence/answers.js'
import {
  AgentRuntime,
  MAX_REASONING_STEPS,
  UnavailableReasoningEngine,
  type AgentReasoningEngine,
  type AgentTurn,
} from '../src/intelligence/agent.js'
import { ContextEngine } from '../src/intelligence/context.js'
import { DeterministicReasoningEngine, RULES_MODEL } from '../src/intelligence/deterministic-engine.js'
import {
  appendMessage,
  createConversation,
  deleteConversation,
  listConversations,
  listMessages,
  requireConversation,
  updateConversation,
} from '../src/intelligence/conversations.js'
import { ToolRegistry, type FinancialTool } from '../src/intelligence/tools.js'

// --- test helpers ------------------------------------------------------------

interface QueryResult {
  rows?: unknown[]
  rowCount?: number
}

// A database whose queries return the scripted results in order and that
// records every statement, so a test can assert both the outcome and the SQL.
function scriptedDb(results: QueryResult[]): { db: Db; calls: string[] } {
  const calls: string[] = []
  let index = 0
  const db = {
    query: async (sql: string) => {
      calls.push(sql)
      const result = results[index] ?? {}
      index += 1
      return { rows: result.rows ?? [], rowCount: result.rowCount ?? result.rows?.length ?? 0 }
    },
  } as unknown as Db
  return { db, calls }
}

function conversationRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'conv-1',
    title: 'Overview',
    archived: false,
    message_count: '2',
    created_at: new Date('2026-12-01T00:00:00Z'),
    updated_at: new Date('2026-12-02T00:00:00Z'),
    ...overrides,
  }
}

function messageRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'msg-1',
    conversation_id: 'conv-1',
    role: 'assistant',
    content: 'Hallo',
    payload: null,
    model: 'paeonia-fin-1',
    status: 'complete',
    created_at: new Date('2026-12-02T00:00:00Z'),
    ...overrides,
  }
}

type EmptyInput = Record<string, never>

// A tool that ignores its input and always returns the same value.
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

const PERIOD = { from: '2026-07-01', to: '2026-12-11', months: 6 }

// The read-only catalogue the runtime and the context engine draw from, filled
// with fakes so no statement reaches a real database.
function fakeRegistry(): ToolRegistry {
  return new ToolRegistry([
    fakeTool('getAccounts', { accounts: [] }),
    fakeTool('getAccountBalances', { accounts: [] }),
    fakeTool('getRecentTransactions', { transactions: [], total: 0 }),
    fakeTool('getCashflow', {
      period: PERIOD,
      currency: 'EUR',
      totalIncome: '6101.98',
      totalExpenses: '3301.97',
      net: '2800.01',
      monthly: [],
    }),
    fakeTool('searchTransactions', { transactions: [], total: 0 }),
  ])
}

// The canned figures the deterministic engine tests answer from. Nothing here
// is invented at answer time: every value is placed in a fake tool output.
const BALANCES = [
  { id: 'acc-1', name: 'Girokonto', currency: 'EUR', balance: '1234.56' },
  { id: 'acc-2', name: 'Kreditkarte', currency: 'EUR', balance: '-234.56' },
]

const RECENT_TRANSACTION = {
  id: 'tx-1',
  accountId: 'acc-1',
  bookedAt: '2026-12-01',
  amount: '-12.50',
  currency: 'EUR',
  description: 'Kaffee',
  counterparty: 'Café Sonne',
  category: 'Freizeit',
  source: 'manual',
}

const CASHFLOW = {
  period: PERIOD,
  currency: 'EUR',
  totalIncome: '6000.00',
  totalExpenses: '3000.00',
  net: '3000.00',
  monthly: [
    { month: '2026-11', income: '3000.00', expenses: '1500.00', net: '1500.00' },
    { month: '2026-12', income: '3000.00', expenses: '1500.00', net: '1500.00' },
  ],
}

// A registry with realistic fake data, used to drive the deterministic engine
// end to end without a database.
function financialRegistry(): ToolRegistry {
  return new ToolRegistry([
    fakeTool('getAccounts', { accounts: [] }),
    fakeTool('getAccountBalances', { accounts: BALANCES }),
    fakeTool('getRecentTransactions', { transactions: [RECENT_TRANSACTION], total: 5 }),
    fakeTool('getCashflow', CASHFLOW),
    fakeTool('searchTransactions', { transactions: [RECENT_TRANSACTION], total: 1 }),
    fakeTool('getCategoryBreakdown', {
      period: PERIOD,
      currency: 'EUR',
      categories: [
        { category: 'Miete', total: '1200.00', count: 6 },
        { category: 'Freizeit', total: '300.00', count: 12 },
      ],
    }),
    fakeTool('getBalanceHistory', {
      period: PERIOD,
      currency: 'EUR',
      points: [
        { month: '2026-11', balance: '1000.00' },
        { month: '2026-12', balance: '1234.56' },
      ],
    }),
  ])
}

function runtimeWith(engine: AgentReasoningEngine, registry = fakeRegistry()): AgentRuntime {
  return new AgentRuntime({
    registry,
    context: new ContextEngine(registry, () => new Date(Date.UTC(2026, 11, 11))),
    reasoning: engine,
    today: () => new Date(Date.UTC(2026, 11, 11)),
  })
}

// A reasoning engine that plays back a fixed list of turns and then stops.
class StubReasoningEngine implements AgentReasoningEngine {
  constructor(
    private readonly turns: AgentTurn[],
    private readonly model = 'paeonia-fin-1',
  ) {}

  availability(): { available: boolean; model: string } {
    return { available: true, model: this.model }
  }

  async respond(): Promise<AgentTurn> {
    return this.turns.shift() ?? { toolCalls: [], answer: null }
  }
}

// --- runtime -----------------------------------------------------------------

test('the runtime reports the model as unavailable when the engine is unavailable', async () => {
  const runtime = new AgentRuntime({ reasoning: new UnavailableReasoningEngine() })
  assert.deepEqual(runtime.status(), { available: false, model: null, toolCount: 12 })

  const result = await runtime.run({} as Db, 'user-1', { message: 'Wie viel habe ich ausgegeben?' })
  assert.equal(result.status, 'model_unavailable')
  assert.equal(result.model, null)
  assert.deepEqual(result.sources, [])
  assert.match(result.answer.text, /PAEONIA Financial Model/)
})

test('a final answer carries the context sources and the model name', async () => {
  const answer: AgentAnswer = {
    text: 'Dein Nettosaldo betraegt 2800,01 EUR.',
    metrics: [{ label: 'Netto', value: '2800.01', unit: 'EUR' }],
  }
  const runtime = runtimeWith(new StubReasoningEngine([{ toolCalls: [], answer }]))

  const result = await runtime.run({} as Db, 'user-1', { message: 'Wie hoch ist mein Netto?' })
  assert.equal(result.status, 'complete')
  assert.equal(result.model, 'paeonia-fin-1')
  assert.equal(result.answer, answer)
  assert.deepEqual(result.sources, [
    'getAccounts',
    'getAccountBalances',
    'getRecentTransactions',
    'getCashflow',
  ])
})

test('a tool the model runs is added to the answer sources', async () => {
  const runtime = runtimeWith(
    new StubReasoningEngine([
      { toolCalls: [{ name: 'searchTransactions', input: {} }], answer: null },
      { toolCalls: [], answer: { text: 'Ich habe nichts gefunden.' } },
    ]),
  )

  const result = await runtime.run({} as Db, 'user-1', { message: 'Suche nach Kaffee.' })
  assert.equal(result.status, 'complete')
  assert.ok(result.sources.includes('searchTransactions'))
})

test('the runtime stops with an error when no answer is produced', async () => {
  const runtime = runtimeWith(new StubReasoningEngine([{ toolCalls: [], answer: null }]))
  const result = await runtime.run({} as Db, 'user-1', { message: 'Hallo' })
  assert.equal(result.status, 'error')
  assert.match(result.answer.text, /keine Antwort/)
})

test('the runtime bounds the number of reasoning steps', async () => {
  let calls = 0
  const engine: AgentReasoningEngine = {
    availability: () => ({ available: true, model: 'paeonia-fin-1' }),
    async respond() {
      calls += 1
      return { toolCalls: [{ name: 'getAccounts', input: {} }], answer: null }
    },
  }

  const runtime = runtimeWith(engine)
  const result = await runtime.run({} as Db, 'user-1', { message: 'Loop' })
  assert.equal(result.status, 'error')
  assert.equal(calls, MAX_REASONING_STEPS)
})

// --- deterministic engine ----------------------------------------------------

test('the deterministic engine advertises itself as available', () => {
  const engine = new DeterministicReasoningEngine()
  assert.deepEqual(engine.availability(), { available: true, model: RULES_MODEL })
})

test('the deterministic engine answers a balance question from the context', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Wie ist mein Kontostand?',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.equal(result.model, RULES_MODEL)
  assert.match(result.answer.text, /Gesamtsaldo/)
  const metric = result.answer.metrics?.find((entry) => entry.unit === 'EUR')
  assert.equal(metric?.value, '1.000,00')
  assert.ok(result.sources.includes('getAccountBalances'))
})

test('the deterministic engine re-runs the cash flow tool for an explicit period', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Wie viel habe ich in den letzten 3 Monaten ausgegeben?',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.match(result.answer.text, /ausgegeben/)
  assert.ok(result.sources.includes('getCashflow'))
  assert.equal(result.answer.chart?.type, 'bar')
})

test('the deterministic engine fetches the category breakdown on demand', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Wofür gebe ich am meisten aus?',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.ok(result.sources.includes('getCategoryBreakdown'))
  assert.match(result.answer.text, /Miete/)
  assert.equal(result.answer.table?.rows.length, 2)
})

test('the deterministic engine searches transactions on demand', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Suche nach Kaffee',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.ok(result.sources.includes('searchTransactions'))
  assert.match(result.answer.text, /Kaffee/)
})

test('the deterministic engine lists the recent transactions from the context', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Zeige mir meine letzten Buchungen',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.equal(result.answer.table?.rows.length, 1)
  assert.match(result.answer.text, /Buchungen/)
})

test('the deterministic engine answers in the requested language', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'What is my balance?',
    locale: 'en',
  })
  assert.equal(result.status, 'complete')
  assert.match(result.answer.text, /total balance/)
})

test('the deterministic engine falls back to its capabilities for an unknown question', async () => {
  const runtime = runtimeWith(new DeterministicReasoningEngine(), financialRegistry())
  const result = await runtime.run({} as Db, 'user-1', {
    message: 'Erzähl mir einen Witz',
    locale: 'de',
  })
  assert.equal(result.status, 'complete')
  assert.match(result.answer.text, /Financial Agent/)
  assert.equal(result.answer.table, undefined)
})

// --- conversations -----------------------------------------------------------

test('createConversation inserts and returns the stored conversation', async () => {
  const { db, calls } = scriptedDb([{ rows: [{ id: 'conv-1' }] }, { rows: [conversationRow()] }])

  const conversation = await createConversation(db, 'user-1', { title: 'Overview' })
  assert.equal(conversation.id, 'conv-1')
  assert.equal(conversation.title, 'Overview')
  assert.equal(conversation.messageCount, 2)
  assert.match(calls[0] ?? '', /INSERT INTO agent_conversations/)
})

test('requireConversation throws when the conversation is not the user own', async () => {
  const { db } = scriptedDb([{ rows: [] }])
  await assert.rejects(
    requireConversation(db, 'user-1', 'conv-1'),
    (error: unknown) => error instanceof NotFoundError,
  )
})

test('listConversations hides archived conversations by default', async () => {
  const { db, calls } = scriptedDb([{ rows: [conversationRow()] }])
  await listConversations(db, 'user-1')
  assert.match(calls[0] ?? '', /c\.archived = FALSE/)

  const { db: dbAll, calls: callsAll } = scriptedDb([{ rows: [conversationRow()] }])
  await listConversations(dbAll, 'user-1', { includeArchived: true })
  assert.doesNotMatch(callsAll[0] ?? '', /archived = FALSE/)
})

test('updateConversation returns the conversation when nothing changes', async () => {
  const { db, calls } = scriptedDb([{ rows: [conversationRow()] }])

  const conversation = await updateConversation(db, 'user-1', 'conv-1', {})
  assert.equal(conversation.id, 'conv-1')
  assert.equal(calls.length, 1)
  assert.match(calls[0] ?? '', /SELECT/)
})

test('updateConversation applies a title and an archive flag', async () => {
  const { db, calls } = scriptedDb([
    { rowCount: 1 },
    { rows: [conversationRow({ title: 'Neu', archived: true })] },
  ])

  const conversation = await updateConversation(db, 'user-1', 'conv-1', {
    title: 'Neu',
    archived: true,
  })
  assert.equal(conversation.title, 'Neu')
  assert.equal(conversation.archived, true)
  assert.match(calls[0] ?? '', /title = \$1/)
  assert.match(calls[0] ?? '', /archived = \$2/)
})

test('deleteConversation throws when nothing was deleted', async () => {
  const { db } = scriptedDb([{ rowCount: 0 }])
  await assert.rejects(
    deleteConversation(db, 'user-1', 'conv-1'),
    (error: unknown) => error instanceof NotFoundError,
  )
})

test('appendMessage stores the message and bumps the conversation timestamp', async () => {
  const { db, calls } = scriptedDb([{ rows: [messageRow()] }, { rowCount: 1 }])

  const message = await appendMessage(db, 'user-1', 'conv-1', {
    role: 'assistant',
    content: 'Hallo',
    model: 'paeonia-fin-1',
  })
  assert.equal(message.id, 'msg-1')
  assert.equal(message.role, 'assistant')
  assert.equal(message.model, 'paeonia-fin-1')
  assert.equal(message.status, 'complete')
  assert.match(calls[0] ?? '', /INSERT INTO agent_messages/)
  assert.match(calls[1] ?? '', /UPDATE agent_conversations/)
})

test('appendMessage refuses to write into a conversation the user does not own', async () => {
  const { db } = scriptedDb([{ rows: [] }])
  await assert.rejects(
    appendMessage(db, 'user-1', 'conv-1', { role: 'user', content: 'Hi' }),
    (error: unknown) => error instanceof NotFoundError,
  )
})

test('appendMessage serializes the structured payload as JSON', async () => {
  const params: unknown[][] = []
  const db = {
    query: async (_sql: string, values?: readonly unknown[]) => {
      params.push([...(values ?? [])])
      return { rows: [messageRow()], rowCount: 1 }
    },
  } as unknown as Db

  const payload = { metrics: [{ label: 'Netto', value: '1.00' }] }
  await appendMessage(db, 'user-1', 'conv-1', { role: 'assistant', content: 'Antwort', payload })
  assert.equal(params[0]?.[3], JSON.stringify(payload))
})

test('listMessages scopes the query to the owning user', async () => {
  const { db, calls } = scriptedDb([{ rows: [messageRow({ role: 'user', content: 'Hi' })] }])

  const messages = await listMessages(db, 'user-1', 'conv-1')
  assert.equal(messages[0]?.content, 'Hi')
  assert.equal(messages[0]?.role, 'user')
  assert.match(calls[0] ?? '', /c\.user_id = \$2/)
})
