import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import PageLoader from "@/components/PageLoader";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { BillingBanner } from "@/components/BillingBanner";
import { AppSidebar } from "@/components/AppSidebar";
import { GlobalSearch } from "@/components/GlobalSearch";
import { NotificationBell } from "@/components/NotificationBell";
import RoleSwitcher from "@/components/RoleSwitcher";

export default function AppLayout() {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 flex items-center justify-between gap-4 px-6 border-b border-border bg-background/80 sticky top-0 z-30">
            <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              <GlobalSearch />
            </div>

            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <NotificationBell />
            </div>
          </header>

          <BillingBanner />
          <main className="flex-1 overflow-auto">
            {/* Il menu resta visibile mentre si scarica la pagina. */}
            <Suspense fallback={<PageLoader className="min-h-[50vh]" />}><Outlet /></Suspense>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
