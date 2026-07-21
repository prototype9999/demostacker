'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubTextOverride } from '@/lib/studio/hub-types'
import { HubIcons as I } from '../hub-icons'

/**
 * The floating dark formatting toolbar shown above the selected canvas slot:
 * whole-element bold / italic / underline, font-size steps, and (on CTA slots)
 * a link menu — web address, library asset, or the creator's "Meet me"
 * calendar. Positioned by the .eanchor wrapper in InlineText.
 */
export default function InlineToolbar({
  override,
  showLink,
  below = false,
  right = false,
  calendarUrl = null,
  calendarEnabled = false,
  onPickAsset,
  onFlag,
  onSize,
  onHref,
  onDelete,
}: {
  override: HubTextOverride | undefined
  showLink: boolean
  /** Render under the slot instead of above (top-of-frame clipping avoidance). */
  below?: boolean
  /** Right-align to the slot instead of left (right-edge clipping avoidance). */
  right?: boolean
  /** The creator's sanitized "Meet me" URL, offered as a one-click CTA target. */
  calendarUrl?: string | null
  /** Brand toggle: show the calendar row in the link menu at all. */
  calendarEnabled?: boolean
  /** Open the library-asset picker for this slot. */
  onPickAsset?: () => void
  onFlag: (flag: 'bold' | 'italic' | 'underline') => void
  onSize: (dir: 1 | -1) => void
  onHref: (href: string) => void
  /** When set, show a delete button that removes the slot from the page. */
  onDelete?: () => void
}) {
  const { t } = useTranslation()
  const [linkOpen, setLinkOpen] = useState(false)
  const [href, setHref] = useState(override?.href ?? '')

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  return (
    <div className={`etool ${below ? 'below' : ''} ${right ? 'right' : ''}`} onClick={stop} onMouseDown={(e) => e.preventDefault()}>
      <button className={override?.bold ? 'on' : ''} title={t('contentHub.editor.bold')} onClick={() => onFlag('bold')}>B</button>
      <button className={override?.italic ? 'on' : ''} style={{ fontStyle: 'italic' }} title={t('contentHub.editor.italic')} onClick={() => onFlag('italic')}>I</button>
      <button className={override?.underline ? 'on' : ''} style={{ textDecoration: 'underline' }} title={t('contentHub.editor.underline')} onClick={() => onFlag('underline')}>U</button>
      <span className="dv" />
      <button title={t('contentHub.editor.smaller')} onClick={() => onSize(-1)}>A−</button>
      <button title={t('contentHub.editor.larger')} onClick={() => onSize(1)}>A+</button>
      {showLink && (
        <>
          <span className="dv" />
          <button
            className={override?.href ? 'on' : ''}
            title={t('contentHub.editor.link')}
            onClick={() => {
              setHref(override?.href ?? '')
              setLinkOpen((o) => !o)
            }}
          >
            {I.link2(13)}
          </button>
          {linkOpen && (
            <div className="elinkpop">
              <div className="elrow web" onMouseDown={stop}>
                {I.globe(13)}
                <input
                  autoFocus
                  value={href}
                  placeholder="https://…"
                  aria-label={t('contentHub.editor.linkWebOption')}
                  onChange={(e) => setHref(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onHref(href.trim())
                      setLinkOpen(false)
                    }
                  }}
                  onBlur={() => {
                    onHref(href.trim())
                    setLinkOpen(false)
                  }}
                />
              </div>
              {onPickAsset && (
                <button
                  className="elrow"
                  onClick={() => {
                    setLinkOpen(false)
                    onPickAsset()
                  }}
                >
                  {I.library(13)}
                  {t('contentHub.editor.linkLibraryOption')}
                </button>
              )}
              {calendarEnabled &&
                (calendarUrl ? (
                  <button
                    className="elrow"
                    onClick={() => {
                      setHref(calendarUrl)
                      onHref(calendarUrl)
                      setLinkOpen(false)
                    }}
                  >
                    {I.calendar(13)}
                    {t('contentHub.editor.linkCalendarOption')}
                  </button>
                ) : (
                  <div className="elrow off">
                    {I.calendar(13)}
                    {t('contentHub.editor.linkCalendarMissing')}
                  </div>
                ))}
            </div>
          )}
        </>
      )}
      {onDelete && (
        <>
          <span className="dv" />
          <button className="del" title={t('contentHub.editor.deleteElement')} onClick={onDelete}>
            {I.trash(14)}
          </button>
        </>
      )}
    </div>
  )
}
