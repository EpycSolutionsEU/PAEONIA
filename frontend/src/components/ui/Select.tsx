// House dropdown that replaces the native `<select>`.
//
// A native `<select>` is drawn by the operating system, so its look changes
// with the platform and cannot follow the PAEONIA design language. This
// component renders the trigger and the popup itself. The popup lives in a
// portal so it is never clipped by a scroll container, and the component
// follows the ARIA combobox pattern: focus stays on the trigger (or, for long
// lists, in the search field) and the active option is announced through
// `aria-activedescendant`, which gives the same keyboard and screen-reader
// behaviour as a native control.
//
// Long lists grow a search field automatically so a time-zone or country list
// does not have to be scrolled through by hand.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ChangeEvent, KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export interface SelectOption {
  value: string
  label: string
}

interface SelectProps {
  value: string
  onChange: (value: string) => void
  options: ReadonlyArray<SelectOption>
  // When set, a leading entry with an empty value is rendered. It represents
  // the "nothing chosen" state instead of relying on native placeholder rules.
  placeholder?: string
  // Keeps the placeholder from being picked, mirroring a disabled first
  // `<option>` in the native control.
  placeholderDisabled?: boolean
  // Forces the search field on or off. When omitted it appears as soon as the
  // option list is longer than the threshold below.
  searchable?: boolean
  id?: string
  disabled?: boolean
  className?: string
  'aria-label'?: string
  'aria-labelledby'?: string
}

interface Item {
  value: string
  label: string
  disabled: boolean
}

const MENU_GAP = 4
const MENU_MAX_HEIGHT = 288
const MENU_MIN_HEIGHT = 96
// Lists longer than this offer a search field by default.
const SEARCH_THRESHOLD = 12

function matches(item: Item, query: string): boolean {
  return (
    item.label.toLowerCase().includes(query) || item.value.toLowerCase().includes(query)
  )
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  placeholderDisabled = false,
  searchable,
  id,
  disabled = false,
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
}: SelectProps) {
  const { t } = useTranslation()
  const generatedId = useId()
  const listId = `${id ?? generatedId}-listbox`

  const source: Item[] =
    placeholder === undefined
      ? options.map((option) => ({ ...option, disabled: false }))
      : [
          { value: '', label: placeholder, disabled: placeholderDisabled },
          ...options.map((option) => ({ ...option, disabled: false })),
        ]
  const searchableEnabled = searchable ?? options.length > SEARCH_THRESHOLD

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [query, setQuery] = useState('')
  // The popup stays invisible until it has been positioned next to the trigger.
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  const normalisedQuery = query.trim().toLowerCase()
  const items =
    normalisedQuery.length === 0 ? source : source.filter((item) => matches(item, normalisedQuery))
  // Clamping keeps the highlight valid after the filter shrinks the list.
  const active = items.length === 0 ? -1 : Math.min(activeIndex, items.length - 1)

  const reposition = useCallback((): void => {
    const trigger = triggerRef.current
    if (trigger === null) return
    const rect = trigger.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP
    const spaceAbove = rect.top - MENU_GAP
    const placeAbove = spaceBelow < MENU_MIN_HEIGHT && spaceAbove > spaceBelow
    const available = placeAbove ? spaceAbove : spaceBelow
    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(MENU_MIN_HEIGHT, Math.min(MENU_MAX_HEIGHT, available)),
      ...(placeAbove
        ? { bottom: window.innerHeight - rect.top + MENU_GAP }
        : { top: rect.bottom + MENU_GAP }),
    })
  }, [])

  // Position before the first paint so the menu never flashes in the wrong spot.
  useLayoutEffect(() => {
    if (open) reposition()
  }, [open, reposition])

  // Keep the menu glued to the trigger while the page or any container scrolls.
  useEffect(() => {
    if (!open) return
    const handle = (): void => reposition()
    window.addEventListener('resize', handle)
    window.addEventListener('scroll', handle, true)
    return () => {
      window.removeEventListener('resize', handle)
      window.removeEventListener('scroll', handle, true)
    }
  }, [open, reposition])

  useEffect(() => {
    if (!open) return
    const handle = (event: PointerEvent): void => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) === true) return
      if (menuRef.current?.contains(target) === true) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', handle)
    return () => document.removeEventListener('pointerdown', handle)
  }, [open])

  // Put the cursor straight into the search field for long lists.
  useEffect(() => {
    if (open && searchableEnabled) searchRef.current?.focus()
  }, [open, searchableEnabled])

  useEffect(() => {
    if (!open) return
    const node = menuRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const firstEnabledIndex = (list: Item[] = items): number => {
    const index = list.findIndex((item) => !item.disabled)
    return index === -1 ? 0 : index
  }

  const lastEnabledIndex = (): number => {
    for (let index = items.length - 1; index >= 0; index -= 1) {
      if (items[index]?.disabled !== true) return index
    }
    return 0
  }

  function openMenu(): void {
    setQuery('')
    const found = source.findIndex((item) => item.value === value && !item.disabled)
    setActiveIndex(found === -1 ? firstEnabledIndex(source) : found)
    setOpen(true)
  }

  function closeMenu(focusTrigger = false): void {
    setOpen(false)
    setQuery('')
    if (focusTrigger) triggerRef.current?.focus()
  }

  function commit(index: number): void {
    const item = items[index]
    if (item === undefined || item.disabled) return
    onChange(item.value)
    closeMenu(true)
  }

  // Moves the highlight and skips over disabled entries.
  function moveActive(delta: number): void {
    if (items.length === 0) return
    let next = active + delta
    while (next >= 0 && next < items.length && items[next]?.disabled === true) {
      next += delta
    }
    if (next < 0 || next >= items.length) return
    setActiveIndex(next)
  }

  function handleQueryChange(event: ChangeEvent<HTMLInputElement>): void {
    const next = event.target.value
    setQuery(next)
    const q = next.trim().toLowerCase()
    const list = q.length === 0 ? source : source.filter((item) => matches(item, q))
    setActiveIndex(firstEnabledIndex(list))
  }

  // Shared navigation used by both the trigger and the search field.
  function handleNavigation(event: ReactKeyboardEvent<HTMLElement>, isSearch: boolean): void {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        if (open) moveActive(event.key === 'ArrowDown' ? 1 : -1)
        else openMenu()
        break
      case 'Enter':
      case ' ':
        if (isSearch && event.key === ' ') return
        event.preventDefault()
        if (open) commit(active)
        else openMenu()
        break
      case 'Home':
        if (open) {
          event.preventDefault()
          setActiveIndex(firstEnabledIndex())
        }
        break
      case 'End':
        if (open) {
          event.preventDefault()
          setActiveIndex(lastEnabledIndex())
        }
        break
      case 'Escape':
        if (open) {
          event.preventDefault()
          closeMenu(true)
        }
        break
      case 'Tab':
        if (open) closeMenu()
        break
      default:
        break
    }
  }

  const selectedLabel = source.find((item) => item.value === value)?.label ?? (value === '' ? '' : value)
  const showsPlaceholder = value === '' && placeholder !== undefined
  const activeDescendant = open && active >= 0 ? `${listId}-option-${active}` : undefined

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && !searchableEnabled ? activeDescendant : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={(event) => handleNavigation(event, false)}
        className={`select-trigger ${className ?? ''}`}
      >
        <span className={`min-w-0 truncate ${showsPlaceholder ? 'text-subtle' : ''}`}>
          {selectedLabel}
        </span>
        <ChevronGlyph open={open} />
      </button>
      {open &&
        createPortal(
          <div ref={menuRef} style={menuStyle} className="select-menu">
            {searchableEnabled && (
              <div className="select-search">
                <input
                  ref={searchRef}
                  type="text"
                  role="combobox"
                  aria-expanded
                  aria-controls={listId}
                  aria-activedescendant={activeDescendant}
                  aria-autocomplete="list"
                  aria-label={ariaLabel}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('common.search')}
                  value={query}
                  onChange={handleQueryChange}
                  onKeyDown={(event) => handleNavigation(event, true)}
                  className="select-search-input"
                />
              </div>
            )}
            <ul id={listId} role="listbox" tabIndex={-1} aria-label={ariaLabel} className="select-listbox">
              {items.length === 0 ? (
                <li className="select-empty">{t('common.noMatches')}</li>
              ) : (
                items.map((item, index) => {
                  const selected = item.value === value && !item.disabled
                  const classes = ['select-option']
                  if (index === active) classes.push('select-option-active')
                  if (item.disabled) classes.push('select-option-disabled')
                  return (
                    <li
                      key={`${item.value}-${index}`}
                      id={`${listId}-option-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={selected}
                      aria-disabled={item.disabled || undefined}
                      className={classes.join(' ')}
                      onPointerMove={() => {
                        if (!item.disabled) setActiveIndex(index)
                      }}
                      onClick={() => commit(index)}
                    >
                      <span className="truncate">{item.label}</span>
                      {selected && <CheckGlyph />}
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}

function ChevronGlyph({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m4 6 4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CheckGlyph() {
  return (
    <svg
      viewBox="0 0 12 12"
      className="h-3.5 w-3.5 shrink-0 text-primary"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.5 6.2 5 8.7l4.5-5.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
