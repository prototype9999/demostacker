import Banner from '@/components/Banner'
import AppShell from '@/components/AppShell'
import { I18nProvider } from '@/components/I18nProvider'
import { ViewModeProvider } from '@/lib/view-mode-context'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <I18nProvider>
      <ViewModeProvider>
        <Banner />
        <AppShell>{children}</AppShell>
      </ViewModeProvider>
    </I18nProvider>
  )
}
