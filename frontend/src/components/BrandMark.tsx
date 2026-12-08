// The PAEONIA brand lockup: the faceted peony mark next to the wordmark.
//
// It is shared by the authentication layout and the application shell so the
// brand reads identically in both places. The mark and the wordmark also work
// independently; see the ready-made assets under `public/` for standalone use.
import { PaeoniaSymbol } from './brand/PaeoniaSymbol'
import { PaeoniaWordmark } from './brand/PaeoniaWordmark'

interface BrandMarkProps {
  // Controls the mark and wordmark size; defaults to the compact variant.
  size?: 'sm' | 'md'
  className?: string
}

export function BrandMark({ size = 'sm', className }: BrandMarkProps) {
  const symbol = size === 'md' ? 30 : 22
  const wordmark = size === 'md' ? 21 : 16

  return (
    <span
      className={['flex items-center gap-2.5 text-foreground', className ?? '']
        .filter((value) => value.length > 0)
        .join(' ')}
    >
      <PaeoniaSymbol size={symbol} />
      <PaeoniaWordmark height={wordmark} title="PAEONIA" />
    </span>
  )
}
