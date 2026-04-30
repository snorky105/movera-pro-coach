import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "./components/AppLayout";
import LegalLayout from "./components/LegalLayout";
import CookieBanner from "./components/CookieBanner";
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Atleti from "./pages/Atleti";
import Schede from "./pages/Schede";
import Nutrizione from "./pages/Nutrizione";
import Progressi from "./pages/Progressi";
import Calendario from "./pages/Calendario";
import Privacy from "./pages/Privacy";
import Termini from "./pages/Termini";
import Cookie from "./pages/Cookie";
import Contatti from "./pages/Contatti";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="atleti" element={<Atleti />} />
            <Route path="schede" element={<Schede />} />
            <Route path="nutrizione" element={<Nutrizione />} />
            <Route path="progressi" element={<Progressi />} />
            <Route path="calendario" element={<Calendario />} />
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
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
