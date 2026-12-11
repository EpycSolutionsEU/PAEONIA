// The Agent Runtime of the PAEONIA Financial Intelligence (spec sections 17 and
// 24).
//
// The runtime is the only orchestrator: it assembles the read-only context,
// hands the model a bounded catalogue of read-only tools and runs the tools the
// model selects. It never talks to a language model directly and the model never
// reaches the database, so the agent is read-only by construction and can never
// invent a figure it was not given by a tool.
//
// No language model is bundled yet. The reasoning engine is the single seam
// where one is plugged in; until then the default engine is the deterministic
// rule-based engine, which answers only the questions it can answer from the
// tool output and never fakes a figure (see agents/DEVELOPMENT.md, "no
// simulated success").
import type { Db } from '../common/db.js'
import type { AgentAnswer } from './answers.js'
import type { ContextSection, FinancialContext } from './context.js'
import { ContextEngine } from './context.js'
import { DeterministicReasoningEngine } from './deterministic-engine.js'
import { createFinancialToolRegistry } from './financial-tools.js'
import type { PublicAgentMessage } from './conversations.js'
import { ToolRegistry, type ToolContext, type ToolDescriptor } from './tools.js'

// How many reasoning steps a single request may take before the runtime stops.
// This bounds a model that keeps calling tools, so a request can never loop.
export const MAX_REASONING_STEPS = 4

// The interface languages an answer can be written in. The agent answers in the
// language the caller is using; unknown values fall back to English, matching
// the interface's own fallback.
export type AgentLocale = 'de' | 'en'

export const DEFAULT_AGENT_LOCALE: AgentLocale = 'en'

export function resolveAgentLocale(value: unknown): AgentLocale {
  return value === 'de' || value === 'en' ? value : DEFAULT_AGENT_LOCALE
}

// The sections built before the model is asked anything: who the user is and how
// their money moved. Anything deeper is fetched on demand through a tool.
export const DEFAULT_CONTEXT_SECTIONS: readonly ContextSection[] = [
  'accounts',
  'balances',
  'cashflow',
  'recentTransactions',
]

const MODEL_UNAVAILABLE_TEXT =
  'Das PAEONIA Financial Model ist noch nicht installiert, daher kann der Agent ' +
  'diese Frage nicht beantworten. Die Finanzkennzahlen bleiben im Dashboard und ' +
  'in den Auswertungen verfügbar.'

// --- reasoning seam ----------------------------------------------------------

export interface ReasoningAvailability {
  available: boolean
  // The model the engine would use, or null when none is installed.
  model: string | null
}

// A tool the model wants the runtime to run.
export interface AgentToolCall {
  name: string
  input: Record<string, unknown>
}

// The outcome of a tool call, fed back to the model on the next step.
export interface AgentToolResult {
  name: string
  input: Record<string, unknown>
  output: unknown
}

export interface AgentTurnRequest {
  message: string
  // The conversation so far, oldest first.
  history: PublicAgentMessage[]
  context: FinancialContext
  // The read-only tools the model may choose from.
  tools: ToolDescriptor[]
  // Results of the tool calls of the previous steps.
  toolResults: AgentToolResult[]
  // The language the answer is written in.
  locale: AgentLocale
}

export interface AgentTurn {
  // Tool calls to run before the next step. Empty means this turn is final and
  // `answer` must be set.
  toolCalls: AgentToolCall[]
  // The answer of a final turn.
  answer: AgentAnswer | null
}

// The single seam where a language model is plugged in. The runtime hands it the
// assembled context and the tool catalogue and runs whatever it asks for; the
// engine never sees the database or the authenticated user id.
export interface AgentReasoningEngine {
  availability(): ReasoningAvailability
  respond(request: AgentTurnRequest): Promise<AgentTurn>
}

// The default engine while no model is bundled. It advertises itself as
// unavailable so the runtime reports that honestly.
export class UnavailableReasoningEngine implements AgentReasoningEngine {
  availability(): ReasoningAvailability {
    return { available: false, model: null }
  }

  async respond(): Promise<AgentTurn> {
    throw new Error('The reasoning engine is not available.')
  }
}

// --- runtime -----------------------------------------------------------------

export type AgentRunStatus = 'complete' | 'model_unavailable' | 'error'

export interface AgentRunInput {
  message: string
  history?: PublicAgentMessage[]
  months?: number
  sections?: readonly ContextSection[]
  // The language the answer is written in. Defaults to English.
  locale?: AgentLocale
}

export interface AgentRunResult {
  status: AgentRunStatus
  model: string | null
  answer: AgentAnswer
  // The tools that produced the answer, in call order. This is the traceable
  // data provenance the interface shows for an answer.
  sources: string[]
}

export interface AgentStatus {
  available: boolean
  model: string | null
  toolCount: number
}

export interface AgentRuntimeOptions {
  registry?: ToolRegistry
  context?: ContextEngine
  reasoning?: AgentReasoningEngine
  today?: () => Date
}

export class AgentRuntime {
  private readonly registry: ToolRegistry
  private readonly context: ContextEngine
  private readonly reasoning: AgentReasoningEngine
  private readonly today: () => Date

  constructor(options: AgentRuntimeOptions = {}) {
    this.registry = options.registry ?? createFinancialToolRegistry()
    this.today = options.today ?? (() => new Date())
    this.context = options.context ?? new ContextEngine(this.registry, this.today)
    this.reasoning = options.reasoning ?? new DeterministicReasoningEngine()
  }

  status(): AgentStatus {
    const availability = this.reasoning.availability()
    return {
      available: availability.available,
      model: availability.model,
      toolCount: this.registry.list().length,
    }
  }

  listTools(): ToolDescriptor[] {
    return this.registry.list()
  }

  // Runs one request end to end: build context, let the model choose tools, run
  // them and return a structured answer with its sources.
  async run(db: Db, userId: string, input: AgentRunInput): Promise<AgentRunResult> {
    const message = input.message.trim()

    const availability = this.reasoning.availability()
    if (!availability.available) {
      return {
        status: 'model_unavailable',
        model: null,
        answer: { text: MODEL_UNAVAILABLE_TEXT },
        sources: [],
      }
    }

    const context = await this.context.build(db, userId, {
      sections: input.sections ?? DEFAULT_CONTEXT_SECTIONS,
      months: input.months,
    })
    const toolContext: ToolContext = { db, userId, today: this.today() }
    const tools = this.registry.list()
    const history = input.history ?? []
    const locale = input.locale ?? DEFAULT_AGENT_LOCALE
    const sources = new Set<string>(context.sources)
    const toolResults: AgentToolResult[] = []

    for (let step = 0; step < MAX_REASONING_STEPS; step += 1) {
      const turn = await this.reasoning.respond({
        message,
        history,
        context,
        tools,
        toolResults,
        locale,
      })
      if (turn.answer) {
        return {
          status: 'complete',
          model: availability.model,
          answer: turn.answer,
          sources: [...sources],
        }
      }
      if (turn.toolCalls.length === 0) {
        break
      }
      for (const call of turn.toolCalls) {
        const output = await this.registry.execute(toolContext, call.name, call.input)
        sources.add(call.name)
        toolResults.push({ name: call.name, input: call.input, output })
      }
    }

    return {
      status: 'error',
      model: availability.model,
      answer: {
        text: 'Der Agent konnte innerhalb des erlaubten Rahmens keine Antwort erstellen.',
      },
      sources: [...sources],
    }
  }
}
