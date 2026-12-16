import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Wordmark } from "@/components/Wordmark";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { NAV } from "@/lib/navigation";
import { ROLE_HOME, ROLE_LABELS } from "@/lib/roles";

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, activeRole, fullName, avatarUrl, signOut } = useAuth();
  const { toast } = useToast();
  const groups = activeRole ? NAV[activeRole] : [];
  // La home dell'area è prefisso di tutte le sue pagine: confronto esatto.
  const isActive = (path: string) =>
    activeRole && path === ROLE_HOME[activeRole] ? pathname === path : pathname.startsWith(path);

  const displayName =
    fullName ||
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Coach";
  const initials = displayName
    .split(" ")
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const handleLogout = async () => {
    await signOut();
    toast({ title: "Logout effettuato" });
    navigate("/", { replace: true });
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="px-4 py-5">
        <NavLink to="/app" className="flex items-center gap-2.5 group">
          <Wordmark short={collapsed} className="text-xl text-sidebar-foreground" />
        </NavLink>
      </SidebarHeader>

      <SidebarContent className="px-2">
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            {!collapsed && (
              <SidebarGroupLabel className="text-xs text-sidebar-foreground/80 font-medium px-3">
                {group.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(item.url)}
                      className="data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground data-[active=true]:font-semibold rounded-md h-10"
                    >
                      <NavLink to={item.url} className="flex items-center gap-3">
                        <item.icon className="h-[18px] w-[18px] shrink-0" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-1.5">
          <NavLink
            to="/app/account"
            aria-label="Il mio account"
            title="Il mio account"
            className="flex flex-1 min-w-0 items-center gap-3 rounded-lg hover:opacity-80 transition-base"
          >
            <Avatar className="h-9 w-9 ">
              {avatarUrl && <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" className="object-cover" />}
              <AvatarFallback className="bg-white text-primary text-xs font-bold">
                {initials || "U"}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium truncate">{displayName}</p>
                  {activeRole && (
                    <Badge
                      variant="outline"
                      className="h-5 px-1.5 text-[11px] font-medium border-sidebar-foreground/50 text-sidebar-foreground shrink-0"
                    >
                      {ROLE_LABELS[activeRole]}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-sidebar-foreground/80 truncate">{user?.email}</p>
              </div>
            )}
          </NavLink>
          {!collapsed && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Esci"
              className="text-sidebar-foreground/80 hover:text-sidebar-foreground transition-base"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
