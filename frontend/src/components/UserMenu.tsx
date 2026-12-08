// The account menu in the application header.
//
// It holds the signed-in identity, a shortcut to the account settings and the
// sign-out action, so the header itself can stay reduced to navigation.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/SessionContext'

export function UserMenu() {
  const { t } = useTranslation()
  const { user, logout } = useSession()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent): void {
      if (container.current !== null && !container.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (user === null) return null

  const identity = user.displayName ?? user.email

  async function handleLogout(): Promise<void> {
    setOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative" ref={container}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={identity}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-lg border border-border-strong bg-surface py-1 pl-1 pr-2 text-sm text-foreground transition-colors hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/15 text-xs font-semibold text-primary"
        >
          {identity.charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-[9rem] truncate sm:inline">{identity}</span>
        <ChevronGlyph />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-border-strong bg-surface-elevated shadow-pop"
        >
          <div className="border-b border-border px-3 py-2.5">
            <p className="truncate text-sm font-medium text-foreground">{identity}</p>
            <p className="truncate text-xs text-subtle">{user.email}</p>
          </div>
          <div className="p-1">
            <Link
              to="/account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              {t('app.nav.settings')}
            </Link>
          </div>
          <div className="border-t border-border p-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleLogout()}
              className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-danger transition-colors hover:bg-danger/10"
            >
              {t('app.logout')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ChevronGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-subtle" fill="none" aria-hidden="true">
      <path
        d="M6 8l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
