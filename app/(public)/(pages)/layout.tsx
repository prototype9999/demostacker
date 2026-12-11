import PublicPageShell from '@/components/public/PublicPageShell'
import HydrationSafeI18n from '@/components/public/HydrationSafeI18n'
import '@/components/public/public-pages.css'

// Shared chrome for the app's public pages (/checkout, /whats-new). Route groups
// don't change URLs. The marketing website lives in a separate private repo.
export default function PublicPagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <HydrationSafeI18n>
      <PublicPageShell>{children}</PublicPageShell>
    </HydrationSafeI18n>
  )
}
