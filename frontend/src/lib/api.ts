// HTTP client for the PAEONIA backend API.
//
// Every response uses a uniform envelope:
//   success: { success: true, data }
//   error:   { success: false, error, code, requestId }
// The session is carried in an httpOnly cookie, so all requests send
// credentials and no token is handled in the client.

export type AccountType =
  | 'checking'
  | 'savings'
  | 'cash'
  | 'credit'
  | 'investment'
  | 'other'

export const ACCOUNT_TYPES: readonly AccountType[] = [
  'checking',
  'savings',
  'cash',
  'credit',
  'investment',
  'other',
]

export interface User {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  createdAt: string
}

export interface Account {
  id: string
  name: string
  type: AccountType
  currency: string
  openingBalance: string
  balance: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Transaction {
  id: string
  accountId: string
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
  createdAt: string
  updatedAt: string
}

export interface ImportError {
  line: number
  message: string
}

export interface ImportResult {
  imported: number
  skipped: number
  failed: number
  errors: ImportError[]
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  password: string
  displayName?: string
}

export interface CreateAccountInput {
  name: string
  type?: AccountType
  currency?: string
  openingBalance?: string
}

export interface UpdateAccountInput {
  name?: string
  type?: AccountType
  currency?: string
  archived?: boolean
}

export interface CreateTransactionInput {
  accountId: string
  bookedAt: string
  amount: string
  description?: string | null
  counterparty?: string | null
  category?: string | null
}

export interface UpdateTransactionInput {
  bookedAt?: string
  amount?: string
  description?: string | null
  counterparty?: string | null
  category?: string | null
}

export interface TransactionQuery {
  accountId?: string
  from?: string
  to?: string
  limit?: number
  offset?: number
}

// Error raised for any failed request, carrying the backend error code.
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly requestId: string | undefined

  constructor(message: string, code: string, status: number, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.requestId = requestId
  }
}

interface ApiSuccess<T> {
  success: true
  data: T
}

interface ApiErrorBody {
  success: false
  error: string
  code: string
  requestId: string
}

type QueryValue = string | number | undefined | null

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
}

const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

// Invoked whenever the backend rejects a request as unauthenticated (401).
// The session layer uses it to drop a session that has expired.
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiSuccess(value: unknown): value is ApiSuccess<unknown> {
  return isRecord(value) && value.success === true
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return isRecord(value) && value.success === false && typeof value.error === 'string'
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query } = options
  const url = new URL(path, API_BASE_URL)

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      url.searchParams.set(key, String(value))
    }
  }

  const response = await fetch(url.toString(), {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  let payload: unknown = null
  const text = await response.text()
  if (text.length > 0) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (isApiErrorBody(payload)) {
    if (response.status === 401) {
      unauthorizedHandler?.()
    }
    throw new ApiError(payload.error, payload.code, response.status, payload.requestId)
  }
  if (!response.ok) {
    throw new ApiError(`Request failed with status ${response.status}.`, 'http_error', response.status)
  }
  if (isApiSuccess(payload)) {
    return payload.data as T
  }
  throw new ApiError('The server returned an unexpected response.', 'invalid_response', response.status)
}

// Extracts a user-facing message from an unknown thrown value.
export function getErrorMessage(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message
  if (cause instanceof Error) return cause.message
  return 'Something went wrong.'
}

export const api = {
  register(input: RegisterInput): Promise<{ user: User; nextStep: string }> {
    return request('/auth/register', { method: 'POST', body: input })
  },
  login(input: LoginInput): Promise<{ user: User }> {
    return request('/auth/login', { method: 'POST', body: input })
  },
  logout(): Promise<{ ok: true }> {
    return request('/auth/logout', { method: 'POST' })
  },
  getSession(): Promise<{ authenticated: boolean; user: User | null }> {
    return request('/auth/session')
  },
  me(): Promise<{ user: User }> {
    return request('/auth/me')
  },

  listAccounts(): Promise<{ accounts: Account[] }> {
    return request('/accounts')
  },
  createAccount(input: CreateAccountInput): Promise<{ account: Account }> {
    return request('/accounts', { method: 'POST', body: input })
  },
  getAccount(id: string): Promise<{ account: Account }> {
    return request(`/accounts/${encodeURIComponent(id)}`)
  },
  updateAccount(id: string, input: UpdateAccountInput): Promise<{ account: Account }> {
    return request(`/accounts/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteAccount(id: string): Promise<{ ok: true }> {
    return request(`/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  listTransactions(query: TransactionQuery = {}): Promise<{ transactions: Transaction[]; total: number }> {
    return request('/transactions', {
      query: {
        accountId: query.accountId,
        from: query.from,
        to: query.to,
        limit: query.limit,
        offset: query.offset,
      },
    })
  },
  createTransaction(input: CreateTransactionInput): Promise<{ transaction: Transaction }> {
    return request('/transactions', { method: 'POST', body: input })
  },
  getTransaction(id: string): Promise<{ transaction: Transaction }> {
    return request(`/transactions/${encodeURIComponent(id)}`)
  },
  updateTransaction(id: string, input: UpdateTransactionInput): Promise<{ transaction: Transaction }> {
    return request(`/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteTransaction(id: string): Promise<{ ok: true }> {
    return request(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  importCsv(input: { accountId: string; content: string }): Promise<ImportResult> {
    return request('/import/csv', { method: 'POST', body: input })
  },
}
