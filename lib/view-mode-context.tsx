'use client'

import { createContext, useContext, useState, useCallback } from 'react'

type ViewMode = 'menu' | 'tiles'

interface ViewModeContextValue {
  viewMode: ViewMode
  setViewMode: (mode: ViewMode) => void
  backToTilesHandler: (() => void) | null
  setBackToTilesHandler: (fn: (() => void) | null) => void
}

const ViewModeContext = createContext<ViewModeContextValue>({
  viewMode: 'menu',
  setViewMode: () => {},
  backToTilesHandler: null,
  setBackToTilesHandler: () => {},
})

export function ViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<ViewMode>('menu')
  // Store as `{ fn }` wrapper to prevent React from treating the function as an updater
  const [handlerBox, setHandlerBox] = useState<{ fn: (() => void) | null }>({ fn: null })

  const setBackToTilesHandler = useCallback((fn: (() => void) | null) => {
    setHandlerBox({ fn })
  }, [])

  return (
    <ViewModeContext.Provider value={{ viewMode, setViewMode, backToTilesHandler: handlerBox.fn, setBackToTilesHandler }}>
      {children}
    </ViewModeContext.Provider>
  )
}

export function useViewMode() {
  return useContext(ViewModeContext)
}
