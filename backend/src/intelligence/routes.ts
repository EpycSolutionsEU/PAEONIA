// HTTP routes of the PAEONIA Financial Agent.
//
// Every route requires an authenticated user and touches only that user's own
// data. The conversation routes manage the agent's own storage; the message
// route drives the read-only agent runtime. There is no route that changes
// financial data (spec section 24).
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { asRecord, readBoolean, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import { AgentRuntime, resolveAgentLocale } from './agent.js'
import {
  appendMessage,
  createConversation,
  deleteConversation,
  listConversations,
  listMessages,
  requireConversation,
  updateConversation,
} from './conversations.js'

const MAX_MESSAGE_LENGTH = 4000

export function registerIntelligenceRoutes(
  app: FastifyInstance,
  context: AppContext,
  runtime: AgentRuntime = new AgentRuntime(),
): void {
  const { db } = context

  // The model status is reported honestly: while no model is installed the
  // agent advertises itself as unavailable instead of faking an answer.
  app.get('/agent/status', async (request, reply) => {
    await requireUser(request, context)
    return sendOk(reply, runtime.status())
  })

  app.get('/agent/tools', async (request, reply) => {
    await requireUser(request, context)
    return sendOk(reply, { tools: runtime.listTools() })
  })

  app.get('/agent/conversations', async (request, reply) => {
    const user = await requireUser(request, context)
    const query = request.query as { includeArchived?: string } | undefined
    const conversations = await listConversations(db, user.id, {
      includeArchived: query?.includeArchived === 'true',
    })
    return sendOk(reply, { conversations })
  })

  app.post('/agent/conversations', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body ?? {})
    const title = readString(body, 'title', { optional: true, max: 120 }) ?? null
    const conversation = await createConversation(db, user.id, { title })
    return sendOk(reply, { conversation }, 201)
  })

  app.get('/agent/conversations/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const conversation = await requireConversation(db, user.id, id)
    const messages = await listMessages(db, user.id, id)
    return sendOk(reply, { conversation, messages })
  })

  app.patch('/agent/conversations/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)
    const input: { title?: string | null; archived?: boolean } = {}
    if (body.title !== undefined) {
      input.title = readString(body, 'title', { optional: true, max: 120 }) ?? null
    }
    const archived = readBoolean(body, 'archived', { optional: true })
    if (archived !== undefined) input.archived = archived
    const conversation = await updateConversation(db, user.id, id, input)
    return sendOk(reply, { conversation })
  })

  app.delete('/agent/conversations/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    await deleteConversation(db, user.id, id)
    return sendOk(reply, { ok: true })
  })

  // Sends a user message and returns the agent's reply. The user message is
  // always stored; the reply is stored with the status it actually had, so an
  // unavailable model is visible in the history instead of hidden.
  app.post('/agent/conversations/:id/messages', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const body = asRecord(request.body)
    const content = readString(body, 'content', { min: 1, max: MAX_MESSAGE_LENGTH })
    const locale = resolveAgentLocale(readString(body, 'locale', { optional: true, max: 8 }))
    await requireConversation(db, user.id, id)

    const message = await appendMessage(db, user.id, id, { role: 'user', content })
    const history = await listMessages(db, user.id, id)

    const result = await runtime.run(db, user.id, { message: content, history, locale })

    const assistantMessage = await appendMessage(db, user.id, id, {
      role: 'assistant',
      content: result.answer.text,
      payload: {
        metrics: result.answer.metrics,
        table: result.answer.table,
        chart: result.answer.chart,
        sources: result.sources,
      },
      model: result.model,
      status: result.status === 'complete' ? 'complete' : 'error',
    })

    return sendOk(reply, {
      message,
      reply: assistantMessage,
      status: result.status,
      sources: result.sources,
    })
  })
}
