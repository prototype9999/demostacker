'use client'

import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { HubBrand } from '@/lib/studio/hub-types'
import { PALETTES, accentOf, brandInitial } from '../hub-theme'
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
  brand,
  brandName,
  user,
  onBrand,
}: {
  brand: HubBrand
  brandName: string
  user: User | null
  onBrand: (patch: Partial<HubBrand>) => void
}) {
  const { t } = useTranslation()
  const fileInput = useRef<HTMLInputElement | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(false)
  const [hex, setHex] = useState(brand.custom_hex ?? '')
  const palette = brand.palette ?? 'indigo'
  const { acc } = accentOf(brand)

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
          {brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}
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
        <span className="swz">
          <i style={{ background: palette === 'custom' && brand.custom_hex ? brand.custom_hex : 'conic-gradient(#4f46e5,#0f766e,#b45309,#be123c,#4f46e5)' }} />
        </span>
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
      <div className="fontrow" title={t('contentHub.editor.typefaceSoon')}>
        <span className="aa">Aa</span>
        <div style={{ flex: 1, lineHeight: 1.3 }}>
          <div className="fn">{t('contentHub.editor.typefaceDefault')}</div>
          <div className="fd">{t('contentHub.editor.typefaceDefaultSub')}</div>
        </div>
      </div>

      <span className="edsec">{t('contentHub.editor.pageOptions')}</span>
      <div className="crow">
        <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showPoweredBy')}</span>
        <span
          className={`tglsm ${brand.show_powered_by !== false ? 'on' : ''}`}
          role="switch"
          aria-checked={brand.show_powered_by !== false}
          onClick={() => onBrand({ show_powered_by: brand.show_powered_by === false })}
        />
      </div>
      <div className="crow">
        <span className="cn" style={{ fontWeight: 600 }}>{t('contentHub.editor.showStatsBand')}</span>
        <span
          className={`tglsm ${brand.show_stats !== false ? 'on' : ''}`}
          role="switch"
          aria-checked={brand.show_stats !== false}
          onClick={() => onBrand({ show_stats: brand.show_stats === false })}
        />
      </div>
    </>
  )
}
