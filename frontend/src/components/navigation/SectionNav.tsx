// Secondary links into the sub-areas of a main section.
//
// The floating dock only carries the six primary destinations. Sub-areas such
// as import, security or settings stay reachable through these links, so the
// dock never has to grow beyond its main entries.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'

export interface SectionLink {
  to: string
  labelKey: string
  icon: LucideIcon
}

export function SectionNav({ links }: { links: readonly SectionLink[] }) {
  const { t } = useTranslation()

  return (
    <nav className="flex flex-wrap items-center gap-2" aria-label={t('app.sections.ariaLabel')}>
      {links.map(({ to, labelKey, icon: Icon }) => (
        <Link key={to} to={to} className="btn btn-ghost btn-sm">
          <Icon className="h-4 w-4" aria-hidden="true" />
          {t(labelKey)}
        </Link>
      ))}
    </nav>
  )
}
