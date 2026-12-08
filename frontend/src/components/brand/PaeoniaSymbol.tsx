// The PAEONIA brand mark: a faceted peony rosette.
//
// A reduced five-fold bloom - five outer petals plus a rotated, smaller inner
// ring - is the abstracted peony. Each petal is split into two tonal facets so
// the floret reads as a cut gem rather than an illustrated flower, carrying the
// brand's meaning of wealth, growth and precision.
//
// The colours mirror the fixed brand tokens in `index.css` (primary, secondary,
// accent); the mark is theme-neutral and works on dark and light backgrounds.

// Petal silhouette (base at the origin, tip pointing up); shared by both rings.
const PETAL = 'M0 0 C-8 -4.5 -9.92 -11.16 -4 -15.84 C-1.92 -18 1.92 -18 4 -15.84 C9.92 -11.16 8 -4.5 0 0 Z'
// Right-hand half of the petal, used as the lighter catching-light facet.
const PETAL_FACET = 'M0 0 L0 -18 C1.92 -18 4 -15.84 7.04 -11.16 C9.92 -11.16 8 -4.5 0 0 Z'

const OUTER_ANGLES = [0, 72, 144, 216, 288]
const INNER_ANGLES = [36, 108, 180, 252, 324]

interface PaeoniaSymbolProps {
  // Rendered square size in pixels.
  size?: number
  className?: string
  // When provided the mark is exposed as an image with that accessible name;
  // otherwise it is treated as decorative.
  title?: string
}

export function PaeoniaSymbol({ size = 24, className, title }: PaeoniaSymbolProps) {
  const labelled = title !== undefined

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled && <title>{title}</title>}
      {OUTER_ANGLES.map((angle) => (
        <g key={`outer-${angle}`} transform={`rotate(${angle} 32 32) translate(32 24)`}>
          <path d={PETAL} fill="#9D4EDD" />
          <path d={PETAL_FACET} fill="#C77DFF" />
        </g>
      ))}
      {INNER_ANGLES.map((angle) => (
        <g
          key={`inner-${angle}`}
          transform={`rotate(${angle} 32 32) translate(32 24) scale(0.52)`}
        >
          <path d={PETAL} fill="#C77DFF" />
          <path d={PETAL_FACET} fill="#E0AAFF" />
        </g>
      ))}
      <circle cx="32" cy="32" r="2.5" fill="#E0AAFF" />
    </svg>
  )
}
