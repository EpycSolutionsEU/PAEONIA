// Persistent conversations of the PAEONIA Financial Agent (spec section 20).
//
// Conversations live in their own tables and are kept strictly separate from
// financial data: no row here references an account or a booking. Every query is
// scoped to the authenticated user, so a caller can only ever read and write
// their own conversations. Deleting the account cascades the conversations away
// (see the migration), which keeps the storage privacy-compliant.
import type { Db } from '../common/db.js'
import { NotFoundError } from '../common/errors.js'
import type { AgentAnswer } from './answers.js'

export type AgentRole = 'user' | 'assistant' | 'system'
export type AgentMessageStatus = 'complete' | 'error' | 'aborted' | 'pending'

export const AGENT_ROLES: readonly AgentRole[] = ['user', 'assistant', 'system']

// The structured part of an assistant answer that is stored alongside the
// message text. It is the same controlled shape the runtime produces, plus the
// list of read-only tools that produced the answer, so the data provenance
// survives a reload and is shown next to the answer.
export interface AgentMessagePayload extends Omit<AgentAnswer, 'text'> {
  sources?: string[]
}

export interface PublicAgentMessage {
  id: string
  conversationId: string
  role: AgentRole
  content: string
  payload: AgentMessagePayload | null
  // The model that produced an assistant message, or null when none was used.
  model: string | null
  status: AgentMessageStatus
  createdAt: string
}

export interface PublicAgentConversation {
  id: string
  title: string | null
  archived: boolean
  messageCount: number
  createdAt: string
  updatedAt: string
}

export interface AppendMessageInput {
  role: AgentRole
  content: string
  payload?: AgentMessagePayload | null
  model?: string | null
  status?: AgentMessageStatus
}

export interface UpdateConversationInput {
  title?: string | null
  archived?: boolean
}

interface ConversationRow {
  id: string
  title: string | null
  archived: boolean
  message_count: string
  created_at: Date
  updated_at: Date
}

interface MessageRow {
  id: string
  conversation_id: string
  role: string
  content: string
  payload: unknown
  model: string | null
  status: string
  created_at: Date
}

// The message count is derived on read so it can never drift from the messages.
const CONVERSATION_SELECT = `
  SELECT c.id, c.title, c.archived,
         (SELECT COUNT(*) FROM agent_messages m WHERE m.conversation_id = c.id) AS message_count,
         c.created_at, c.updated_at
    FROM agent_conversations c
`

const MESSAGE_COLUMNS =
  'id, conversation_id, role, content, payload, model, status, created_at'

// The same columns qualified with the message alias, for queries that join
// `agent_conversations` (which also has an `id` and a `created_at`). Without
// the qualifier those two column references are ambiguous.
const MESSAGE_COLUMNS_QUALIFIED =
  'm.id, m.conversation_id, m.role, m.content, m.payload, m.model, m.status, m.created_at'

function toPublicConversation(row: ConversationRow): PublicAgentConversation {
  return {
    id: row.id,
    title: row.title,
    archived: row.archived,
    messageCount: Number(row.message_count),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

function toPublicMessage(row: MessageRow): PublicAgentMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role as AgentRole,
    content: row.content,
    payload: (row.payload as AgentMessagePayload | null) ?? null,
    model: row.model,
    status: row.status as AgentMessageStatus,
    createdAt: row.created_at.toISOString(),
  }
}

// --- conversations -----------------------------------------------------------

export async function listConversations(
  pool: Db,
  userId: string,
  options: { includeArchived?: boolean } = {},
): Promise<PublicAgentConversation[]> {
  const archivedClause = options.includeArchived ? '' : 'AND c.archived = FALSE'
  const result = await pool.query<ConversationRow>(
    `${CONVERSATION_SELECT}
       WHERE c.user_id = $1 ${archivedClause}
       ORDER BY c.updated_at DESC, c.created_at DESC`,
    [userId],
  )
  return result.rows.map(toPublicConversation)
}

export async function getConversation(
  pool: Db,
  userId: string,
  conversationId: string,
): Promise<PublicAgentConversation | null> {
  const result = await pool.query<ConversationRow>(
    `${CONVERSATION_SELECT} WHERE c.id = $1 AND c.user_id = $2`,
    [conversationId, userId],
  )
  const row = result.rows[0]
  return row ? toPublicConversation(row) : null
}

export async function requireConversation(
  pool: Db,
  userId: string,
  conversationId: string,
): Promise<PublicAgentConversation> {
  const conversation = await getConversation(pool, userId, conversationId)
  if (!conversation) {
    throw new NotFoundError('The conversation was not found.')
  }
  return conversation
}

export async function createConversation(
  pool: Db,
  userId: string,
  input: { title?: string | null } = {},
): Promise<PublicAgentConversation> {
  const result = await pool.query<{ id: string }>(
    'INSERT INTO agent_conversations (user_id, title) VALUES ($1, $2) RETURNING id',
    [userId, input.title ?? null],
  )
  const inserted = result.rows[0]
  if (!inserted) {
    throw new Error('Conversation insert returned no row.')
  }
  return requireConversation(pool, userId, inserted.id)
}

export async function updateConversation(
  pool: Db,
  userId: string,
  conversationId: string,
  input: UpdateConversationInput,
): Promise<PublicAgentConversation> {
  const assignments: string[] = []
  const values: unknown[] = []
  let position = 1

  function add(column: string, value: unknown): void {
    assignments.push(`${column} = $${position}`)
    values.push(value)
    position += 1
  }

  if (input.title !== undefined) add('title', input.title)
  if (input.archived !== undefined) add('archived', input.archived)

  if (assignments.length === 0) {
    return requireConversation(pool, userId, conversationId)
  }

  assignments.push('updated_at = now()')
  values.push(conversationId, userId)

  const result = await pool.query(
    `UPDATE agent_conversations
        SET ${assignments.join(', ')}
      WHERE id = $${position} AND user_id = $${position + 1}`,
    values,
  )
  if (result.rowCount === 0) {
    throw new NotFoundError('The conversation was not found.')
  }
  return requireConversation(pool, userId, conversationId)
}

export async function deleteConversation(
  pool: Db,
  userId: string,
  conversationId: string,
): Promise<void> {
  const result = await pool.query(
    'DELETE FROM agent_conversations WHERE id = $1 AND user_id = $2',
    [conversationId, userId],
  )
  if (result.rowCount === 0) {
    throw new NotFoundError('The conversation was not found.')
  }
}

// --- messages ----------------------------------------------------------------

export async function listMessages(
  pool: Db,
  userId: string,
  conversationId: string,
): Promise<PublicAgentMessage[]> {
  const result = await pool.query<MessageRow>(
    `SELECT ${MESSAGE_COLUMNS_QUALIFIED}
       FROM agent_messages m
       JOIN agent_conversations c ON c.id = m.conversation_id
      WHERE m.conversation_id = $1 AND c.user_id = $2
      ORDER BY m.created_at ASC, m.id ASC`,
    [conversationId, userId],
  )
  return result.rows.map(toPublicMessage)
}

// Appends a message and bumps the conversation's `updated_at`. Ownership is
// enforced inside the insert, so a message can never land in another user's
// conversation.
export async function appendMessage(
  pool: Db,
  userId: string,
  conversationId: string,
  input: AppendMessageInput,
): Promise<PublicAgentMessage> {
  const result = await pool.query<MessageRow>(
    `INSERT INTO agent_messages (conversation_id, role, content, payload, model, status)
       SELECT c.id, $2, $3, $4, $5, $6
         FROM agent_conversations c
        WHERE c.id = $1 AND c.user_id = $7
      RETURNING ${MESSAGE_COLUMNS}`,
    [
      conversationId,
      input.role,
      input.content,
      input.payload === undefined || input.payload === null ? null : JSON.stringify(input.payload),
      input.model ?? null,
      input.status ?? 'complete',
      userId,
    ],
  )
  const row = result.rows[0]
  if (!row) {
    throw new NotFoundError('The conversation was not found.')
  }

  await pool.query(
    'UPDATE agent_conversations SET updated_at = now() WHERE id = $1 AND user_id = $2',
    [conversationId, userId],
  )

  return toPublicMessage(row)
}

export function isAgentRole(value: string): value is AgentRole {
  return (AGENT_ROLES as readonly string[]).includes(value)
}
