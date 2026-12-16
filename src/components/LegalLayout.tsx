import { Link, Outlet, NavLink } from "react-router-dom";
import { Wordmark } from "@/components/Wordmark";
import { Button } from "@/components/ui/button";

export default function LegalLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 bg-primary text-primary-foreground">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/"><Wordmark className="text-xl" /></Link>

          <nav className="hidden md:flex items-center gap-6 text-sm">
            <NavLink
              to="/privacy"
              className={({ isActive }) =>
                `transition-base ${isActive ? "font-semibold underline underline-offset-8 decoration-2" : "hover:underline underline-offset-8"}`
              }
            >
              Privacy
            </NavLink>
            <NavLink
              to="/termini"
              className={({ isActive }) =>
                `transition-base ${isActive ? "font-semibold underline underline-offset-8 decoration-2" : "hover:underline underline-offset-8"}`
              }
            >
              Termini
            </NavLink>
            <NavLink
              to="/cookie"
              className={({ isActive }) =>
                `transition-base ${isActive ? "font-semibold underline underline-offset-8 decoration-2" : "hover:underline underline-offset-8"}`
              }
            >
              Cookie
            </NavLink>
            <NavLink
              to="/contatti"
              className={({ isActive }) =>
                `transition-base ${isActive ? "font-semibold underline underline-offset-8 decoration-2" : "hover:underline underline-offset-8"}`
              }
            >
              Contatti
            </NavLink>
          </nav>

          <Button asChild size="sm" className="bg-lane-yellow text-foreground hover:bg-white">
            <Link to="/">
              Torna al sito
            </Link>
          </Button>
        </div>
      </header>

      <main className="container max-w-3xl py-16 md:py-24">
        <Outlet />
      </main>

      <footer className="bg-primary text-primary-foreground">
        <div className="container py-10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm">
          <span>© {new Date().getFullYear()} Movera</span>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="hover:underline underline-offset-4">Privacy</Link>
            <Link to="/termini" className="hover:underline underline-offset-4">Termini</Link>
            <Link to="/cookie" className="hover:underline underline-offset-4">Cookie</Link>
            <Link to="/contatti" className="hover:underline underline-offset-4">Contatti</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
