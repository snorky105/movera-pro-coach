import { Link, Outlet, NavLink } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LegalLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-gradient-primary flex items-center justify-center shadow-soft transition-base group-hover:scale-105">
              <span className="font-display text-primary-foreground text-lg font-semibold leading-none">
                M
              </span>
            </div>
            <span className="font-display text-xl font-semibold tracking-tight">Movera</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm">
            <NavLink
              to="/privacy"
              className={({ isActive }) =>
                `transition-base ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`
              }
            >
              Privacy
            </NavLink>
            <NavLink
              to="/termini"
              className={({ isActive }) =>
                `transition-base ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`
              }
            >
              Termini
            </NavLink>
            <NavLink
              to="/cookie"
              className={({ isActive }) =>
                `transition-base ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`
              }
            >
              Cookie
            </NavLink>
            <NavLink
              to="/contatti"
              className={({ isActive }) =>
                `transition-base ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`
              }
            >
              Contatti
            </NavLink>
          </nav>

          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="container max-w-3xl py-16 md:py-24">
        <Outlet />
      </main>

      <footer className="border-t border-border/60">
        <div className="container py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <span>© {new Date().getFullYear()} Movera</span>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="hover:text-foreground transition-base">Privacy</Link>
            <Link to="/termini" className="hover:text-foreground transition-base">Termini</Link>
            <Link to="/cookie" className="hover:text-foreground transition-base">Cookie</Link>
            <Link to="/contatti" className="hover:text-foreground transition-base">Contatti</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
