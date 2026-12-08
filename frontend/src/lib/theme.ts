// Light/dark theme handling.
//
// The active theme is applied as a `dark` class on the root <html> element.
// The user's choice is persisted in localStorage and otherwise falls back to
// the operating system preference.
import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'paeonia-theme'
const listeners = new Set<() => void>()

function getSystemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveInitialTheme(): Theme {
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark') {
    return stored
  }
  return getSystemTheme()
}

let currentTheme: Theme = resolveInitialTheme()

// Applies a theme to the document without persisting it.
export function applyTheme(theme: Theme): void {
  currentTheme = theme
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme
  for (const listener of listeners) {
    listener()
  }
}

export function setTheme(theme: Theme): void {
  window.localStorage.setItem(STORAGE_KEY, theme)
  applyTheme(theme)
}

export function toggleTheme(): void {
  setTheme(currentTheme === 'dark' ? 'light' : 'dark')
}

export function getTheme(): Theme {
  return currentTheme
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// Subscribes a component to the current theme.
export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getTheme)
}
