import { Menu } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useSidebar } from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/useAuth";
import { isActivePath, TABS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ITEM =
  "flex flex-1 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground touch-manipulation select-none transition-transform duration-150 ease-out active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/** Sul telefono: le quattro pagine più usate a portata di pollice. "Menu" apre tutte le altre. */
export function TabBar() {
  const { activeRole } = useAuth();
  const { pathname } = useLocation();
  const { openMobile, setOpenMobile } = useSidebar();
  const tabs = activeRole ? TABS[activeRole] : undefined;
  if (!activeRole || !tabs) return null;
  const elsewhere = !tabs.some((t) => isActivePath(activeRole, t.url, pathname));

  return (
    <nav
      aria-label="Pagine principali"
      className="tab-bar fixed inset-x-0 bottom-0 z-30 flex h-[--tab-bar] border-t border-border bg-card pb-[env(safe-area-inset-bottom,0px)] md:hidden"
    >
      {tabs.map((t) => {
        const on = isActivePath(activeRole, t.url, pathname);
        return (
          <Link key={t.url} to={t.url} aria-current={on ? "page" : undefined} className={cn(ITEM, on && "text-foreground")}>
            <Icon icon={t.icon} on={on} />
            <span className="max-w-full truncate">{t.label}</span>
          </Link>
        );
      })}
      <button type="button" aria-expanded={openMobile} onClick={() => setOpenMobile(true)} className={cn(ITEM, elsewhere && "text-foreground")}>
        <Icon icon={Menu} on={elsewhere} />
        Menu
      </button>
    </nav>
  );
}

function Icon({ icon: I, on }: { icon: typeof Menu; on: boolean }) {
  return (
    <span className={cn("grid h-7 w-12 place-items-center rounded-full", on && "bg-lane-yellow text-foreground")}>
      <I aria-hidden className="h-5 w-5" />
    </span>
  );
}
