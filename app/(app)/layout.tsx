import Banner from '@/components/Banner'
import AppShell from '@/components/AppShell'
import { I18nProvider } from '@/components/I18nProvider'
import { ViewModeProvider } from '@/lib/view-mode-context'
import { OrgProvider } from '@/lib/org-context'
import { NotificationsProvider } from '@/lib/notifications-context'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <I18nProvider>
      <ViewModeProvider>
        <OrgProvider>
          <NotificationsProvider>
            <Banner />
            <AppShell>{children}</AppShell>
          </NotificationsProvider>
        </OrgProvider>
      </ViewModeProvider>
    </I18nProvider>
  )
}
