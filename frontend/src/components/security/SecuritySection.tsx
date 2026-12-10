// Card wrapper that gives every account-security area the same structure.
//
// It delegates to the shared Panel frame so the security areas use exactly the
// same chrome as the dashboard, insights and account panels.
import type { ReactNode } from 'react'
import { Panel } from '../dashboard/Panel'

interface SecuritySectionProps {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}

export function SecuritySection({ title, description, action, children }: SecuritySectionProps) {
  return (
    <Panel title={title} description={description} action={action}>
      {children}
    </Panel>
  )
}
