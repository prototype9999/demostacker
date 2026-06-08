'use client'

import { useCallback, useEffect, useState } from 'react'

// Theme is class-based: `html.light` selects the light palette; its absence is
// dark. Light is the default — dark is opt-in and persisted to localStorage.
const KEY = 'demostacker_theme'
const EVENT = 'demostacker-theme-change'

/** Read the live theme from the document (light is the SSR/default fallback). */
export function getIsLight(): boolean {
  if (typeof document === 'undefined') return true
  return document.documentElement.classList.contains('light')
}

/** Apply a theme everywhere: toggle the class, persist it, and notify listeners. */
export function applyTheme(light: boolean) {
  document.documentElement.classList.toggle('light', light)
  try {
    localStorage.setItem(KEY, light ? 'light' : 'dark')
  } catch {}
  window.dispatchEvent(new CustomEvent(EVENT))
}

/** Subscribe to the current theme and toggle it. Stays in sync across instances. */
export function useTheme() {
  const [isLight, setIsLight] = useState(true)

  useEffect(() => {
    setIsLight(getIsLight())
    const sync = () => setIsLight(getIsLight())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const setLight = useCallback((v: boolean) => applyTheme(v), [])
  const toggle = useCallback(() => applyTheme(!getIsLight()), [])

  return { isLight, setLight, toggle }
}
