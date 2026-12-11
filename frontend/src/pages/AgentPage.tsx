// The PAEONIA Financial Agent.
//
// The page is honest about the state of the agent. While no reasoning model is
// installed it says so and keeps the composer closed instead of pretending to
// answer. Conversations and messages are real and persisted, and every block of
// an answer (metrics, a table, a chart, its sources) is rendered from the
// controlled payload the backend stored, so neither a model nor an import can
// inject markup and no figure is invented in the interface.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, PanelLeft, Plus, Send, Sparkles, Trash2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import { api } from '../lib/api'
import type {
  AgentChart,
  AgentConversation,
  AgentMessage,
  AgentMessagePayload,
  AgentRole,
  AgentStatus,
} from '../lib/api'
import { useChartTheme } from '../lib/chartTheme'
import { formatDate } from '../lib/format'
import { resolveLanguage } from '../i18n/languages'
import { PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'

export function AgentPage() {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState<Loadable<AgentStatus>>(loadingState)
  const [conversations, setConversations] = useState<Loadable<AgentConversation[]>>(loadingState)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [thread, setThread] = useState<Loadable<AgentMessage[]>>(loadingState)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [listOpen, setListOpen] = useState(false)

  const loadStatus = useCallback((): Promise<void> => {
    return api
      .getAgentStatus()
      .then((result) => {
        setStatus({ status: 'ready', data: result, error: null })
      })
      .catch(() => {
        setStatus({ status: 'error', data: null, error: t('app.agent.errors.load') })
      })
  }, [t])

  const loadConversations = useCallback((): Promise<void> => {
    return api
      .listAgentConversations()
      .then((result) => {
        setConversations({ status: 'ready', data: result.conversations, error: null })
        // Open the most recent conversation when none is selected yet.
        setActiveId((previous) => previous ?? (result.conversations[0]?.id ?? null))
      })
      .catch(() => {
        setConversations({ status: 'error', data: null, error: t('app.agent.errors.load') })
      })
  }, [t])

  const loadThread = useCallback(
    (id: string): Promise<void> => {
      return api
        .getAgentConversation(id)
        .then((result) => {
          setThread({ status: 'ready', data: result.messages, error: null })
        })
        .catch(() => {
          setThread({ status: 'error', data: null, error: t('app.agent.thread.error') })
        })
    },
    [t],
  )

  useEffect(() => {
    void loadStatus()
    void loadConversations()
  }, [loadStatus, loadConversations])

  useEffect(() => {
    if (activeId === null) return
    void loadThread(activeId)
  }, [activeId, loadThread])

  const canChat = status.status === 'ready' && status.data?.available === true
  const activeConversation =
    (conversations.data ?? []).find((conversation) => conversation.id === activeId) ?? null
  // No open conversation or an empty one both show the same prompt and examples.
  const threadEmpty =
    activeId === null || (thread.status === 'ready' && (thread.data ?? []).length === 0)

  // Opens another conversation and shows the loading state straight away.
  function selectConversation(id: string): void {
    if (id === activeId) return
    setThread(loadingState())
    setActionError(null)
    setActiveId(id)
  }

  async function createConversation(): Promise<void> {
    if (!canChat) return
    setActionError(null)
    try {
      const result = await api.createAgentConversation()
      setConversations((previous) => ({
        status: 'ready',
        data: [result.conversation, ...(previous.data ?? [])],
        error: null,
      }))
      setThread({ status: 'ready', data: [], error: null })
      setActiveId(result.conversation.id)
      setListOpen(false)
    } catch {
      setActionError(t('app.agent.errors.create'))
    }
  }

  async function deleteConversation(id: string): Promise<void> {
    if (!window.confirm(t('app.agent.conversations.deleteConfirm'))) return
    setActionError(null)
    try {
      await api.deleteAgentConversation(id)
      setConversations((previous) => ({
        status: 'ready',
        data: (previous.data ?? []).filter((conversation) => conversation.id !== id),
        error: null,
      }))
      if (activeId === id) setActiveId(null)
    } catch {
      setActionError(t('app.agent.errors.delete'))
    }
  }

  // Sends one message in the open conversation. A message can only be sent when
  // a model is installed and a conversation is open; the reply is appended as it
  // was actually stored, including an honest error state.
  async function sendMessage(): Promise<void> {
    const content = input.trim()
    if (content === '' || activeId === null || sending || !canChat) return
    setSending(true)
    setActionError(null)
    try {
      const result = await api.sendAgentMessage(activeId, content, resolveLanguage(i18n.language))
      setInput('')
      setThread((previous) => ({
        status: 'ready',
        data: [...(previous.data ?? []), result.message, result.reply],
        error: null,
      }))
      void loadConversations()
    } catch {
      setActionError(t('app.agent.errors.send'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('app.agent.title')}
          </h1>
          {status.status === 'ready' && status.data !== null && (
            <span className={`badge ${status.data.available ? 'badge-success' : 'badge-neutral'}`}>
              {status.data.available
                ? t('app.agent.status.available')
                : t('app.agent.status.unavailable')}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-sm text-muted">{t('app.agent.subtitle')}</p>
        {status.status === 'ready' && status.data !== null && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
            {status.data.model !== null && (
              <span className="tabular">
                {t('app.agent.status.modelHint', { model: status.data.model })}
              </span>
            )}
            <span>{t('app.agent.status.toolsHint', { count: status.data.toolCount })}</span>
          </p>
        )}
      </header>

      {status.status === 'error' && (
        <div className="alert-danger" role="alert">
          {t('app.agent.errors.load')}
        </div>
      )}

      {status.status === 'ready' && status.data !== null && !status.data.available && (
        <section className="card">
          <div className="panel-body flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">
                {t('app.agent.unavailable.title')}
              </h2>
            </div>
            <p className="text-sm text-muted">{t('app.agent.unavailable.body')}</p>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ConversationList
          conversations={conversations}
          activeId={activeId}
          canChat={canChat}
          className={listOpen ? '' : 'hidden lg:block'}
          onSelect={selectConversation}
          onCreate={createConversation}
          onDelete={deleteConversation}
          onReload={loadConversations}
        />

        <section className="card flex min-h-[28rem] flex-col">
          <div className="panel-head">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 className="panel-title truncate">
                {activeConversation === null
                  ? t('app.agent.title')
                  : (activeConversation.title ?? t('app.agent.conversations.untitled'))}
              </h2>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm lg:hidden"
              aria-expanded={listOpen}
              onClick={() => setListOpen((open) => !open)}
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
              {listOpen
                ? t('app.agent.conversations.hide')
                : t('app.agent.conversations.show')}
            </button>
          </div>

          <div className="panel-body flex-1">
            {threadEmpty ? (
              <EmptyThread disabled={!canChat} onExample={setInput} />
            ) : thread.status === 'loading' ? (
              <PanelSkeleton rows={4} />
            ) : thread.status === 'error' ? (
              <PanelError
                message={t('app.agent.thread.error')}
                retryLabel={t('app.agent.errors.retry')}
                onRetry={() => void loadThread(activeId)}
              />
            ) : (
              <ul className="space-y-4">
                {(thread.data ?? []).map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}
                {sending && (
                  <li className="flex items-center gap-2 text-sm text-subtle">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    {t('app.agent.thread.thinking')}
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="border-t border-border p-4">
            <label className="label" htmlFor="agent-composer">
              {t('app.agent.composer.label')}
            </label>
            <textarea
              id="agent-composer"
              className="input min-h-[4.5rem] resize-y"
              placeholder={t('app.agent.composer.placeholder')}
              value={input}
              disabled={!canChat || activeId === null || sending}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  void sendMessage()
                }
              }}
            />
            {actionError !== null && (
              <p className="field-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-subtle">{t('app.agent.composer.hint')}</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!canChat || activeId === null || sending || input.trim() === ''}
                onClick={() => void sendMessage()}
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                {t('app.agent.composer.send')}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

// The list of conversations, newest first. A conversation opens on click and can
// be removed; nothing here is deleted without the confirmation above.
function ConversationList({
  conversations,
  activeId,
  canChat,
  className,
  onSelect,
  onCreate,
  onDelete,
  onReload,
}: {
  conversations: Loadable<AgentConversation[]>
  activeId: string | null
  canChat: boolean
  className: string
  onSelect: (id: string) => void
  onCreate: () => void
  onDelete: (id: string) => void
  onReload: () => void
}) {
  const { t } = useTranslation()
  const items = conversations.data ?? []

  return (
    <section className={className === '' ? 'card' : `card ${className}`}>
      <div className="panel-head">
        <h2 className="panel-title">{t('app.agent.conversations.title')}</h2>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={!canChat}
          onClick={onCreate}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('app.agent.conversations.new')}
        </button>
      </div>
      <div className="panel-body">
        {conversations.status === 'loading' ? (
          <PanelSkeleton rows={3} />
        ) : conversations.status === 'error' ? (
          <PanelError
            message={t('app.agent.errors.load')}
            retryLabel={t('app.agent.errors.retry')}
            onRetry={onReload}
          />
        ) : items.length === 0 ? (
          <PanelMessage title={t('app.agent.conversations.empty')} />
        ) : (
          <ul className="space-y-1.5">
            {items.map((conversation) => {
              const active = conversation.id === activeId
              return (
                <li key={conversation.id} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    onClick={() => onSelect(conversation.id)}
                    aria-current={active ? 'true' : undefined}
                    className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-primary/40 bg-primary/10'
                        : 'border-transparent hover:bg-surface-elevated'
                    }`}
                  >
                    <p className="truncate text-sm font-medium text-foreground">
                      {conversation.title ?? t('app.agent.conversations.untitled')}
                    </p>
                    <p className="mt-0.5 text-xs text-subtle">
                      {t('app.agent.conversations.count', { count: conversation.messageCount })}
                      {' · '}
                      {formatDate(conversation.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    className="icon-button shrink-0"
                    onClick={() => onDelete(conversation.id)}
                    aria-label={t('app.agent.conversations.delete')}
                    title={t('app.agent.conversations.delete')}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

// The prompt shown in an empty conversation: a short hint plus example questions
// that fill the composer.
function EmptyThread({ disabled, onExample }: { disabled: boolean; onExample: (text: string) => void }) {
  const { t } = useTranslation()
  const examples = [
    t('app.agent.examples.spending'),
    t('app.agent.examples.cashflow'),
    t('app.agent.examples.categories'),
    t('app.agent.examples.search'),
  ]

  return (
    <div className="py-8 text-center">
      <p className="text-sm font-medium text-muted">{t('app.agent.thread.emptyTitle')}</p>
      <p className="mt-1 text-xs text-subtle">{t('app.agent.thread.emptyHint')}</p>
      <div className="mt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-subtle">
          {t('app.agent.examples.title')}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={disabled}
              onClick={() => onExample(example)}
            >
              {example}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// One message. The role decides the alignment; an assistant answer carries its
// controlled blocks below the text.
function MessageBubble({ message }: { message: AgentMessage }) {
  const { t, i18n } = useTranslation()
  const isUser = message.role === 'user'
  const labels: Record<AgentRole, string> = {
    user: t('app.agent.thread.you'),
    assistant: t('app.agent.thread.assistant'),
    system: t('app.agent.thread.system'),
  }
  const label = labels[message.role]

  return (
    <li className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl border px-4 py-3 text-sm ${
          isUser
            ? 'border-primary/30 bg-primary/10 text-foreground'
            : 'border-border bg-surface-elevated text-foreground'
        }`}
      >
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
        <p className="whitespace-pre-wrap break-words">{message.content}</p>
        {message.payload !== null && <MessageBlocks payload={message.payload} />}
        <p className="mt-2 text-xs text-subtle">{messageTime(message.createdAt, i18n.language)}</p>
      </div>
    </li>
  )
}

// The structured part of an assistant answer. Each block is optional and renders
// only from the controlled payload, never from markup.
function MessageBlocks({ payload }: { payload: AgentMessagePayload }) {
  const { t } = useTranslation()
  const metrics = payload.metrics ?? []
  const table = payload.table
  const chart = payload.chart
  const sources = payload.sources ?? []
  const hasBlocks =
    metrics.length > 0 || table !== undefined || chart !== undefined || sources.length > 0

  if (!hasBlocks) return null

  return (
    <div className="mt-3 space-y-4">
      {metrics.length > 0 && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {metrics.map((metric, index) => (
            <div
              key={`${metric.label}-${index}`}
              className="rounded-lg border border-border bg-surface p-2.5"
            >
              <dt className="text-xs text-subtle">{metric.label}</dt>
              <dd className="tabular mt-0.5 text-sm font-semibold text-foreground">
                {metric.unit === undefined ? metric.value : `${metric.value} ${metric.unit}`}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {table !== undefined && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[20rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-subtle">
                {table.columns.map((column, index) => (
                  <th key={`${column}-${index}`} scope="col" className="px-3 py-2 font-medium">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-border last:border-0">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-3 py-2 text-foreground">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {chart !== undefined && <MessageChart chart={chart} />}

      {sources.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-subtle">
            {t('app.agent.blocks.sources')}
          </p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {sources.map((source) => (
              <li key={source} className="badge badge-neutral">
                {source}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-subtle">{t('app.agent.blocks.sourcesHint')}</p>
        </div>
      )}
    </div>
  )
}

// A chart built from a controlled series. The same values are repeated in a
// visually hidden table so the graphic stays available to screen readers.
function MessageChart({ chart }: { chart: AgentChart }) {
  const chartTheme = useChartTheme()
  const series = chart.series
  const first = series[0]
  const data = (first?.points ?? []).map((point, index) => {
    const row: Record<string, string | number> = { label: point.label }
    for (const entry of series) {
      row[entry.name] = Number(entry.points[index]?.value ?? 0)
    }
    return row
  })
  const colors = chartTheme.series

  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      {chart.title !== undefined && (
        <p className="mb-2 text-xs font-medium text-muted">{chart.title}</p>
      )}
      <div className="h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'bar' ? (
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke={chartTheme.grid} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: chartTheme.axis, fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fill: chartTheme.axis, fontSize: 11 }}
              />
              <Tooltip cursor={{ fill: chartTheme.grid }} content={chartTooltip} />
              {series.map((entry, index) => (
                <Bar
                  key={entry.name}
                  dataKey={entry.name}
                  fill={colors[index % colors.length] ?? chartTheme.net}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          ) : (
            <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke={chartTheme.grid} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tick={{ fill: chartTheme.axis, fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{ fill: chartTheme.axis, fontSize: 11 }}
              />
              <Tooltip cursor={{ stroke: chartTheme.grid }} content={chartTooltip} />
              {series.map((entry, index) => (
                <Line
                  key={entry.name}
                  dataKey={entry.name}
                  type="monotone"
                  stroke={colors[index % colors.length] ?? chartTheme.net}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>{chart.title ?? chart.series.map((entry) => entry.name).join(', ')}</caption>
        <thead>
          <tr>
            <th scope="col" aria-hidden="true" />
            {series.map((entry) => (
              <th key={entry.name} scope="col">
                {entry.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(first?.points ?? []).map((point, index) => (
            <tr key={`${point.label}-${index}`}>
              <th scope="row">{point.label}</th>
              {series.map((entry) => (
                <td key={entry.name}>{entry.points[index]?.value ?? ''}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The hover card of the chart, styled with the product's own surface tokens.
function AgentChartTooltip({ active, payload, label }: TooltipContentProps) {
  if (active !== true || payload === undefined || payload.length === 0) {
    return null
  }
  return (
    <div className="rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs shadow-pop">
      {label !== undefined && <p className="font-semibold text-foreground">{String(label)}</p>}
      <ul className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <li key={String(entry.dataKey)} className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color }}
              aria-hidden="true"
            />
            <span className="text-muted">{String(entry.name)}</span>
            <span className="tabular font-medium text-foreground">{String(entry.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const chartTooltip = (props: TooltipContentProps) => <AgentChartTooltip {...props} />

// A compact timestamp for a message, with date and time.
function messageTime(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(date)
}
