'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubBrand, HubPage } from '@/lib/studio/hub-types'
import { accentStyle, resolveSlot } from './hub-theme'
import { typefaceStyle, useHubTypeface } from './hub-fonts'
import { HubIcons as I } from './hub-icons'
import InlineText, { type InlineEditingApi } from './editor/InlineText'

/** Max question length — mirrored by the notify-hub-question edge function. */
export const MAX_QUESTION_CHARS = 2000

type Phase = 'form' | 'sending' | 'sent' | 'error'

/**
 * The "Do you have a question?" popup — opened by any CTA/band button whose
 * override carries action: 'question-form'. Same overlay pattern as
 * ItemOverlay, but the card is a palette-scoped branded surface (accent +
 * typeface CSS vars), so it follows the hub's look on every surface.
 *
 * Identity is never asked for here: gated shares pass the viewer's gate
 * email/name through, ungated shares submit anonymously — the form itself is
 * just the question. In the editor (`editing` set) every text is an inline
 * slot and submit is inert; `previewMode` (in-studio preview) fakes success.
 */
export default function QuestionForm({
  brand,
  page,
  editing = null,
  viewerEmail = null,
  viewerName = null,
  previewMode = false,
  onSubmit,
  onClose,
}: {
  brand: HubBrand
  page: HubPage
  editing?: InlineEditingApi | null
  viewerEmail?: string | null
  viewerName?: string | null
  previewMode?: boolean
  /** Viewer mode — deliver the question; resolve false to show the error state. */
  onSubmit?: (question: string) => Promise<boolean>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [phase, setPhase] = useState<Phase>('form')
  const [question, setQuestion] = useState('')
  const [emptyErr, setEmptyErr] = useState(false)
  // Editor-only: flip between the form and the thank-you state so both are editable.
  const [showThanks, setShowThanks] = useState(false)
  useHubTypeface(brand.typeface)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isHidden = (slot: string) => page.overrides?.[slot]?.hidden === true

  const submit = async () => {
    const q = question.trim()
    if (!q) {
      setEmptyErr(true)
      return
    }
    setEmptyErr(false)
    if (previewMode || !onSubmit) {
      setPhase('sent')
      return
    }
    setPhase('sending')
    const ok = await onSubmit(q)
    setPhase(ok ? 'sent' : 'error')
  }

  const thanks = editing ? showThanks : phase === 'sent'

  return (
    <div className="hub-app qform-ov" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="gal qform"
        style={{ ...accentStyle(brand), ...typefaceStyle(brand) }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="qform-x" aria-label={t('contentHub.player.qformClose')} onClick={onClose}>
          {I.close(14)}
        </button>

        {thanks ? (
          <div className="qform-thanks">
            <span className="qform-check">{I.check(24)}</span>
            <InlineText
              slot="qform.thanksTitle"
              fallback={t('contentHub.canvas.qformThanksTitle')}
              page={page}
              editing={editing}
              as="h3"
              className="qform-h"
              block
              defaultAlign="center"
            />
            <InlineText
              slot="qform.thanksBody"
              fallback={t('contentHub.canvas.qformThanksBody')}
              page={page}
              editing={editing}
              as="p"
              className="qform-sub"
              block
              singleLine={false}
              defaultAlign="center"
            />
            {!editing && (
              <button className="gctabig" onClick={onClose}>
                {t('contentHub.player.qformClose')}
              </button>
            )}
          </div>
        ) : (
          <>
            <span className="qform-ic">{I.chat(20)}</span>
            <InlineText
              slot="qform.title"
              fallback={t('contentHub.canvas.qformTitle')}
              page={page}
              editing={editing}
              as="h3"
              className="qform-h"
              block
            />
            {!isHidden('qform.subtitle') && (
              <InlineText
                slot="qform.subtitle"
                fallback={t('contentHub.canvas.qformSubtitle')}
                page={page}
                editing={editing}
                as="p"
                className="qform-sub"
                block
                singleLine={false}
              />
            )}
            {editing ? (
              // The placeholder is an attribute in viewer mode, so the editor
              // shows a non-interactive field shell with the slot inside it.
              <div className="qform-ta shell">
                <InlineText
                  slot="qform.msgPh"
                  fallback={t('contentHub.canvas.qformMsgPh')}
                  page={page}
                  editing={editing}
                  as="span"
                  block
                />
              </div>
            ) : (
              <textarea
                className="qform-ta"
                value={question}
                maxLength={MAX_QUESTION_CHARS}
                placeholder={resolveSlot(page, 'qform.msgPh', t('contentHub.canvas.qformMsgPh')).text}
                aria-label={resolveSlot(page, 'qform.title', t('contentHub.canvas.qformTitle')).text}
                disabled={phase === 'sending'}
                onChange={(e) => {
                  setQuestion(e.target.value)
                  if (emptyErr && e.target.value.trim()) setEmptyErr(false)
                }}
              />
            )}
            {emptyErr && <p className="qform-err">{t('contentHub.player.qformQuestionRequired')}</p>}
            {phase === 'error' && <p className="qform-err">{t('contentHub.player.qformSendError')}</p>}
            {editing ? (
              <InlineText
                slot="qform.submit"
                fallback={t('contentHub.canvas.qformSubmit')}
                page={page}
                editing={editing}
                as="button"
                className="gctabig"
              />
            ) : (
              <button className="gctabig" disabled={phase === 'sending'} onClick={submit}>
                {resolveSlot(page, 'qform.submit', t('contentHub.canvas.qformSubmit')).text}
              </button>
            )}
            {!editing && (
              <p className="qform-id">
                {viewerEmail
                  ? t('contentHub.player.qformAskingAs', { email: viewerEmail })
                  : viewerName
                    ? t('contentHub.player.qformAskingAs', { email: viewerName })
                    : t('contentHub.player.qformAnonymous')}
              </p>
            )}
          </>
        )}

        {editing && (
          <button className="qform-flip" onClick={() => setShowThanks((v) => !v)}>
            {t(showThanks ? 'contentHub.editor.qformBackToForm' : 'contentHub.editor.qformThanksPreview')}
          </button>
        )}
      </div>
    </div>
  )
}
