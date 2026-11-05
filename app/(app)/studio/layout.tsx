import StudioAuthGate from '@/components/studio/StudioAuthGate'
import StudioShell from '@/components/studio/StudioShell'

// Studio workspace shell: an auth gate inside the shared (app) layout, then the
// side rail (Home, demos, record, content, analytics). Editors opt out of the rail.
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudioAuthGate>
      <div className="cs-app h-full" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
        <StudioShell>{children}</StudioShell>
      </div>
    </StudioAuthGate>
  )
}
