// Built-in provider presets.
//
// A preset only fills in default endpoints and scopes; the operator supplies
// the client credentials through the administration area. The generic `oidc`
// preset is an empty template for any compliant provider.
export type ProviderKind = 'google' | 'github' | 'microsoft' | 'apple' | 'oidc'

export const PROVIDER_KINDS: readonly ProviderKind[] = [
  'google',
  'github',
  'microsoft',
  'apple',
  'oidc',
]

export interface ProviderPreset {
  kind: ProviderKind
  label: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string | null
  issuer: string | null
  scopes: string
  // Apple requires the `form_post` response mode and delivers the email only in
  // the id_token; GitHub has no userinfo endpoint that reports verified emails.
  usesFormPost: boolean
  emailFromIdToken: boolean
  description: string
}

export const PROVIDER_PRESETS: Record<ProviderKind, ProviderPreset> = {
  google: {
    kind: 'google',
    label: 'Google',
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    userinfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
    issuer: 'https://accounts.google.com',
    scopes: 'openid email profile',
    usesFormPost: false,
    emailFromIdToken: false,
    description: 'Sign in with a Google account (OpenID Connect).',
  },
  github: {
    kind: 'github',
    label: 'GitHub',
    authorizationEndpoint: 'https://github.com/login/oauth/authorize',
    tokenEndpoint: 'https://github.com/login/oauth/access_token',
    userinfoEndpoint: 'https://api.github.com/user',
    issuer: null,
    scopes: 'read:user user:email',
    usesFormPost: false,
    emailFromIdToken: false,
    description: 'Sign in with a GitHub account (OAuth 2.0).',
  },
  microsoft: {
    kind: 'microsoft',
    label: 'Microsoft (Entra ID)',
    authorizationEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenEndpoint: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userinfoEndpoint: 'https://graph.microsoft.com/oidc/userinfo',
    issuer: 'https://login.microsoftonline.com/common/v2.0',
    scopes: 'openid email profile offline_access',
    usesFormPost: false,
    emailFromIdToken: false,
    description: 'Sign in with a Microsoft work, school or personal account.',
  },
  apple: {
    kind: 'apple',
    label: 'Apple',
    authorizationEndpoint: 'https://appleid.apple.com/auth/authorize',
    tokenEndpoint: 'https://appleid.apple.com/auth/token',
    userinfoEndpoint: null,
    issuer: 'https://appleid.apple.com',
    scopes: 'name email',
    usesFormPost: true,
    emailFromIdToken: true,
    description: 'Sign in with Apple (client secret is a signed JWT).',
  },
  oidc: {
    kind: 'oidc',
    label: 'Generic OpenID Connect',
    authorizationEndpoint: '',
    tokenEndpoint: '',
    userinfoEndpoint: '',
    issuer: '',
    scopes: 'openid email profile',
    usesFormPost: false,
    emailFromIdToken: false,
    description: 'Any OpenID Connect or OAuth 2.0 provider. Endpoints are entered manually.',
  },
}

export function getPreset(kind: ProviderKind): ProviderPreset {
  return PROVIDER_PRESETS[kind]
}
