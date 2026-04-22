import Banner from '@/components/Banner'
import TabBar from '@/components/TabBar'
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
        <TabBar />
        <main className="h-[calc(100vh-84px)]">
          {children}
        </main>
      </ViewModeProvider>
    </I18nProvider>
  )
}
