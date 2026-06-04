import StudioAuthGate from '@/components/studio/StudioAuthGate'
import StudioNav from '@/components/studio/StudioNav'

// Studio workspace shell: an auth gate + its own sub-nav, rendered inside the
// shared (app) layout. It deliberately does NOT depend on the Hub-only view mode.
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudioAuthGate>
      <div className="flex flex-col h-full" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
        <StudioNav />
        <div className="flex-1 overflow-auto">{children}</div>
      </div>
    </StudioAuthGate>
  )
}
