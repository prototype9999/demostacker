'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoothButton } from '@/lib/studio/hub-types'
import { HubIcons as I } from '../hub-icons'

/**
 * The booth CTA's destination popover, opened from the inline toolbar's chain
 * button (via InlineText's linkMenu): one row per owned Stack, the ROI
 * Calculator (feature-gated), or a web address. Rendered inside the toolbar's
 * .etool, so mouse events must not bubble into its focus-stealing handlers.
 */
export default function BoothButtonMenu({
  button,
  stacks,
  canRoi,
  onTarget,
  onUrl,
}: {
  button: BoothButton
  stacks: { id: string; name: string }[]
  canRoi: boolean
  /** 'hub:<stackId>' | 'roi' */
  onTarget: (value: string) => void
  onUrl: (url: string) => void
}) {
  const { t } = useTranslation()
  const [url, setUrl] = useState(button.url ?? '')
  const cur = button.target === 'hub' ? `hub:${button.hub_id}` : button.target

  const commitUrl = () => {
    const v = url.trim()
    if (v && v !== (button.url ?? '')) onUrl(v)
  }

  return (
    <div className="elinkpop" role="menu">
      <div className="elrow off">{t('contentHub.boothEditor.pointsTo')}</div>
      {stacks.map((s) => (
        <button key={s.id} className="elrow" role="menuitem" onClick={() => onTarget(`hub:${s.id}`)}>
          {I.stack(13)}
          {s.name}
          {cur === `hub:${s.id}` && I.check(12)}
        </button>
      ))}
      {button.target === 'hub' && button.hub_id && !stacks.some((s) => s.id === button.hub_id) && (
        <div className="elrow off">
          {I.stack(13)}
          {t('contentHub.boothEditor.missingStack')}
        </div>
      )}
      {(canRoi || button.target === 'roi') && (
        <button className="elrow" role="menuitem" onClick={() => onTarget('roi')}>
          {I.views(13)}
          {t('contentHub.boothEditor.targetRoi')}
          {cur === 'roi' && I.check(12)}
        </button>
      )}
      <div className="elrow web" onMouseDown={(e) => e.stopPropagation()}>
        {I.globe(13)}
        <input
          value={url}
          placeholder={t('contentHub.boothEditor.urlPlaceholder')}
          aria-label={t('contentHub.boothEditor.targetUrl')}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitUrl()
            }
          }}
          onBlur={commitUrl}
        />
      </div>
    </div>
  )
}
