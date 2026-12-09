// Provider registry.
//
// The rest of the application only ever sees a `BankProvider`; which concrete
// implementation is used is decided here from the configuration. Adding a new
// open-banking provider means adding an implementation and a branch below —
// nothing else in the account architecture has to change.
import type { Config } from '../config.js'
import { EnableBankingProvider } from './providers/enablebanking.js'
import { MockBankProvider } from './providers/mock.js'
import { TinkBankProvider } from './providers/tink.js'
import type { BankProvider } from './types.js'

export function createBankProvider(config: Config): BankProvider {
  const openBanking = config.openBanking

  if (openBanking.provider === 'tink' && openBanking.tink) {
    return new TinkBankProvider({
      clientId: openBanking.tink.clientId,
      clientSecret: openBanking.tink.clientSecret,
      market: openBanking.tink.market,
      locale: openBanking.tink.locale,
      sandbox: openBanking.mode === 'sandbox',
    })
  }

  if (openBanking.provider === 'enablebanking' && openBanking.enablebanking) {
    return new EnableBankingProvider({
      applicationId: openBanking.enablebanking.applicationId,
      privateKey: openBanking.enablebanking.privateKey,
      country: openBanking.enablebanking.country,
      baseUrl: openBanking.enablebanking.baseUrl,
    })
  }

  // `mock` (and any not-yet-configured provider) falls back to the fully local
  // provider so the application stays usable without external credentials.
  return new MockBankProvider({
    authorizeBaseUrl: `${config.apiBaseUrl}/banking/mock/authorize`,
  })
}
