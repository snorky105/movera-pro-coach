import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "./components/AppLayout";
import LegalLayout from "./components/LegalLayout";
import CookieBanner from "./components/CookieBanner";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./hooks/useAuth";
import { reportError } from "./lib/reportError";
import type { AreaRole } from "./lib/roles";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Dashboard, { RoleHomeRedirect } from "./pages/Dashboard";
import Atleti from "./pages/Atleti";
import Modelli from "./pages/Modelli";
import Schede from "./pages/Schede";
import Nutrizione from "./pages/Nutrizione";
import AthleteDiary from "./pages/AthleteDiary";
import AthleteNutrition from "./pages/AthleteNutrition";
import AthleteProfile from "./pages/AthleteProfile";
import AthleteProgress from "./pages/AthleteProgress";
import AthleteTeam from "./pages/AthleteTeam";
import AthleteWorkouts from "./pages/AthleteWorkouts";
import Explore from "./pages/Explore";
import Showcase from "./pages/Showcase";
import Progressi from "./pages/Progressi";
import Calendario from "./pages/Calendario";
import Account from "./pages/Account";
import Activity from "./pages/Activity";
import Admin from "./pages/Admin";
import Privacy from "./pages/Privacy";
import Termini from "./pages/Termini";
import Cookie from "./pages/Cookie";
import Contatti from "./pages/Contatti";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (e) => reportError("query", e) }),
  mutationCache: new MutationCache({ onError: (e) => reportError("mutation", e) }),
});

const roleArea = (role: AreaRole) => (
  <ProtectedRoute role={role}>
    <Outlet />
  </ProtectedRoute>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<RoleHomeRedirect />} />
              <Route path="account" element={<Account />} />
              <Route path="coach" element={roleArea("coach")}>
                <Route index element={<Dashboard />} />
                <Route path="atleti" element={<Atleti />} />
                <Route path="atleti/:athleteId" element={<AthleteProfile />} />
                <Route path="vetrina" element={<Showcase />} />
                <Route path="attivita" element={<Activity />} />
                <Route path="schede" element={<Schede />} />
                <Route path="modelli" element={<Modelli />} />
                <Route path="nutrizione" element={<Nutrizione />} />
                <Route path="progressi" element={<Progressi />} />
                <Route path="calendario" element={<Calendario />} />
              </Route>
              <Route path="nutrizione" element={roleArea("nutrizionista")}>
                <Route index element={<Dashboard />} />
                <Route path="atleti" element={<Atleti />} />
                <Route path="atleti/:athleteId" element={<AthleteProfile />} />
                <Route path="vetrina" element={<Showcase />} />
                <Route path="attivita" element={<Activity />} />
                <Route path="piani" element={<Nutrizione />} />
                <Route path="progressi" element={<Progressi />} />
                <Route path="calendario" element={<Calendario />} />
              </Route>
              <Route path="atleta" element={roleArea("atleta")}>
                <Route index element={<Dashboard />} />
                <Route path="esplora" element={<Explore />} />
                <Route path="attivita" element={<Activity />} />
                <Route path="team" element={<AthleteTeam />} />
                <Route path="schede" element={<AthleteWorkouts />} />
                <Route path="nutrizione" element={<AthleteNutrition />} />
                <Route path="diario" element={<AthleteDiary />} />
                <Route path="progressi" element={<AthleteProgress />} />
                <Route path="calendario" element={<Calendario />} />
              </Route>
              <Route path="admin" element={roleArea("admin")}>
                <Route index element={<Admin />} />
              </Route>
              {/* Vecchi URL senza ruolo */}
              <Route path="atleti" element={<RoleHomeRedirect page="atleti" />} />
              <Route path="schede" element={<RoleHomeRedirect page="schede" />} />
              <Route path="progressi" element={<RoleHomeRedirect page="progressi" />} />
              <Route path="calendario" element={<RoleHomeRedirect page="calendario" />} />
            </Route>
            <Route element={<LegalLayout />}>
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/termini" element={<Termini />} />
              <Route path="/cookie" element={<Cookie />} />
              <Route path="/contatti" element={<Contatti />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
          <CookieBanner />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
