// A modal dialog for the design system.
//
// It provides the shared chrome every dialog needs: a dimmed overlay, a focused
// panel with a titled header and a scrolling body, and keyboard handling so
// Escape closes it. The body holds whatever the caller renders — forms keep
// their own submit buttons, so a dialog never posts on the user's behalf.
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'

interface DialogProps {
  title: string
  description?: string
  onClose: () => void
  // `lg` widens the panel for form-heavy dialogs.
  size?: 'md' | 'lg'
  children: ReactNode
}

export function Dialog({ title, description, onClose, size = 'md', children }: DialogProps) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement | null>(null)
  const focusedOnMount = useRef(false)

  useEffect(() => {
    if (!focusedOnMount.current) {
      focusedOnMount.current = true
      panelRef.current?.focus()
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-overlay p-4 sm:items-center"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        tabIndex={-1}
        className={`card flex max-h-[90vh] w-full flex-col overflow-hidden shadow-pop outline-none ${
          size === 'lg' ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        <div className="panel-head">
          <div className="min-w-0">
            <h2 id="dialog-title" className="panel-title">
              {title}
            </h2>
            {description !== undefined && <p className="panel-description">{description}</p>}
          </div>
          <button
            type="button"
            className="icon-button h-8 w-8"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="panel-body min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}
