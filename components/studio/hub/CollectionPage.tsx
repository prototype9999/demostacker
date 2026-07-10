'use client'

import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubItem, HubSnapshot, HubStat } from '@/lib/studio/hub-types'
import { flattenItems } from '@/lib/studio/hub-types'
import { accentStyle, brandInitial, defaultStats, resolveSlot, templateDef } from './hub-theme'
import { HubIcons as I } from './hub-icons'
import InlineText, { type InlineEditingApi } from './editor/InlineText'
import StatStepper, { isSteppable } from './editor/StatStepper'

export interface CollectionEditing extends InlineEditingApi {
  stats: HubStat[]
  statStep: (i: number, dir: 1 | -1) => void
  commitStatText: (i: number, field: 'value' | 'label', text: string) => void
  commitItemText: (itemId: string, field: 'title' | 'description', text: string) => void
  removeItem: (itemId: string) => void
  openPicker: () => void
}

export function kindLabel(item: HubItem, t: (k: string) => string): string {
  if (item.source === 'demo') return t('contentHub.kind.demo')
  switch (item.content_type) {
    case 'video': return t('contentHub.kind.video')
    case 'image': return t('contentHub.kind.image')
    case 'pdf': return t('contentHub.kind.pdf')
    case 'slides': return t('contentHub.kind.slides')
    default: return t('contentHub.kind.link')
  }
}

/**
 * The customer-branded collection landing page. One renderer for all three
 * surfaces: the editor canvas (editing set — inline text slots, stat steppers,
 * card tools), the in-studio preview, and the public /s share view (onOpenItem).
 * Deliberately a light, customer-branded document regardless of app theme.
 */
export default function CollectionPage({
  snapshot,
  editing = null,
  onOpenItem,
  onCtaClick,
  updatedAt,
}: {
  snapshot: HubSnapshot
  editing?: CollectionEditing | null
  onOpenItem?: (item: HubItem) => void
  /** Share-view analytics: a CTA slot was clicked (href set when it opens a link). */
  onCtaClick?: (slot: string, href?: string) => void
  updatedAt?: string | null
}) {
  const { t, i18n } = useTranslation()
  const tpl = templateDef(snapshot.template)
  const brand = snapshot.brand ?? {}
  const page = snapshot.page ?? {}
  const items = flattenItems(snapshot.content)
  const brandName = brand.brand_name || snapshot.name
  const stats: HubStat[] = editing?.stats ?? page.stats ?? defaultStats(t)
  const gridRef = useRef<HTMLDivElement | null>(null)

  const showStats = tpl.showStats && brand.show_stats !== false
  const showPoweredBy = brand.show_powered_by !== false
  const showFooter = brand.show_footer !== false
  const heroItem = items.find((it) => it.thumbnail_url) ?? null
  const heroMedia = heroItem?.thumbnail_url ?? null
  const heroPlayable =
    !!heroItem && (heroItem.content_type === 'video' || heroItem.content_type === 'embed' || heroItem.source === 'demo')

  const slotText = (slot: string, fallback: string) => resolveSlot(page, slot, fallback)
  const isHidden = (slot: string) => page.overrides?.[slot]?.hidden === true

  const openHref = (slot: string) => {
    const href = page.overrides?.[slot]?.href
    onCtaClick?.(slot, href ?? undefined)
    if (href) window.open(href, '_blank', 'noopener')
  }

  const startTour = () => {
    const href = page.overrides?.['hero.ctaPrimary']?.href
    onCtaClick?.('hero.ctaPrimary', href ?? undefined)
    if (href) window.open(href, '_blank', 'noopener')
    else gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const text = (
    slot: string,
    fallback: string,
    opts: { as?: string; className?: string; block?: boolean; singleLine?: boolean } = {},
  ) => {
    if (isHidden(slot)) return null
    return (
      <InlineText
        slot={slot}
        fallback={fallback}
        page={page}
        editing={editing}
        as={opts.as ?? 'span'}
        className={opts.className}
        block={opts.block}
        singleLine={opts.singleLine}
      />
    )
  }

  const statCell = (stat: HubStat, i: number) => {
    const valueSlot = `stat.${i}.value`
    const selected = editing?.sel === valueSlot
    return (
      <div className="gstat" key={i}>
        {editing && selected && isSteppable(stat.value) ? (
          <StatStepper value={stat.value} onStep={(dir) => editing.statStep(i, dir)} />
        ) : (
          <InlineText
            slot={valueSlot}
            fallback={stat.value}
            page={page}
            editing={editing}
            as="b"
            commitOverride={editing ? (v) => editing.commitStatText(i, 'value', v) : undefined}
          />
        )}
        <InlineText
          slot={`stat.${i}.label`}
          fallback={stat.label}
          page={page}
          editing={editing}
          as="span"
          commitOverride={editing ? (v) => editing.commitStatText(i, 'label', v) : undefined}
        />
      </div>
    )
  }

  const card = (item: HubItem) => {
    const isVideo = item.content_type === 'video'
    const body = (
      <>
        {editing && (
          <div className="cardtools">
            <button
              title={t('contentHub.editor.removeFromHub')}
              onClick={(e) => {
                e.stopPropagation()
                editing.removeItem(item.id)
              }}
            >
              {I.close(12)}
            </button>
          </div>
        )}
        <div className="gcthumb">
          <span className="gcb">{kindLabel(item, t)}</span>
          {item.thumbnail_url && <img src={item.thumbnail_url} alt="" />}
          {isVideo && (
            <span className="gplay"><span>{I.play(16)}</span></span>
          )}
        </div>
        <div className="gcbody">
          <InlineText
            slot={`item.${item.id}.title`}
            fallback={item.title}
            page={page}
            editing={editing}
            as="h5"
            block
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'title', v) : undefined}
          />
          <InlineText
            slot={`item.${item.id}.desc`}
            fallback={item.description || item.meta || ''}
            page={page}
            editing={editing}
            as="p"
            block
            singleLine={false}
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'description', v) : undefined}
          />
        </div>
      </>
    )
    if (editing) return <div className="gcard" key={item.id}>{body}</div>
    return (
      <div
        className="gcard"
        key={item.id}
        role={onOpenItem ? 'button' : undefined}
        style={onOpenItem ? { cursor: 'pointer' } : undefined}
        onClick={onOpenItem ? () => onOpenItem(item) : undefined}
      >
        {body}
      </div>
    )
  }

  const listRow = (item: HubItem, i: number) => (
    <div
      className="glrow"
      key={item.id}
      role={!editing && onOpenItem ? 'button' : undefined}
      style={!editing && onOpenItem ? { cursor: 'pointer' } : undefined}
      onClick={!editing && onOpenItem ? () => onOpenItem(item) : undefined}
    >
      <span className="glnum">{String(i + 1).padStart(2, '0')}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <InlineText
          slot={`item.${item.id}.title`}
          fallback={item.title}
          page={page}
          editing={editing}
          as="h5"
          className="glt"
          style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: '#101623' }}
          block
          commitOverride={editing ? (v) => editing.commitItemText(item.id, 'title', v) : undefined}
        />
        <InlineText
          slot={`item.${item.id}.desc`}
          fallback={item.description || item.meta || ''}
          page={page}
          editing={editing}
          as="p"
          style={{ margin: '3px 0 0', fontSize: 12.5, color: '#8792a4' }}
          block
          singleLine={false}
          commitOverride={editing ? (v) => editing.commitItemText(item.id, 'description', v) : undefined}
        />
      </div>
      <span className="gcb" style={{ position: 'static' }}>{kindLabel(item, t)}</span>
      {editing && (
        <button
          className="crm"
          title={t('contentHub.editor.removeFromHub')}
          onClick={(e) => {
            e.stopPropagation()
            editing.removeItem(item.id)
          }}
        >
          {I.close(12)}
        </button>
      )}
    </div>
  )

  const heroText = (
    <div>
      {text('hero.eyebrow', t('contentHub.canvas.heroEyebrow', { name: brandName }), { as: 'div', className: 'gheyebrow', block: true })}
      {text('hero.h1', t('contentHub.canvas.heroH1'), { as: 'h1', className: 'gh1', block: true })}
      {text('hero.lede', t('contentHub.canvas.heroLede'), { as: 'p', className: 'ghp', block: true, singleLine: false })}
      <div className="ghbtns">
        {editing ? (
          <>
            {text('hero.ctaPrimary', t('contentHub.canvas.ctaPrimary'), { as: 'button', className: 'gctabig' })}
            {text('hero.ctaSecondary', t('contentHub.canvas.ctaSecondary'), { as: 'button', className: 'gsec' })}
          </>
        ) : (
          <>
            {!isHidden('hero.ctaPrimary') && (
              <button className="gctabig" onClick={startTour}>{slotText('hero.ctaPrimary', t('contentHub.canvas.ctaPrimary')).text}</button>
            )}
            {!isHidden('hero.ctaSecondary') && (
              <button className="gsec" onClick={() => openHref('hero.ctaSecondary')}>{slotText('hero.ctaSecondary', t('contentHub.canvas.ctaSecondary')).text}</button>
            )}
          </>
        )}
      </div>
    </div>
  )

  const heroMediaInner = heroMedia ? <img src={heroMedia} alt="" /> : <span>{t('contentHub.canvas.heroMediaPlaceholder')}</span>
  const heroMediaBox = !editing && onOpenItem && heroItem ? (
    <button className="ghero-media" onClick={() => onOpenItem(heroItem)} aria-label={heroItem.title}>
      {heroMediaInner}
      {heroPlayable && <span className="gplay"><span>{I.play(18)}</span></span>}
    </button>
  ) : (
    <div className="ghero-media">{heroMediaInner}</div>
  )

  return (
    <div className="gal" style={accentStyle(brand)} onClick={editing ? () => editing.select(null) : undefined}>
      <div className="gnav">
        <div className="glogo">
          <span className="glmark">
            {brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}
          </span>
          {text('nav.brand', brandName)}
        </div>
        {editing ? (
          text('nav.cta', t('contentHub.canvas.navCta'), { as: 'button', className: 'gcta' })
        ) : (
          !isHidden('nav.cta') && <button className="gcta" onClick={() => openHref('nav.cta')}>{slotText('nav.cta', t('contentHub.canvas.navCta')).text}</button>
        )}
      </div>

      <div className="ghero" style={tpl.compactHero ? { padding: '38px 34px 30px' } : undefined}>
        {tpl.heroMediaFirst ? (
          <>
            {heroMediaBox}
            {heroText}
          </>
        ) : (
          <>
            {heroText}
            {heroMediaBox}
          </>
        )}
      </div>

      {showStats && (
        <div className="gband">
          {stats.map(statCell)}
          <div className="f1" />
          <span style={{ fontSize: 12, color: '#9aa4b6', fontFamily: 'var(--font-mono)' }}>
            {updatedAt ? t('contentHub.canvas.updatedLabel', { date: new Date(updatedAt).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) }) : null}
          </span>
        </div>
      )}

      {tpl.showGrid && (
        <div className="gcontent" ref={gridRef}>
          {text('grid.title', t('contentHub.canvas.gridTitle'), { as: 'h3', className: 'gtitle', block: true })}
          {text('grid.subtitle', t('contentHub.canvas.gridSubtitle', { count: items.length }), { as: 'p', className: 'gcsub', block: true })}
          {tpl.gridAsList ? (
            <div className="glist">
              {items.map(listRow)}
              {editing && (
                <button className="addtile" style={{ minHeight: 64, flexDirection: 'row' }} onClick={(e) => { e.stopPropagation(); editing.openPicker() }}>
                  {I.plus(16)}
                  {t('contentHub.editor.addContent')}
                </button>
              )}
            </div>
          ) : (
            <div className="ggrid">
              {items.map(card)}
              {editing && (
                <button className="addtile" onClick={(e) => { e.stopPropagation(); editing.openPicker() }}>
                  {I.plus(20)}
                  {t('contentHub.editor.addContent')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {tpl.showClosing && (
        <div className="gclose">
          {text('closing.h', t('contentHub.canvas.closingH'), { as: 'h3', block: true })}
          {text('closing.p', t('contentHub.canvas.closingP', { name: brandName }), { as: 'p', block: true, singleLine: false })}
          {editing ? (
            <div style={{ marginTop: 20 }}>
              {text('closing.cta', t('contentHub.canvas.navCta'), { as: 'button', className: 'gctabig' })}
            </div>
          ) : (
            !isHidden('closing.cta') && (
              <button className="gctabig" style={{ marginTop: 20 }} onClick={() => openHref('closing.cta')}>
                {slotText('closing.cta', t('contentHub.canvas.navCta')).text}
              </button>
            )
          )}
        </div>
      )}

      {(showFooter || showPoweredBy) && (
        <div className="gfoot">
          {showFooter && <span>{t('contentHub.canvas.footerPrivate', { year: new Date().getFullYear() })}</span>}
          {showPoweredBy && (
            <span className="pw">
              {I.layers(14)}
              {t('contentHub.player.poweredBy')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
