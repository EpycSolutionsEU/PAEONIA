// The mobile navigation drawer.
//
// Below the `lg` breakpoint the sidebar turns into this off-canvas drawer. It
// reuses the same navigation content as the desktop sidebar, so the two can
// never drift apart. It closes on Escape, on the backdrop and after any
// navigation, and it locks the page behind it while open.
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { SidebarNav } from './AppSidebar'

interface NavDrawerProps {
  open: boolean
  onClose: () => void
}

export function NavDrawer({ open, onClose }: NavDrawerProps) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!open) return

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-overlay motion-safe:animate-[paeonia-fade-in_150ms_ease-out]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('app.shell.sidebarAria')}
        className="absolute inset-y-0 left-0 w-[16rem] max-w-[85vw] border-r border-sidebar-border shadow-pop motion-safe:animate-[paeonia-slide-in_200ms_ease-out]"
      >
        <SidebarNav collapsed={false} onNavigate={onClose} onClose={onClose} />
      </div>
    </div>
  )
}
