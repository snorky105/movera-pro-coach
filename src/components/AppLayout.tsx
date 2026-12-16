import { Outlet } from "react-router-dom";
import { Search, Bell, Plus } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import RoleSwitcher from "@/components/RoleSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AppLayout() {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 flex items-center justify-between gap-4 px-6 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-30">
            <div className="flex items-center gap-3 flex-1 max-w-xl">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cerca atleti, schede, esercizi..."
                  className="pl-9 h-9 bg-muted/50 border-transparent focus-visible:bg-background"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <RoleSwitcher />
              <Button variant="ghost" size="icon" className="relative h-9 w-9">
                <Bell className="h-4 w-4" />
                <span className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-accent animate-pulse-soft" />
              </Button>
              <Button size="sm" className="bg-primary hover:bg-primary/90 gap-1.5">
                <Plus className="h-4 w-4" />
                Nuovo
              </Button>
            </div>
          </header>

          <main className="flex-1 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
