// Administration of federated sign-in providers.
//
// Providers are added and edited here; the secrets are stored encrypted by the
// backend and never returned, so an empty secret field means "leave unchanged".
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../../lib/api'
import type {
  AdminProvider,
  CreateProviderInput,
  ProviderKind,
  ProviderPreset,
  UpdateProviderInput,
} from '../../lib/api'
import { Select } from '../../components/ui/Select'
import { PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'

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
  const [form, setForm] = useState<ProviderForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)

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

  function startEditing(provider: AdminProvider): void {
    setEditingId(provider.id)
    setError(null)
    setForm({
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
    })
  }

  function resetForm(): void {
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      if (editingId === null) {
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
        await api.updateProvider(editingId, input)
      }
      resetForm()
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
      if (editingId === provider.id) resetForm()
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <form className="card mb-8 space-y-4 p-6" onSubmit={handleSubmit}>
        <h2 className="text-sm font-semibold uppercase text-muted">
          {editingId === null ? t('admin.providers.addTitle') : t('admin.providers.editTitle')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="provider-kind">
              {t('admin.providers.fields.type')}
            </label>
            <Select
              id="provider-kind"
              value={form.kind}
              disabled={editingId !== null}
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
              className="input"
              type="text"
              required
              disabled={editingId !== null}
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
              className="input"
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
                editingId === null ? '' : t('admin.providers.fields.clientSecretKeepHint')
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
              className="input"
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
              className="input"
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
              className="input"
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
              className="input"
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
              className="input"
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
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {editingId === null ? t('admin.providers.add') : t('admin.providers.save')}
          </button>
          {editingId !== null && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={resetForm}>
              {t('admin.providers.cancel')}
            </button>
          )}
        </div>
      </form>

      {loading ? (
        <div className="card p-6">
          <PanelSkeleton rows={4} />
        </div>
      ) : providers.length === 0 ? (
        <div className="card p-6">
          <PanelMessage title={t('admin.providers.empty')} />
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">{t('admin.providers.table.name')}</th>
                <th className="px-4 py-3">{t('admin.providers.table.slug')}</th>
                <th className="px-4 py-3">{t('admin.providers.table.type')}</th>
                <th className="px-4 py-3">{t('admin.providers.table.secret')}</th>
                <th className="px-4 py-3">{t('admin.providers.table.status')}</th>
                <th className="px-4 py-3 text-right">{t('admin.providers.table.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((provider) => (
                <tr key={provider.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-foreground">{provider.displayName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{provider.slug}</td>
                  <td className="px-4 py-3 text-muted">{provider.kind}</td>
                  <td className="px-4 py-3 text-muted">
                    {provider.hasClientSecret
                      ? t('admin.providers.secretSet')
                      : t('admin.providers.secretMissing')}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${provider.enabled ? 'badge-success' : 'badge-neutral'}`}>
                      {provider.enabled
                        ? t('admin.providers.enabled')
                        : t('admin.providers.disabled')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => startEditing(provider)}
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
    </div>
  )
}
