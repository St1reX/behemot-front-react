import { Outlet, useMatches, useNavigation } from 'react-router'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppSidebar } from './AppSidebar'

const horizontalPadding = 'px-4 sm:px-6 lg:px-8'

export function AppLayout() {
  const navigation = useNavigation()
  const pageHandle = useMatches().at(-1)?.handle
  const fullWidth = typeof pageHandle === 'object' && pageHandle !== null
    && 'fullWidth' in pageHandle && pageHandle.fullWidth === true

  return (
    <TooltipProvider>
      <SidebarProvider className="font-sans">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Przejdź do treści
        </a>
        <AppSidebar />
        <SidebarInset id="main-content" className="min-w-0">
          <div className="w-full py-6">
            <div className={`mb-6 flex items-center gap-2 text-sm text-muted-foreground ${horizontalPadding}`}>
              <SidebarTrigger title="Zwiń lub rozwiń nawigację" />
              <span>Panel zarządzania</span>
              {navigation.state === 'loading' && <span role="status" className="ml-auto">Wczytywanie strony…</span>}
            </div>
            <div className={fullWidth ? 'px-3 sm:px-4' : horizontalPadding}>
              <Outlet />
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
