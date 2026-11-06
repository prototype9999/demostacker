'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { AppConfig } from '@/lib/types'
import type { Hub } from '@/lib/studio/hub-types'
import { syncBoothHubToOfflineConfig, syncHubToBoothConfig } from '@/lib/studio/hub-service'
import { buildOfflineHTML } from '@/lib/offline-html-template'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'

type BundleStatus = 'idle' | 'loading' | 'done' | 'error'

/**
 * Offline / USB bundle download, relocated from the old Content Stack page.
 * Syncs the hub into the booth config first so the bundled config.json and
 * regenerated offline.html reflect the hub's current content.
 */
export default function UsbBundleModal({
  hub,
  user,
  onSynced,
  onClose,
}: {
  hub: Hub
  user: User | null
  /** Fired after the hub is written through to the booth config (it becomes the active booth stack). */
  onSynced?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [bundleStatus, setBundleStatus] = useState<BundleStatus>('idle')
  const [downloaded, setDownloaded] = useState(false)

  // Write-through so the bundle carries this hub's latest content. Side effect:
  // this hub becomes the active booth content (onSynced lets the list reflect
  // it). Booth hubs flatten their landing + every referenced stack into
  // config.booth; stacks keep the classic single-event sync.
  useEffect(() => {
    let cancelled = false
    const sync = hub.layout === 'booth' ? syncBoothHubToOfflineConfig : syncHubToBoothConfig
    sync(supabase, user, hub)
      .then((cfg) => {
        if (cancelled) return
        setConfig(cfg)
        onSynced?.()
      })
      .catch(() => { if (!cancelled) setConfig(null) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, user])

  const downloadUsbBundle = useCallback(async () => {
    if (!config) return
    setBundleStatus('loading')
    try {
      const JSZip = (await import('jszip')).default
      const res = await fetch('/usb-bundle.zip')
      if (!res.ok) {
        setBundleStatus('error')
        setTimeout(() => setBundleStatus('idle'), 6000)
        return
      }
      const arrayBuffer = await res.arrayBuffer()
      const zip = await JSZip.loadAsync(arrayBuffer)

      // Update config inside the bundle
      zip.file('demostacker/config.json', JSON.stringify(config, null, 2))

      // Regenerate offline.html from current config so it matches — booth
      // bundles get the landing + stack switcher variant.
      const activeEvent = config.events.find((e) => e.id === config.activeEventId) ?? config.events[0]
      const topics = activeEvent?.topics ?? []
      let logoSvg = ''
      try {
        const logoRes = await fetch('/demostacker-mark.svg')
        if (logoRes.ok) logoSvg = await logoRes.text()
      } catch {}
      zip.file('offline.html', buildOfflineHTML(topics, logoSvg, config.booth ?? null))

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'demostacker-offline-bundle.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBundleStatus('done')
      setTimeout(() => setBundleStatus('idle'), 4000)
    } catch {
      setBundleStatus('error')
      setTimeout(() => setBundleStatus('idle'), 6000)
    }
  }, [config])

  const downloadConfig = useCallback(() => {
    if (!config) return
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'config.json'
    a.click()
    URL.revokeObjectURL(url)
    setDownloaded(true)
    setTimeout(() => setDownloaded(false), 3000)
  }, [config])

  const bundleLabel =
    bundleStatus === 'loading' ? t('admin.preparingBundle') :
    bundleStatus === 'done' ? t('admin.downloaded') :
    t('admin.downloadBundle')

  return (
    <Modal open onClose={onClose} maxWidth={560} title={t('admin.offlineBannerTitle')} subtitle={hub.name}>
      <div className="hub-app">
        <p className="edhint" style={{ marginBottom: 12 }}>{t('admin.offlineBannerDesc')}</p>
        <ol style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.7, paddingLeft: 18, margin: '0 0 16px' }}>
          <li>{t('admin.offlineStep1')}</li>
          <li>{t('admin.offlineStep2')}</li>
          <li>{t('admin.offlineStep3')} <code>demostacker/videos/</code>, <code>demostacker/images/</code>, {t('admin.offlineStep3b')} <code>demostacker/pdfs/</code></li>
          <li>{t('admin.offlineStep4')} <code>start-windows.bat</code> {t('admin.offlineStep4b')} <code>start-mac.sh</code></li>
        </ol>
        {hub.layout === 'booth' && (
          <p className="edhint" style={{ marginBottom: 14 }}>{t('admin.boothBundleNote')}</p>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btnp" onClick={downloadUsbBundle} disabled={bundleStatus === 'loading' || !config}>
            {I.usb()} {bundleLabel}
          </button>
          <button className="btn btng" onClick={downloadConfig} disabled={!config}>
            {downloaded ? t('admin.downloaded') : t('admin.configOnly')}
          </button>
        </div>
        {bundleStatus === 'error' && (
          <p style={{ marginTop: 12, fontSize: 12, color: 'var(--rose)' }}>{t('admin.bundleError')}</p>
        )}
      </div>
    </Modal>
  )
}
