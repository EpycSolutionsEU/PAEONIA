// Outbound email delivery.
//
// A single `Mailer` interface is backed by one of three transports:
//   - `log`: writes the message through the application logger (development).
//   - `smtp`: sends through an SMTP server via nodemailer.
//   - `http`: POSTs the message to an external provider's HTTP API.
// The transport is chosen purely by configuration (see `config.mail`).
import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import type { Config, MailTransportKind } from '../config.js'

export interface MailMessage {
  to: string
  subject: string
  text: string
}

export interface Mailer {
  readonly transport: MailTransportKind
  send(message: MailMessage): Promise<void>
}

export interface MailLogger {
  info(payload: Record<string, unknown>, message: string): void
}

function createLogMailer(logger: MailLogger): Mailer {
  return {
    transport: 'log',
    async send(message: MailMessage): Promise<void> {
      // Development only: the message body (including links) is logged so the
      // flow can be exercised without a mail server. Production forbids this
      // transport in `loadConfig`.
      logger.info({ mail: message }, 'Outbound email (log transport)')
    },
  }
}

function createSmtpMailer(config: Config, logger: MailLogger): Mailer {
  const smtp = config.mail.smtp
  if (!smtp) {
    throw new Error('SMTP transport selected without SMTP configuration.')
  }
  const transporter: Transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.user !== null && smtp.password !== null ? { user: smtp.user, pass: smtp.password } : undefined,
  })
  return {
    transport: 'smtp',
    async send(message: MailMessage): Promise<void> {
      try {
        await transporter.sendMail({
          from: config.mail.from,
          to: message.to,
          subject: message.subject,
          text: message.text,
        })
      } catch (error) {
        logger.info({ err: error, to: message.to }, 'SMTP delivery failed')
        throw error
      }
    },
  }
}

function createHttpMailer(config: Config, logger: MailLogger): Mailer {
  const http = config.mail.http
  if (!http) {
    throw new Error('HTTP transport selected without provider configuration.')
  }
  return {
    transport: 'http',
    async send(message: MailMessage): Promise<void> {
      const response = await fetch(http.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${http.token}`,
        },
        body: JSON.stringify({
          from: config.mail.from,
          to: message.to,
          subject: message.subject,
          text: message.text,
        }),
      })
      if (!response.ok) {
        logger.info({ status: response.status, to: message.to }, 'Provider delivery failed')
        throw new Error(`Mail provider responded with status ${response.status}.`)
      }
    },
  }
}

export function createMailer(config: Config, logger: MailLogger): Mailer {
  switch (config.mail.transport) {
    case 'smtp':
      return createSmtpMailer(config, logger)
    case 'http':
      return createHttpMailer(config, logger)
    default:
      return createLogMailer(logger)
  }
}
