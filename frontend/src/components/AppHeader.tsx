// Slim application header.
//
// It carries only the brand, the theme switch and the account menu. All
// navigation lives in the floating dock, so this bar never grows into a second
// navigation bar and the content keeps the full width.
import { BrandMark } from './BrandMark'
import { ThemeToggle } from './ThemeToggle'
import { UserMenu } from './UserMenu'

export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <BrandMark />
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
