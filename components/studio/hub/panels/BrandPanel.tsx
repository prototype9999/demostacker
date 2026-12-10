'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import type { HubBrand, HubLayout, HubPage } from '@/lib/studio/hub-types'
import { DELETABLE_SLOTS, MAX_PARTNER_LOGOS, PALETTES, SLOT_LABEL_KEYS, accentOf, brandInitial } from '../hub-theme'
import { DEFAULT_TYPEFACE, HUB_TYPEFACES, typefaceDef, useHubTypefacePreviews } from '../hub-fonts'
import Select from '@/components/ui/Select'
import { HubIcons as I } from '../hub-icons'

async function uploadHubLogo(user: User, file: File): Promise<string> {
  if (!supabase) throw new Error('offline')
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const path = `${user.id}/hub/logo-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('media').upload(path, file, {
    upsert: true,
    contentType: file.type || 'image/png',
  })
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}

export default function BrandPanel({
  layout,
  brand,
  brandName,
  page,
  bandAvailable,
  logosAvailable,
  user,
  onBrand,
  onRestoreSlot,
  onPreviewQform,
}: {
  layout: HubLayout
  brand: HubBrand
  brandName: string
  page: HubPage
  /** Whether the current template renders the content band (hides the toggle when it can't). */
  bandAvailable: boolean
  /** Whether the current template renders the partner logo row (hides the uploader when it can't). */
  logosAvailable: boolean
  user: User | null
  onBrand: (patch: Partial<HubBrand>, opts?: { coalesceKey?: string }) => void
  onRestoreSlot: (slot: string) => void
  /** Open the ask-a-question form preview over the canvas (collections only). */
  onPreviewQform?: () => void
}) {
  const { t } = useTranslation()
  const fileInput = useRef<HTMLInputElement | null>(null)
  const partnerInput = useRef<HTMLInputElement | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(false)
  const [partnerUploading, setPartnerUploading] = useState(false)
  const [hex, setHex] = useState(brand.custom_hex ?? '')
  const palette = brand.palette ?? 'demostacker'
  const { acc } = accentOf(brand)
  const logoSize = brand.logo_size ?? (layout === 'stack' ? 32 : 30)
  const typeface = typefaceDef(brand.typeface).key
  useHubTypefacePreviews()

  // Keep the hex text field in sync when the colour picker updates the brand.
  useEffect(() => {
    setHex(brand.custom_hex ?? '')
  }, [brand.custom_hex])

  const hiddenSlots = Array.from(DELETABLE_SLOTS).filter((slot) => page.overrides?.[slot]?.hidden)

  const handleLogo = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/') || !user) return
    setUploading(true)
    setUploadError(false)
    try {
      const url = await uploadHubLogo(user, file)
      onBrand({ logo_url: url, logo_name: file.name })
    } catch {
      setUploadError(true)
    } finally {
      setUploading(false)
    }
  }

  const handlePartnerLogo = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/') || !user) return
    setPartnerUploading(true)
    try {
      const url = await uploadHubLogo(user, file)
      onBrand({ logos: [...(brand.logos ?? []), { url, name: file.name }] })
    } catch {
      // swallow — the row simply doesn't appear; the main uploader surfaces storage errors
    } finally {
      setPartnerUploading(false)
    }
  }

  const commitHex = () => {
    const clean = hex.trim().replace(/^#/, '')
    if (/^[0-9a-f]{6}$/i.test(clean)) onBrand({ palette: 'custom', custom_hex: `#${clean.toLowerCase()}` })
  }

  return (
    <>
      <span className="edsec">{t('contentHub.editor.logoSection')}</span>
      <div
        className={`logodrop ${dragOver ? 'dragover' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          handleLogo(e.dataTransfer.files?.[0])
        }}
      >
        <span className="logocur" style={{ background: acc }}>
          {brand.logo_url ? (
            <img src={brand.logo_url} alt="" style={brand.logo_fit === 'contain' ? { objectFit: 'contain' } : undefined} />
          ) : (
            brandInitial(brandName)
          )}
        </span>
        <div className="logometa">
          <div className="n">{brand.logo_name || t('contentHub.editor.logoNone')}</div>
          <div className="d">
            {uploading ? t('contentHub.editor.logoUploading') : uploadError ? t('contentHub.editor.logoError') : t('contentHub.editor.logoDropHint')}
          </div>
        </div>
        <button className="minib" disabled={uploading || !user} onClick={() => fileInput.current?.click()}>
          {t('contentHub.editor.logoReplace')}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleLogo(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {brand.logo_url && (
        <div className="logoctl">
          <div className="lrow">
            <span className="ln">{t('contentHub.editor.logoFitLabel')}</span>
            <div className="pvseg">
              <button className={`mode ${brand.logo_fit !== 'contain' ? 'on' : ''}`} onClick={() => onBrand({ logo_fit: 'cover' })}>
                {t('contentHub.editor.logoFitFill')}
              </button>
              <button className={`mode ${brand.logo_fit === 'contain' ? 'on' : ''}`} onClick={() => onBrand({ logo_fit: 'contain' })}>
                {t('contentHub.editor.logoFitContain')}
              </button>
            </div>
          </div>
          <div className="lrow">
            <span className="ln">{t('contentHub.editor.logoSizeLabel')}</span>
            <input
              type="range"
              min={20}
              max={56}
              step={2}
              value={logoSize}
              aria-label={t('contentHub.editor.logoSizeLabel')}
              onChange={(e) => onBrand({ logo_size: Number(e.target.value) }, { coalesceKey: 'logo-size' })}
            />
            <span className="lv">{logoSize}px</span>
          </div>
        </div>
      )}

      {logosAvailable && (
        <>
          <span className="edsec">{t('contentHub.editor.partnerLogosSection')}</span>
          <p className="edhint">{t('contentHub.editor.partnerLogosHint')}</p>
          {(brand.logos ?? []).map((l, i) => (
            <div className="crow" key={i}>
              <span className="pllogo"><img src={l.url} alt="" /></span>
              <span className="cn">{l.name ?? ''}</span>
              <button
                className="minib"
                onClick={() => onBrand({ logos: (brand.logos ?? []).filter((_, j) => j !== i) })}
              >
                {t('contentHub.editor.partnerLogoRemove')}
              </button>
            </div>
          ))}
          {(brand.logos ?? []).length < MAX_PARTNER_LOGOS && (
            <button className="minib" disabled={partnerUploading || !user} onClick={() => partnerInput.current?.click()}>
              {t('contentHub.editor.partnerLogoAdd')}
            </button>
          )}
          <div className="logoctl">
            <div className="lrow">
              <span className="ln">{t('contentHub.editor.logoSizeLabel')}</span>
              <div className="pvseg">
                {(['sm', 'md', 'lg'] as const).map((k) => (
                  <button
                    key={k}
                    className={`mode ${(brand.logos_size ?? 'md') === k ? 'on' : ''}`}
                    onClick={() => onBrand({ logos_size: k })}
                  >
                    {t(k === 'sm' ? 'studio.sizeSmall' : k === 'md' ? 'studio.sizeMedium' : 'studio.sizeLarge')}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <input
            ref={partnerInput}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              handlePartnerLogo(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </>
      )}

      <span className="edsec">{t('contentHub.editor.paletteSection')}</span>
      {PALETTES.map((p) => {
        const on = palette === p.key
        return (
          <button key={p.key} className={`pal ${on ? 'on' : ''}`} onClick={() => onBrand({ palette: p.key })}>
            <span className="swz">
              <i style={{ background: p.hex }} />
              <i style={{ background: '#101623' }} />
              <i style={{ background: p.soft.replace('.1)', '.35)') }} />
              <i style={{ background: '#ffffff' }} />
            </span>
            <span className="pn">{t(`contentHub.editor.${p.nameKey}`)}</span>
            {on && <span style={{ color: 'var(--primary)' }}>{I.check(15)}</span>}
          </button>
        )
      })}
      <div className={`pal ${palette === 'custom' ? 'on' : ''}`} style={{ cursor: 'default' }}>
        <label className="swz swzpick" title={t('contentHub.editor.pickColor')}>
          <i style={{ background: palette === 'custom' && brand.custom_hex ? brand.custom_hex : 'conic-gradient(#4f46e5,#0f766e,#b45309,#be123c,#4f46e5)' }} />
          <input
            type="color"
            aria-label={t('contentHub.editor.pickColor')}
            value={palette === 'custom' && brand.custom_hex ? brand.custom_hex : '#4f46e5'}
            onChange={(e) => onBrand({ palette: 'custom', custom_hex: e.target.value })}
          />
        </label>
        <span className="pn">{t('contentHub.editor.paletteCustom')}</span>
        <input
          className="hexin"
          value={hex}
          placeholder="#4F46E5"
          onChange={(e) => setHex(e.target.value)}
          onBlur={commitHex}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        />
      </div>

      <span className="edsec">{t('contentHub.editor.typefaceSection')}</span>
      <Select
        value={typeface}
        onValueChange={(v) => onBrand({ typeface: v })}
        ariaLabel={t('contentHub.editor.typefaceSection')}
        options={HUB_TYPEFACES.map((f) => ({
          value: f.key,
          label: f.label,
          style: { fontFamily: f.stack },
          hint:
            f.key === DEFAULT_TYPEFACE
              ? t('contentHub.editor.typefaceDefaultTag')
              : f.serif
                ? t('contentHub.editor.typefaceSerifTag')
                : t('contentHub.editor.typefaceSansTag'),
        }))}
      />

      <span className="edsec">{t('contentHub.editor.pageOptions')}</span>
      {layout === 'stack' && (
        <>
          <div className="crow">
            <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showProgressBar')}</span>
            <span
              className={`tglsm ${brand.show_progress !== false ? 'on' : ''}`}
              role="switch"
              aria-checked={brand.show_progress !== false}
              onClick={() => onBrand({ show_progress: brand.show_progress === false })}
            />
          </div>
          <div className="crow">
            <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.autoplayVideos')}</span>
            <span
              className={`tglsm ${brand.autoplay !== false ? 'on' : ''}`}
              role="switch"
              aria-checked={brand.autoplay !== false}
              onClick={() => onBrand({ autoplay: brand.autoplay === false })}
            />
          </div>
        </>
      )}
      {layout === 'collection' && (
        <>
          {bandAvailable && (
            <div className="crow">
              <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showStatsBand')}</span>
              <span
                className={`tglsm ${brand.show_stats !== false ? 'on' : ''}`}
                role="switch"
                aria-checked={brand.show_stats !== false}
                onClick={() => onBrand({ show_stats: brand.show_stats === false })}
              />
            </div>
          )}
          <div className="crow">
            <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showAllTab')}</span>
            <span
              className={`tglsm ${brand.show_all_tab !== false ? 'on' : ''}`}
              role="switch"
              aria-checked={brand.show_all_tab !== false}
              onClick={() => onBrand({ show_all_tab: brand.show_all_tab === false })}
            />
          </div>
        </>
      )}
      <div className="crow">
        <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showFooter')}</span>
        <span
          className={`tglsm ${brand.show_footer !== false ? 'on' : ''}`}
          role="switch"
          aria-checked={brand.show_footer !== false}
          onClick={() => onBrand({ show_footer: brand.show_footer === false })}
        />
      </div>
      <PoweredByToggle brand={brand} onBrand={onBrand} />
      {layout === 'collection' && (
        <div className="crow">
          <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.openInNewTab')}</span>
          <span
            className={`tglsm ${brand.content_open_mode === 'newtab' ? 'on' : ''}`}
            role="switch"
            aria-checked={brand.content_open_mode === 'newtab'}
            onClick={() => onBrand({ content_open_mode: brand.content_open_mode === 'newtab' ? 'overlay' : 'newtab' })}
          />
        </div>
      )}

      {layout === 'collection' && onPreviewQform && (
        <>
          <span className="edsec">{t('contentHub.editor.qformSection')}</span>
          <div className="crow">
            <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.qformEdit')}</span>
            <button
              className="minib"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={onPreviewQform}
            >
              {I.chat(14)}
              {t('contentHub.editor.preview')}
            </button>
          </div>
          <p className="edhint">{t('contentHub.editor.qformHint')}</p>
        </>
      )}

      {layout === 'collection' && hiddenSlots.length > 0 && (
        <>
          <span className="edsec">{t('contentHub.editor.hiddenElements')}</span>
          {hiddenSlots.map((slot) => (
            <div className="crow" key={slot}>
              <span className="cn">{t(`contentHub.editor.${SLOT_LABEL_KEYS[slot]}`)}</span>
              <button
                className="minib"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => onRestoreSlot(slot)}
                title={t('contentHub.editor.restore')}
              >
                {I.eye(14)}
                {t('contentHub.editor.restore')}
              </button>
            </div>
          ))}
        </>
      )}
    </>
  )
}

/** "Show Powered by" toggle. Locked on for Free-plan Cloud orgs — the public page
 *  forces it on server-side anyway (get_share_by_token.branding_required). */
function PoweredByToggle({ brand, onBrand }: { brand: HubBrand; onBrand: (patch: Partial<HubBrand>) => void }) {
  const { t } = useTranslation()
  const { plan } = useOrg()
  const locked = plan === 'free'
  const on = locked || brand.show_powered_by !== false
  return (
    <div className="crow">
      <span className="cn" style={{ fontWeight: 600 }}>
        {t('contentHub.editor.showPoweredBy')}
        {locked && (
          <span style={{ display: 'block', fontWeight: 400, fontSize: 11.5, color: 'var(--text-muted)' }}>
            {t('plan.poweredByRequired')}{' '}
            <a href="/checkout/" style={{ color: 'var(--primary)', fontWeight: 600 }}>{t('plan.upgrade')}</a>
          </span>
        )}
      </span>
      <span
        className={`tglsm ${on ? 'on' : ''}`}
        role="switch"
        aria-checked={on}
        aria-disabled={locked}
        style={locked ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
        onClick={locked ? undefined : () => onBrand({ show_powered_by: brand.show_powered_by === false })}
      />
    </div>
  )
}
