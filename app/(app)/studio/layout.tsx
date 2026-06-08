import StudioAuthGate from '@/components/studio/StudioAuthGate'

// Studio workspace shell: an auth gate inside the shared (app) layout. The
// studio sub-nav now lives in the global contextual SubNav (rendered by AppShell).
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudioAuthGate>
      <div className="h-full" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
        {children}
      </div>
    </StudioAuthGate>
  )
}
