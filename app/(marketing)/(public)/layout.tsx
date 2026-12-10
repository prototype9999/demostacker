import PublicShell from '@/components/public/PublicShell'
import HydrationSafeI18n from '@/components/public/HydrationSafeI18n'
import '@/components/public/public.css'

// Shared chrome for the app's public pages (/checkout, /whats-new). Route groups
// don't change URLs. The marketing website lives in a separate private repo.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <HydrationSafeI18n>
      <PublicShell>{children}</PublicShell>
    </HydrationSafeI18n>
  )
}
