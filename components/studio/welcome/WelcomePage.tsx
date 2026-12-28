'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { isCloudEdition } from '@/lib/edition'
import { listDemos } from '@/lib/studio/demo-service'
import { listOwnHubs } from '@/lib/studio/hub-service'
import { SAMPLE_IDS, samplePlayUrl } from '@/lib/onboarding/sample-catalog'
import { copyTemplateDemo, isSampleHub, seedSampleContent, workspaceLooksNew } from '@/lib/onboarding/seed-samples'
import { loadWelcomeState, saveWelcomeState, type WelcomeState } from '@/lib/onboarding/welcome-state'
import { listLocalDemos } from '@/lib/onboarding/local-demos'
import SetupChecklist from '@/components/cloud/SetupChecklist'
import { isSampleDemo } from '@/lib/onboarding/sample-catalog'
import type { DemoListItem } from '@/lib/studio/types'
import type { Hub } from '@/lib/studio/hub-types'

async function loadWorkspaceLists(
  user: ReturnType<typeof useStudioAuth>['user'],
): Promise<{ demos: DemoListItem[]; hubs: Hub[] }> {
  if (!supabase || !user) {
    return { demos: listLocalDemos(), hubs: await listOwnHubs(null, null) }
  }
  const [demos, hubs] = await Promise.all([
    listDemos(supabase, user),
    listOwnHubs(supabase, user),
  ])
  return { demos, hubs }
}

export default function WelcomePage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user } = useStudioAuth()
  const { canCreate, canManageOrg, hasFeature, organization, loading: orgLoading, fullName } = useOrg()
  const offline = !supabase
  const canAuthor = offline || canCreate
  const [state, setState] = useState<WelcomeState | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [demoCount, setDemoCount] = useState(0)
  const [hubCount, setHubCount] = useState(0)
  const [listsReady, setListsReady] = useState(false)
  const [isNew, setIsNew] = useState(false)

  const applyLists = useCallback((demos: DemoListItem[], hubs: Hub[]) => {
    setDemoCount(demos.filter((d) => !isSampleDemo(d.tags)).length)
    setHubCount(hubs.filter((h) => !isSampleHub(h)).length)
    setIsNew(workspaceLooksNew(demos, hubs))
    setListsReady(true)
  }, [])

  const refreshLists = useCallback(async () => {
    const { demos, hubs } = await loadWorkspaceLists(user)
    applyLists(demos, hubs)
  }, [user, applyLists])

  useEffect(() => {
    if (orgLoading) return
    let cancelled = false
    ;(async () => {
      const current = await loadWelcomeState(supabase, user)
      if (cancelled) return
      setState(current)
      try {
        const { demos, hubs } = await loadWorkspaceLists(user)
        if (cancelled) return
        applyLists(demos, hubs)
        setLoadFailed(false)
        // Only seed when we successfully confirmed the workspace is empty.
        // A failed list must not look like "no content" or samples would land
        // in an existing workspace.
        if (canAuthor && !current.samplesProvisioned && workspaceLooksNew(demos, hubs)) {
          setBusy(true)
          try {
            const next = await seedSampleContent(supabase, user, organization?.id ?? null)
            if (!cancelled) setState(next)
            if (!cancelled) await refreshLists()
          } catch {
            if (!cancelled) setError(t('welcome.seedFailed'))
          }
        }
      } catch {
        if (!cancelled) {
          setLoadFailed(true)
          setError(t('welcome.loadFailed'))
          setListsReady(true)
        }
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => { cancelled = true }
  }, [orgLoading, canAuthor, user, organization?.id, applyLists, refreshLists, t])

  const first = (fullName ?? '').trim().split(/\s+/)[0]
  const playGetting = samplePlayUrl(SAMPLE_IDS.gettingStarted, state?.gettingStartedToken)
  const playTemplate = samplePlayUrl(SAMPLE_IDS.lumenTemplate)
  const hubHref = state?.hubId ? `/studio/content/?hub=${state.hubId}&screen=preview` : '/studio/content/'

  const skip = async () => {
    await saveWelcomeState(supabase, user, { welcomeSeen: true })
    router.push('/studio/')
  }

  const addSamples = async () => {
    setBusy(true)
    setError('')
    setLoadFailed(false)
    try {
      const next = await seedSampleContent(supabase, user, organization?.id ?? null)
      setState(next)
      await refreshLists()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('welcome.seedFailed'))
    } finally {
      setBusy(false)
    }
  }

  const copyTemplate = async () => {
    setBusy(true)
    setError('')
    try {
      const result = await copyTemplateDemo(supabase, user, state?.templateId, t('collab.copySuffix'))
      setCopied(true)
      router.push(result.playUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('welcome.copyFailed'))
    } finally {
      setBusy(false)
    }
  }

  const showSamples = !!state?.samplesProvisioned
  const aiOn = hasFeature('aiAssist')

  const tips = useMemo(() => [
    t('welcome.tipName'),
    t('welcome.tipPublish'),
    t('welcome.tipLive'),
  ], [t])

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '32px 28px 64px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start' }}>
        <div>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--primary-ink)' }}>
            {t('welcome.eyebrow')}
          </p>
          <h1 style={{ margin: '8px 0 8px', fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
            {first ? t('welcome.titleNamed', { name: first }) : t('welcome.title')}
          </h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: 'var(--text-muted)', maxWidth: 680 }}>
            {t('welcome.lede')}
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={skip}>{t('welcome.skip')}</button>
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, color: 'var(--rose)', fontWeight: 600 }}>{error}</p>
      )}

      {!canAuthor && !orgLoading && (
        <section style={card}>
          <h2 style={h2}>{t('welcome.viewerTitle')}</h2>
          <p style={muted}>{t('welcome.viewerBody')}</p>
          <Link href="/hub/" className="btn btn-primary">{t('welcome.viewerCta')}</Link>
        </section>
      )}

      {canAuthor && (
        <>
          <section style={card} aria-labelledby="welcome-video">
            <h2 id="welcome-video" style={h2}>{t('welcome.videoTitle')}</h2>
            <p style={muted}>{t('welcome.videoBody')}</p>
            <video
              controls
              playsInline
              preload="metadata"
              poster="/onboarding/explainer-poster.jpg"
              src="/onboarding/explainer.mp4"
              style={{ width: '100%', borderRadius: 'var(--r-lg)', background: 'var(--panel-2)', aspectRatio: '1200 / 710' }}
            >
              {t('welcome.videoFallback')}
            </video>
          </section>

          <section style={card} aria-labelledby="welcome-samples">
            <h2 id="welcome-samples" style={h2}>{t('welcome.samplesTitle')}</h2>
            <p style={muted}>{t('welcome.samplesBody')}</p>
            {!showSamples && !loadFailed && listsReady && (!isNew || !!error) && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={addSamples}>
                {busy ? t('common.loading') : t('welcome.addSamples')}
              </button>
            )}
            {busy && !showSamples && <p style={muted}>{t('welcome.preparing')}</p>}
            {showSamples && (
              <div className="welcome-sample-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14, marginTop: 8 }}>
                <SampleCard
                  image="/onboarding/getting-started/02-editor.jpg"
                  title={t('welcome.cardTourTitle')}
                  body={t('welcome.cardTourBody')}
                  href={playGetting}
                  cta={t('welcome.play')}
                />
                <SampleCard
                  image="/onboarding/lumen/01-overview.png"
                  title={t('welcome.cardTemplateTitle')}
                  body={t('welcome.cardTemplateBody')}
                  href={playTemplate}
                  cta={t('welcome.play')}
                  extra={
                    <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={copyTemplate}>
                      {copied ? t('welcome.copied') : t('welcome.copyTemplate')}
                    </button>
                  }
                />
                <SampleCard
                  image="/onboarding/getting-started/06-hub-brand.jpg"
                  title={t('welcome.cardHubTitle')}
                  body={t('welcome.cardHubBody')}
                  href={hubHref}
                  cta={t('welcome.openHub')}
                />
              </div>
            )}
          </section>

          <section style={card}>
            <h2 style={h2}>{t('welcome.tipsTitle')}</h2>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {tips.map((tip) => (
                <li key={tip} style={{ fontSize: 14.5, lineHeight: 1.5, color: 'var(--text)' }}>{tip}</li>
              ))}
            </ul>
            <p style={{ ...muted, marginTop: 12 }}>
              {t('welcome.tipPublishLink')}{' '}
              <Link href="/help/?article=sharing-permissions">{t('welcome.publishingHelp')}</Link>
              {' · '}
              <Link href="/studio/demos/">{t('welcome.openDemos')}</Link>
            </p>
          </section>

          {isCloudEdition() ? (
            <SetupChecklist demoCount={demoCount} hubCount={hubCount} ready={listsReady} />
          ) : (
            <section style={card}>
              <h2 style={h2}>{t('onboarding.checklist.title')}</h2>
              <ol style={{ margin: '10px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <li>{t('onboarding.checklist.items.demo.title')} — <Link href="/studio/record/">{t('onboarding.checklist.items.demo.cta')}</Link></li>
                {aiOn && <li>{t('onboarding.checklist.items.ai.title')}</li>}
                <li>{t('onboarding.checklist.items.hub.title')} — <Link href="/studio/content/">{t('onboarding.checklist.items.hub.cta')}</Link></li>
                {canManageOrg && <li>{t('onboarding.checklist.items.invite.title')} — <Link href="/org-admin/?tab=members">{t('onboarding.checklist.items.invite.cta')}</Link></li>}
              </ol>
            </section>
          )}
        </>
      )}

      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
        {t('welcome.credits')}{' '}
        <Link href="/help/?article=sample-content-credits">{t('welcome.creditsLink')}</Link>
      </p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={skip}>{t('welcome.continue')}</button>
        <button type="button" className="btn btn-ghost" onClick={skip}>{t('welcome.backHome')}</button>
      </div>

      <style>{`
        @media (max-width: 860px) {
          .welcome-sample-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  )
}

function SampleCard({
  image, title, body, href, cta, extra,
}: {
  image: string
  title: string
  body: string
  href: string
  cta: string
  extra?: React.ReactNode
}) {
  return (
    <article style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', overflow: 'hidden', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: 'var(--panel-2)', aspectRatio: '16 / 10', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </div>
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{title}</h3>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: 'var(--text-muted)', flex: 1 }}>{body}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a href={href} className="btn btn-primary btn-sm">{cta}</a>
          {extra}
        </div>
      </div>
    </article>
  )
}

const card: CSSProperties = {
  background: 'var(--panel)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-xl)',
  boxShadow: 'var(--sh-sm)',
  padding: '22px 24px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
}
const h2: CSSProperties = { margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em' }
const muted: CSSProperties = { margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)' }
