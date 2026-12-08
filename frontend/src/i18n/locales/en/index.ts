// English resources. Each area is a separate module and they are merged into a
// single namespace, so components call `t('auth.login.title')`.
import common from './common'
import auth from './auth'
import profile from './profile'
import app from './app'
import security from './security'
import admin from './admin'

export default {
  common,
  auth,
  profile,
  app,
  security,
  admin,
}
