// Plain-text email templates for the authentication flows.
//
// Templates are pure functions so they can be unit tested without a mail
// transport. Each returns a subject and a text body.
export interface RenderedEmail {
  subject: string
  text: string
}

function greeting(displayName: string | null): string {
  return displayName && displayName.trim().length > 0 ? `Hi ${displayName.trim()},` : 'Hi,'
}

export function renderEmailVerification(options: {
  displayName: string | null
  verifyUrl: string
  expiresHours: number
}): RenderedEmail {
  return {
    subject: 'Confirm your PAEONIA email address',
    text: [
      greeting(options.displayName),
      '',
      'Welcome to PAEONIA. Please confirm your email address to activate your account:',
      '',
      options.verifyUrl,
      '',
      `This link is valid for ${options.expiresHours} hours. If you did not create an account, you can ignore this email.`,
    ].join('\n'),
  }
}

export function renderPasswordReset(options: {
  displayName: string | null
  resetUrl: string
  expiresMinutes: number
}): RenderedEmail {
  return {
    subject: 'Reset your PAEONIA password',
    text: [
      greeting(options.displayName),
      '',
      'We received a request to reset your PAEONIA password. Use the link below to choose a new one:',
      '',
      options.resetUrl,
      '',
      `This link is valid for ${options.expiresMinutes} minutes. If you did not request a reset, no action is required.`,
    ].join('\n'),
  }
}

export function renderEmailOtp(options: { code: string; expiresMinutes: number }): RenderedEmail {
  return {
    subject: 'Your PAEONIA verification code',
    text: [
      'Your PAEONIA verification code is:',
      '',
      options.code,
      '',
      `The code is valid for ${options.expiresMinutes} minutes. If you did not request it, ignore this email.`,
    ].join('\n'),
  }
}

export function renderEmailChange(options: {
  displayName: string | null
  newEmail: string
  confirmUrl: string
  expiresHours: number
}): RenderedEmail {
  return {
    subject: 'Confirm your new PAEONIA email address',
    text: [
      greeting(options.displayName),
      '',
      `Please confirm that you want to use ${options.newEmail} with your PAEONIA account:`,
      '',
      options.confirmUrl,
      '',
      `This link is valid for ${options.expiresHours} hours.`,
    ].join('\n'),
  }
}

export function renderNewSignIn(options: {
  displayName: string | null
  time: string
  ipAddress: string | null
  userAgent: string | null
}): RenderedEmail {
  return {
    subject: 'New sign-in to your PAEONIA account',
    text: [
      greeting(options.displayName),
      '',
      'A new sign-in to your PAEONIA account was detected:',
      '',
      `Time: ${options.time}`,
      `IP address: ${options.ipAddress ?? 'unknown'}`,
      `Device: ${options.userAgent ?? 'unknown'}`,
      '',
      'If this was not you, change your password immediately.',
    ].join('\n'),
  }
}
