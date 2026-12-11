// The PAEONIA brand lockup: the faceted peony mark next to the wordmark.
//
// It is shared by the authentication layout and the application sidebar so the
// brand reads identically in both places. The mark and the wordmark also work
// independently; see the ready-made assets under `public/` for standalone use.
// The wordmark follows `currentColor`, so the caller decides the colour — the
// sidebar sets its own on dark violet, the authentication layout uses the
// themed foreground.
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
      className={['flex items-center gap-2.5', className ?? '']
        .filter((value) => value.length > 0)
        .join(' ')}
    >
      <PaeoniaSymbol size={symbol} />
      <PaeoniaWordmark height={wordmark} title="PAEONIA" />
    </span>
  )
}
