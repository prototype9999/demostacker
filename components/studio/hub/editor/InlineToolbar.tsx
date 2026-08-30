'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubTextOverride } from '@/lib/studio/hub-types'
import FormatButtons, { type TextAlign } from '@/components/studio/editor/FormatButtons'
import { HubIcons as I } from '../hub-icons'

export type RichCmd =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'insertUnorderedList'
  | 'insertOrderedList'
  | 'justifyLeft'
  | 'justifyCenter'
  | 'justifyRight'

export interface RichActiveState {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  ul?: boolean
  ol?: boolean
  link?: boolean
  align?: TextAlign
}

const JUSTIFY_CMD: Record<TextAlign, RichCmd> = {
  left: 'justifyLeft',
  center: 'justifyCenter',
  right: 'justifyRight',
}

/**
 * The floating dark formatting toolbar shown above the selected canvas slot:
 * whole-element bold / italic / underline, font-size steps, and (on CTA slots)
 * a link menu — web address, library asset, or the creator's "Meet me"
 * calendar. Positioned by the .eanchor wrapper in InlineText.
 *
 * With `rich` set (Q&A answer bodies) the B/I/U and list buttons run
 * execCommand on the text SELECTION instead of toggling whole-slot flags, and
 * the link menu wraps the saved selection in an inline <a> — the owner saves
 * the selection in onLinkOpen before the popover's autoFocus input steals it.
 */
export default function InlineToolbar({
  override,
  showLink,
  below = false,
  right = false,
  calendarUrl = null,
  onPickAsset,
  onFlag,
  onSize,
  onHref,
  onAction,
  onDelete,
  showAlign = false,
  defaultAlign,
  onAlign,
  rich = false,
  active,
  onExec,
  onLinkOpen,
  onLink,
  linkMenu,
  linkActive,
}: {
  override: HubTextOverride | undefined
  showLink: boolean
  /** Render under the slot instead of above (top-of-frame clipping avoidance). */
  below?: boolean
  /** Right-align to the slot instead of left (right-edge clipping avoidance). */
  right?: boolean
  /** The creator's sanitized "Meet me" URL, offered as a one-click CTA target. */
  calendarUrl?: string | null
  /** Open the library-asset picker for this slot. */
  onPickAsset?: () => void
  onFlag?: (flag: 'bold' | 'italic' | 'underline') => void
  onSize: (dir: 1 | -1) => void
  onHref?: (href: string) => void
  /** Set/clear the slot's built-in action ('question-form' popup). */
  onAction?: (action: 'question-form' | null) => void
  /** When set, show a delete button that removes the slot from the page. */
  onDelete?: () => void
  /** Show the alignment cycle button (block slots; rich mode always shows it). */
  showAlign?: boolean
  /** The slot's CSS-default alignment when no override is stored. */
  defaultAlign?: TextAlign
  /** Whole-slot alignment (plain mode; rich mode routes through onExec). */
  onAlign?: (align: TextAlign) => void
  /** Selection-level rich-text mode (Q&A answers). */
  rich?: boolean
  /** Live selection states (queryCommandState) driving .on styling in rich mode. */
  active?: RichActiveState
  onExec?: (cmd: RichCmd) => void
  /** Rich mode: the link popover is opening — the owner must save the DOM selection NOW. */
  onLinkOpen?: () => void
  /** Rich mode: apply an inline link to the saved selection (null = unlink). */
  onLink?: (url: string | null) => void
  /** Replace the default link popover entirely (booth button destinations).
   *  Renders its own .elinkpop; call `close` after committing a choice. */
  linkMenu?: (close: () => void) => React.ReactNode
  /** Chain-button "on" state when linkMenu is used (a destination is set). */
  linkActive?: boolean
}) {
  const { t } = useTranslation()
  const [linkOpen, setLinkOpen] = useState(false)
  const [href, setHref] = useState(override?.href ?? '')

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  return (
    <div className={`etool ${below ? 'below' : ''} ${right ? 'right' : ''}`} onClick={stop} onMouseDown={(e) => e.preventDefault()}>
      <FormatButtons
        bold={rich ? active?.bold : override?.bold}
        italic={rich ? active?.italic : override?.italic}
        underline={rich ? active?.underline : override?.underline}
        align={rich ? active?.align : override?.align}
        defaultAlign={defaultAlign}
        showAlign={rich || showAlign}
        onBold={() => (rich ? onExec?.('bold') : onFlag?.('bold'))}
        onItalic={() => (rich ? onExec?.('italic') : onFlag?.('italic'))}
        onUnderline={() => (rich ? onExec?.('underline') : onFlag?.('underline'))}
        onSize={onSize}
        onAlign={(a) => (rich ? onExec?.(JUSTIFY_CMD[a]) : onAlign?.(a))}
      />
      {rich && (
        <>
          <span className="dv" />
          <button className={active?.ul ? 'on' : ''} title={t('contentHub.editor.bulletList')} onClick={() => onExec?.('insertUnorderedList')}>
            {I.list(14)}
          </button>
          <button className={active?.ol ? 'on' : ''} title={t('contentHub.editor.numberedList')} onClick={() => onExec?.('insertOrderedList')}>
            {I.listOrdered(14)}
          </button>
        </>
      )}
      {showLink && (
        <>
          <span className="dv" />
          <button
            className={(linkMenu ? !!linkActive || linkOpen : rich ? active?.link : !!override?.href || !!override?.action) ? 'on' : ''}
            title={t('contentHub.editor.link')}
            onClick={() => {
              if (!linkMenu) {
                if (rich && !linkOpen) onLinkOpen?.()
                setHref(rich ? '' : override?.href ?? '')
              }
              setLinkOpen((o) => !o)
            }}
          >
            {I.link2(13)}
          </button>
          {linkOpen && linkMenu && linkMenu(() => setLinkOpen(false))}
          {linkOpen && !linkMenu && (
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
                      // preventDefault matters in rich mode: onLink refocuses the
                      // editable mid-keystroke, and the browser would otherwise
                      // apply Enter's default action to it — deleting the
                      // restored selection and splitting the paragraph.
                      e.preventDefault()
                      if (rich) onLink?.(href.trim())
                      else onHref?.(href.trim())
                      setLinkOpen(false)
                    }
                  }}
                  onBlur={() => {
                    // Rich mode applies on Enter only — apply-on-blur would
                    // steal focus back from wherever the user just clicked.
                    if (!rich) onHref?.(href.trim())
                    setLinkOpen(false)
                  }}
                />
              </div>
              {rich && active?.link && (
                <button
                  className="elrow"
                  onClick={() => {
                    onLink?.(null)
                    setLinkOpen(false)
                  }}
                >
                  {I.close(13)}
                  {t('contentHub.editor.removeLink')}
                </button>
              )}
              {!rich && onPickAsset && (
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
              {calendarUrl ? (
                <button
                  className="elrow"
                  onClick={() => {
                    if (rich) {
                      onLink?.(calendarUrl)
                    } else {
                      setHref(calendarUrl)
                      onHref?.(calendarUrl)
                    }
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
              )}
              {!rich && onAction && (
                override?.action === 'question-form' ? (
                  <button
                    className="elrow"
                    onClick={() => {
                      onAction(null)
                      setLinkOpen(false)
                    }}
                  >
                    {I.close(13)}
                    {t('contentHub.editor.linkQuestionRemove')}
                  </button>
                ) : (
                  <button
                    className="elrow"
                    onClick={() => {
                      setHref('')
                      onAction('question-form')
                      setLinkOpen(false)
                    }}
                  >
                    {I.chat(13)}
                    {t('contentHub.editor.linkQuestionOption')}
                  </button>
                )
              )}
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
