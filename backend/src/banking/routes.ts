// Open-banking routes.
//
// The connection endpoints are authenticated and scoped to the signed-in user.
// The provider callback is reached by the browser after the bank
// authorization, so it always answers with a redirect back to the frontend and
// never with the JSON envelope. The simulated consent page only exists for the
// local mock provider.
import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { asRecord, readString } from '../common/validate.js'
import { requireUser } from '../auth/guard.js'
import type { BankProvider } from './types.js'
import {
  completeBankAuthorization,
  createBankConnection,
  getBankingOverview,
  listBankInstitutions,
  mapProviderError,
  reauthorizeBankConnection,
  requireBankConnection,
  revokeBankConnection,
  syncBankConnection,
} from './service.js'

const MOCK_AUTHORIZE_PATH = '/banking/mock/authorize'

export function registerBankingRoutes(
  app: FastifyInstance,
  context: AppContext,
  provider: BankProvider,
): void {
  const { db, config } = context

  app.get('/banking/overview', async (request, reply) => {
    const user = await requireUser(request, context)
    const overview = await getBankingOverview(db, config, provider, user.id)
    return sendOk(reply, { overview })
  })

  app.get('/banking/institutions', async (request, reply) => {
    await requireUser(request, context)
    const institutions = await listBankInstitutions(db, provider)
    return sendOk(reply, { institutions })
  })

  app.post('/banking/connections', async (request, reply) => {
    const user = await requireUser(request, context)
    const body = asRecord(request.body)
    const institutionId = readString(body, 'institutionId', { min: 1, max: 64 })
    const { connection, authorizationUrl } = await createBankConnection(
      db,
      config,
      provider,
      user.id,
      institutionId,
    )
    return sendOk(reply, { connection, authorizationUrl }, 201)
  })

  app.get('/banking/connections/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const connection = await requireBankConnection(db, user.id, id)
    return sendOk(reply, { connection })
  })

  app.post('/banking/connections/:id/sync', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const result = await syncBankConnection(db, config, provider, user.id, id)
    return sendOk(reply, { result })
  })

  // Re-starts the authorization for an existing connection, keeping its
  // accounts and previously imported bookings.
  app.post('/banking/connections/:id/reauthorize', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    const { connection, authorizationUrl } = await reauthorizeBankConnection(
      db,
      config,
      provider,
      user.id,
      id,
    )
    return sendOk(reply, { connection, authorizationUrl })
  })

  app.delete('/banking/connections/:id', async (request, reply) => {
    const user = await requireUser(request, context)
    const { id } = request.params as { id: string }
    await revokeBankConnection(db, config, provider, user.id, id)
    return sendOk(reply, { ok: true })
  })

  // The callback the provider redirects to. It is reached by a browser
  // navigation, so it answers with a redirect into the SPA and carries the
  // outcome as query parameters.
  app.get('/banking/callback', async (request, reply) => {
    const params = readQueryParams(request.query)
    const target = new URL('/accounts', config.appBaseUrl)
    try {
      const { connectionId, userId } = await completeBankAuthorization(db, config, provider, params)
      try {
        await syncBankConnection(db, config, provider, userId, connectionId)
        target.searchParams.set('banking', 'connected')
      } catch {
        // The connection is established; only the first import failed. The user
        // can retry the synchronisation from the accounts page.
        target.searchParams.set('banking', 'sync_failed')
      }
      target.searchParams.set('connection', connectionId)
    } catch (error) {
      const mapped = mapProviderError(error)
      target.searchParams.set('banking', params.error ? 'cancelled' : 'error')
      target.searchParams.set('reason', mapped.code)
    }
    return redirectTo(reply, target.toString())
  })

  // The simulated consent page of the local mock provider. It is only mounted
  // while the mock provider is active, so a real provider never exposes it.
  if (provider.id === 'mock') {
    app.get(MOCK_AUTHORIZE_PATH, async (request, reply) => {
      const params = readQueryParams(request.query)
      const html = await renderMockConsentPage(context, params)
      return reply
        .header('Cache-Control', 'no-store')
        .type('text/html; charset=utf-8')
        .send(html)
    })
  }
}

function redirectTo(reply: FastifyReply, location: string): FastifyReply {
  reply.header('Cache-Control', 'no-store')
  // 303 turns the callback navigation into a GET to the frontend.
  return reply.redirect(location, 303)
}

// Normalizes Fastify's query object into a plain string map. Only string values
// are kept; repeated parameters are reduced to their first value.
function readQueryParams(query: unknown): Record<string, string> {
  const params: Record<string, string> = {}
  if (typeof query !== 'object' || query === null) {
    return params
  }
  for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
    if (typeof value === 'string') params[key] = value
    else if (Array.isArray(value) && typeof value[0] === 'string') params[key] = value[0]
  }
  return params
}

// --- simulated consent page -------------------------------------------------

async function renderMockConsentPage(
  context: AppContext,
  params: Record<string, string>,
): Promise<string> {
  const { db, config } = context
  const state = params.state
  const institutionExternalId = params.institution
  const redirectUri = params.redirect_uri

  if (!state || !institutionExternalId || !redirectUri) {
    return messagePage('Unvollständige Anfrage', 'Die Autorisierungsanfrage ist unvollständig.')
  }
  // The callback target is fixed; anything else is rejected so the simulated
  // page can never be used as an open redirect.
  if (redirectUri !== config.openBanking.redirectUri) {
    return messagePage('Ungültige Anfrage', 'Die Callback-Adresse ist nicht zulässig.')
  }

  const nameResult = await db.query<{ name: string }>(
    `SELECT name FROM bank_institutions WHERE provider = 'mock' AND external_id = $1`,
    [institutionExternalId],
  )
  const name = nameResult.rows[0]?.name ?? institutionExternalId

  // The code carries the institution reference so the provider can reproduce
  // the institution-specific behaviour on completion.
  const code = `mockcode_${institutionExternalId}_${randomBytes(12).toString('hex')}`
  const approveUrl = new URL(redirectUri)
  approveUrl.searchParams.set('state', state)
  approveUrl.searchParams.set('code', code)
  const cancelUrl = new URL(redirectUri)
  cancelUrl.searchParams.set('state', state)
  cancelUrl.searchParams.set('error', 'USER_CANCELLED')

  return consentPage(name, approveUrl.toString(), cancelUrl.toString())
}

function consentPage(institutionName: string, approveUrl: string, cancelUrl: string): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kontozugriff bestätigen</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
         background: #0f0a17; color: #f4f0fa; padding: 24px; }
  .card { width: 100%; max-width: 420px; background: #170f22; border: 1px solid #2a1d3d;
          border-radius: 20px; padding: 32px; box-shadow: 0 20px 60px rgba(0,0,0,.45); }
  .badge { display: inline-block; font-size: 12px; letter-spacing: .08em; text-transform: uppercase;
           color: #c77dff; margin-bottom: 16px; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  p { color: #b9a9cf; line-height: 1.5; font-size: 14px; margin: 0 0 24px; }
  .actions { display: grid; gap: 12px; }
  a { text-decoration: none; text-align: center; padding: 14px 18px; border-radius: 12px;
      font-weight: 600; font-size: 15px; }
  .approve { background: #9d4edd; color: #fff; }
  .approve:hover { background: #b565f5; }
  .cancel { background: transparent; color: #b9a9cf; border: 1px solid #2a1d3d; }
  .note { margin-top: 24px; font-size: 12px; color: #7d6b95; }
</style>
</head>
<body>
  <div class="card">
    <span class="badge">Mock-Sandbox</span>
    <h1>Kontozugriff bestätigen</h1>
    <p><strong>${escapeHtml(institutionName)}</strong> soll PAEONIA Lesezugriff auf deine
       Kontoinformationen, Kontostände und Transaktionen gewähren. Es werden keine Zahlungen
       ausgelöst.</p>
    <div class="actions">
      <a class="approve" href="${escapeHtml(approveUrl)}">Zugriff erlauben</a>
      <a class="cancel" href="${escapeHtml(cancelUrl)}">Abbrechen</a>
    </div>
    <p class="note">Diese Seite gehört zum lokalen Test-Provider und ist nur in der
       Entwicklungsumgebung verfügbar.</p>
  </div>
</body>
</html>`
}

function messagePage(title: string, message: string): string {
  return `<!doctype html>
<html lang="de">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="font-family: sans-serif; background:#0f0a17; color:#f4f0fa; padding:40px">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(message)}</p>
</body>
</html>`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
