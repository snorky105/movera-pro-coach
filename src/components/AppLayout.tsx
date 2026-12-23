import { Suspense, useEffect } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import PageLoader from "@/components/PageLoader";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useBrandTheme } from "@/components/BrandLine";
import { BillingBanner } from "@/components/BillingBanner";
import { AppSidebar } from "@/components/AppSidebar";
import { GlobalSearch } from "@/components/GlobalSearch";
import { NotificationBell } from "@/components/NotificationBell";
import RoleSwitcher from "@/components/RoleSwitcher";
import { TabBar } from "@/components/TabBar";
import { useAuth } from "@/hooks/useAuth";

/** Una pagina nuova si legge dall'inizio; con il tasto indietro si ritrova il punto di prima. */
function useScrollToTop() {
  const { pathname } = useLocation();
  const back = useNavigationType() === "POP";
  useEffect(() => {
    if (!back) window.scrollTo(0, 0);
  }, [pathname, back]);
}

export default function AppLayout() {
  useScrollToTop();
  useBrandTheme(useAuth().activeRole === "atleta");
  return (
    <SidebarProvider>
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-lane-yellow focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground"
      >
        Vai al contenuto
      </a>
      <div className="flex min-h-svh w-full bg-background">
        <AppSidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6 md:h-16 md:px-8">
            <div className="flex min-w-0 max-w-xl flex-1 items-center gap-3">
              {/* Sul telefono il menu si apre dalla barra in basso. */}
              <SidebarTrigger className="hidden text-muted-foreground hover:text-foreground md:inline-flex" />
              <GlobalSearch />
            </div>

            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <NotificationBell />
            </div>
          </header>

          <BillingBanner />
          <main id="contenuto" tabIndex={-1} className="flex-1 pb-[--tab-bar] focus:outline-none">
            {/* Il menu resta visibile mentre si scarica la pagina. */}
            <Suspense fallback={<PageLoader className="min-h-[50vh]" />}><Outlet /></Suspense>
          </main>
        </div>
      </div>
      <TabBar />
    </SidebarProvider>
  );
}
