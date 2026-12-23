import { lazy, Suspense } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "./components/AppLayout";
import LegalLayout from "./components/LegalLayout";
import PageLoader from "./components/PageLoader";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./hooks/useAuth";
import { reportError } from "./lib/reportError";
import type { AreaRole } from "./lib/roles";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import { RoleHomeRedirect } from "./components/RoleHomeRedirect";

// Ogni area si scarica solo quando serve: la pagina iniziale resta leggera.
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Atleti = lazy(() => import("./pages/Atleti"));
const Modelli = lazy(() => import("./pages/Modelli"));
const ModelliPiano = lazy(() => import("./pages/ModelliPiano"));
const Ricette = lazy(() => import("./pages/Ricette"));
const Alimenti = lazy(() => import("./pages/Alimenti"));
const Schede = lazy(() => import("./pages/Schede"));
const Nutrizione = lazy(() => import("./pages/Nutrizione"));
const AthleteDiary = lazy(() => import("./pages/AthleteDiary"));
const AthleteNutrition = lazy(() => import("./pages/AthleteNutrition"));
const AthleteProfile = lazy(() => import("./pages/AthleteProfile"));
const AthleteProgress = lazy(() => import("./pages/AthleteProgress"));
const AthleteSport = lazy(() => import("./pages/AthleteSport"));
const AthleteTeam = lazy(() => import("./pages/AthleteTeam"));
const AthleteWorkouts = lazy(() => import("./pages/AthleteWorkouts"));
const Explore = lazy(() => import("./pages/Explore"));
const Showcase = lazy(() => import("./pages/Showcase"));
const Questionari = lazy(() => import("./pages/Questionari"));
const Pagamenti = lazy(() => import("./pages/Pagamenti"));
const AthleteQuestionnaires = lazy(() => import("./pages/AthleteQuestionnaires"));
const AthletePayments = lazy(() => import("./pages/AthletePayments"));
const Marchio = lazy(() => import("./pages/Marchio"));
const Progressi = lazy(() => import("./pages/Progressi"));
const Calendario = lazy(() => import("./pages/Calendario"));
const Account = lazy(() => import("./pages/Account"));
const Billing = lazy(() => import("./pages/Billing"));
const Activity = lazy(() => import("./pages/Activity"));
const Admin = lazy(() => import("./pages/Admin"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Termini = lazy(() => import("./pages/Termini"));
const Cookie = lazy(() => import("./pages/Cookie"));
const Contatti = lazy(() => import("./pages/Contatti"));
const NotFound = lazy(() => import("./pages/NotFound"));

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
          <Suspense fallback={<PageLoader />}>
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
              <Route path="abbonamento" element={<Billing />} />
              <Route path="coach" element={roleArea("coach")}>
                <Route index element={<Dashboard />} />
                <Route path="atleti" element={<Atleti />} />
                <Route path="atleti/:athleteId" element={<AthleteProfile />} />
                <Route path="vetrina" element={<Showcase />} />
                <Route path="marchio" element={<Marchio />} />
                <Route path="attivita" element={<Activity />} />
                <Route path="schede" element={<Schede />} />
                <Route path="modelli" element={<Modelli />} />
                <Route path="questionari" element={<Questionari />} />
                <Route path="pagamenti" element={<Pagamenti />} />
                <Route path="nutrizione" element={<Nutrizione />} />
                <Route path="progressi" element={<Progressi />} />
                <Route path="calendario" element={<Calendario />} />
              </Route>
              <Route path="nutrizione" element={roleArea("nutrizionista")}>
                <Route index element={<Dashboard />} />
                <Route path="atleti" element={<Atleti />} />
                <Route path="atleti/:athleteId" element={<AthleteProfile />} />
                <Route path="vetrina" element={<Showcase />} />
                <Route path="marchio" element={<Marchio />} />
                <Route path="attivita" element={<Activity />} />
                <Route path="piani" element={<Nutrizione />} />
                <Route path="modelli" element={<ModelliPiano />} />
                <Route path="questionari" element={<Questionari />} />
                <Route path="pagamenti" element={<Pagamenti />} />
                <Route path="ricette" element={<Ricette />} />
                <Route path="alimenti" element={<Alimenti />} />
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
                <Route path="sport" element={<AthleteSport />} />
                <Route path="questionari" element={<AthleteQuestionnaires />} />
                <Route path="pagamenti" element={<AthletePayments />} />
                <Route path="questionari/:id" element={<AthleteQuestionnaires />} />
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
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
