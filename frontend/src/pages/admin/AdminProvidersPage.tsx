// Administration of federated sign-in providers.
//
// Providers are listed here; adding and editing happen in a dialog. The secrets
// are stored encrypted by the backend and never returned, so an empty secret
// field means "leave unchanged".
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type {
  AdminProvider,
  CreateProviderInput,
  ProviderKind,
  ProviderPreset,
  UpdateProviderInput,
} from '../../lib/api'
import { Select } from '../../components/ui/Select'
import { Panel, PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'
import { Dialog } from '../../components/ui/Dialog'

interface ProviderForm {
  kind: ProviderKind
  slug: string
  displayName: string
  clientId: string
  clientSecret: string
  scopes: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string
  issuer: string
  enabled: boolean
}

const EMPTY_FORM: ProviderForm = {
  kind: 'oidc',
  slug: '',
  displayName: '',
  clientId: '',
  clientSecret: '',
  scopes: 'openid email profile',
  authorizationEndpoint: '',
  tokenEndpoint: '',
  userinfoEndpoint: '',
  issuer: '',
  enabled: true,
}

export function AdminProvidersPage() {
  const { t } = useTranslation()
  const [providers, setProviders] = useState<AdminProvider[]>([])
  const [presets, setPresets] = useState<ProviderPreset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // `null` keeps the dialog closed; an id edits that provider, while an empty
  // string opens the dialog for a new one.
  const [dialogFor, setDialogFor] = useState<string | null>(null)

  const load = useCallback((): Promise<void> => {
    return Promise.all([api.listAdminProviders(), api.getProviderPresets()])
      .then(([providerResult, presetResult]) => {
        setProviders(providerResult.providers)
        setPresets(presetResult.presets)
        setError(null)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const editing = dialogFor === null ? null : providers.find((p) => p.id === dialogFor) ?? null

  async function handleSubmit(form: ProviderForm): Promise<void> {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      if (editing === null) {
        const input: CreateProviderInput = {
          slug: form.slug.trim(),
          displayName: form.displayName.trim(),
          kind: form.kind,
          enabled: form.enabled,
          clientId: form.clientId.trim(),
          scopes: form.scopes.trim(),
          authorizationEndpoint: form.authorizationEndpoint.trim(),
          tokenEndpoint: form.tokenEndpoint.trim(),
          userinfoEndpoint: form.userinfoEndpoint.trim(),
          issuer: form.issuer.trim(),
        }
        if (form.clientSecret.length > 0) input.clientSecret = form.clientSecret
        await api.createProvider(input)
      } else {
        const input: UpdateProviderInput = {
          displayName: form.displayName.trim(),
          enabled: form.enabled,
          clientId: form.clientId.trim(),
          scopes: form.scopes.trim(),
          authorizationEndpoint: form.authorizationEndpoint.trim(),
          tokenEndpoint: form.tokenEndpoint.trim(),
          userinfoEndpoint: form.userinfoEndpoint.trim(),
          issuer: form.issuer.trim(),
        }
        if (form.clientSecret.length > 0) input.clientSecret = form.clientSecret
        await api.updateProvider(editing.id, input)
      }
      setDialogFor(null)
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(provider: AdminProvider): Promise<void> {
    const confirmed = window.confirm(
      t('admin.providers.confirmDelete', { name: provider.displayName }),
    )
    if (!confirmed) return
    setError(null)
    setBusy(true)
    try {
      await api.deleteProvider(provider.id)
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error !== null && dialogFor === null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      <Panel
        title={t('admin.providers.listTitle')}
        description={t('admin.providers.listDescription')}
        action={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setDialogFor('')}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('admin.providers.add')}
          </button>
        }
      >
        {loading ? (
          <PanelSkeleton rows={4} />
        ) : providers.length === 0 ? (
          <PanelMessage title={t('admin.providers.empty')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">{t('admin.providers.table.name')}</th>
                  <th className="px-3 py-2">{t('admin.providers.table.slug')}</th>
                  <th className="px-3 py-2">{t('admin.providers.table.type')}</th>
                  <th className="px-3 py-2">{t('admin.providers.table.secret')}</th>
                  <th className="px-3 py-2">{t('admin.providers.table.status')}</th>
                  <th className="px-3 py-2 text-right">{t('admin.providers.table.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((provider) => (
                  <tr key={provider.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-medium text-foreground">
                      {provider.displayName}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-muted">{provider.slug}</td>
                    <td className="px-3 py-3 text-muted">{provider.kind}</td>
                    <td className="px-3 py-3 text-muted">
                      {provider.hasClientSecret
                        ? t('admin.providers.secretSet')
                        : t('admin.providers.secretMissing')}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`badge ${provider.enabled ? 'badge-success' : 'badge-neutral'}`}
                      >
                        {provider.enabled
                          ? t('admin.providers.enabled')
                          : t('admin.providers.disabled')}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setDialogFor(provider.id)}
                        >
                          {t('admin.providers.edit')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => void handleDelete(provider)}
                        >
                          {t('admin.providers.delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {dialogFor !== null && (
        <ProviderDialog
          provider={editing}
          presets={presets}
          busy={busy}
          error={error}
          onClose={() => {
            setDialogFor(null)
            setError(null)
          }}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  )
}

// The create/edit form, shown in a dialog.
function ProviderDialog({
  provider,
  presets,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  provider: AdminProvider | null
  presets: ProviderPreset[]
  busy: boolean
  error: string | null
  onClose: () => void
  onSubmit: (form: ProviderForm) => Promise<void>
}) {
  const { t } = useTranslation()
  const [form, setForm] = useState<ProviderForm>(
    provider === null
      ? EMPTY_FORM
      : {
          kind: provider.kind,
          slug: provider.slug,
          displayName: provider.displayName,
          clientId: provider.clientId,
          clientSecret: '',
          scopes: provider.scopes,
          authorizationEndpoint: provider.authorizationEndpoint,
          tokenEndpoint: provider.tokenEndpoint,
          userinfoEndpoint: provider.userinfoEndpoint ?? '',
          issuer: provider.issuer ?? '',
          enabled: provider.enabled,
        },
  )

  // Fills the endpoint and scope fields from the selected kind's template.
  function applyPreset(kind: ProviderKind): void {
    const preset = presets.find((entry) => entry.kind === kind)
    setForm((current) => ({
      ...current,
      kind,
      scopes: preset?.scopes ?? current.scopes,
      authorizationEndpoint: preset?.authorizationEndpoint ?? '',
      tokenEndpoint: preset?.tokenEndpoint ?? '',
      userinfoEndpoint: preset?.userinfoEndpoint ?? '',
      issuer: preset?.issuer ?? '',
    }))
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    void onSubmit(form)
  }

  return (
    <Dialog
      title={provider === null ? t('admin.providers.addTitle') : t('admin.providers.editTitle')}
      onClose={onClose}
      size="lg"
    >
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="provider-kind">
              {t('admin.providers.fields.type')}
            </label>
            <Select
              id="provider-kind"
              value={form.kind}
              disabled={provider !== null}
              onChange={(value) => applyPreset(value as ProviderKind)}
              options={presets.map((preset) => ({ value: preset.kind, label: preset.label }))}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-slug">
              {t('admin.providers.fields.slug')}
            </label>
            <input
              id="provider-slug"
              className="input font-mono"
              type="text"
              required
              disabled={provider !== null}
              placeholder={t('admin.providers.fields.slugPlaceholder')}
              value={form.slug}
              onChange={(event) => setForm({ ...form, slug: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-name">
              {t('admin.providers.fields.displayName')}
            </label>
            <input
              id="provider-name"
              className="input"
              type="text"
              required
              placeholder={t('admin.providers.fields.displayNamePlaceholder')}
              value={form.displayName}
              onChange={(event) => setForm({ ...form, displayName: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-client-id">
              {t('admin.providers.fields.clientId')}
            </label>
            <input
              id="provider-client-id"
              className="input font-mono"
              type="text"
              required
              value={form.clientId}
              onChange={(event) => setForm({ ...form, clientId: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-client-secret">
              {t('admin.providers.fields.clientSecret')}
            </label>
            <input
              id="provider-client-secret"
              className="input"
              type="password"
              autoComplete="new-password"
              placeholder={
                provider === null ? '' : t('admin.providers.fields.clientSecretKeepHint')
              }
              value={form.clientSecret}
              onChange={(event) => setForm({ ...form, clientSecret: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-scopes">
              {t('admin.providers.fields.scopes')}
            </label>
            <input
              id="provider-scopes"
              className="input font-mono"
              type="text"
              value={form.scopes}
              onChange={(event) => setForm({ ...form, scopes: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="provider-auth-endpoint">
              {t('admin.providers.fields.authorizationEndpoint')}
            </label>
            <input
              id="provider-auth-endpoint"
              className="input font-mono"
              type="url"
              required
              value={form.authorizationEndpoint}
              onChange={(event) => setForm({ ...form, authorizationEndpoint: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-token-endpoint">
              {t('admin.providers.fields.tokenEndpoint')}
            </label>
            <input
              id="provider-token-endpoint"
              className="input font-mono"
              type="url"
              required
              value={form.tokenEndpoint}
              onChange={(event) => setForm({ ...form, tokenEndpoint: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-userinfo-endpoint">
              {t('admin.providers.fields.userinfoEndpoint')}
            </label>
            <input
              id="provider-userinfo-endpoint"
              className="input font-mono"
              type="url"
              value={form.userinfoEndpoint}
              onChange={(event) => setForm({ ...form, userinfoEndpoint: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="provider-issuer">
              {t('admin.providers.fields.issuer')}
            </label>
            <input
              id="provider-issuer"
              className="input font-mono"
              type="url"
              value={form.issuer}
              onChange={(event) => setForm({ ...form, issuer: event.target.value })}
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="accent-primary"
                checked={form.enabled}
                onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
              />
              {t('admin.providers.fields.enabled')}
            </label>
          </div>
        </div>
        {error !== null && (
          <p className="alert-danger" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            {t('admin.providers.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {provider === null ? t('admin.providers.add') : t('admin.providers.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
