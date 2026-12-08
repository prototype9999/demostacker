import MarketingShell from '@/components/marketing/MarketingShell'
import HydrationSafeI18n from '@/components/marketing/HydrationSafeI18n'
import '@/components/marketing/marketing.css'

// Shared chrome (nav + footer) for the public marketing pages. Route groups
// don't change URLs: /, /features, /pricing, /community, /about, /whats-new,
// /privacy and /checkout all render inside this shell. /login, /help and the
// /s, /d share routes keep their own chrome.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <HydrationSafeI18n>
      <MarketingShell>{children}</MarketingShell>
    </HydrationSafeI18n>
  )
}
