import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cookie, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

const STORAGE_KEY = "movera_cookie_consent_v1";

type Consent = {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
};

function loadConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Consent;
  } catch {
    return null;
  }
}

function saveConsent(consent: Consent) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
  window.dispatchEvent(new CustomEvent("cookie-consent-change", { detail: consent }));
}

export default function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const existing = loadConsent();
    if (!existing) {
      // Show after a short delay to avoid layout flash
      const t = setTimeout(() => setVisible(true), 400);
      return () => clearTimeout(t);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }
  }, []);

  const acceptAll = () => {
    saveConsent({
      necessary: true,
      analytics: true,
      marketing: true,
      timestamp: new Date().toISOString(),
    });
    setVisible(false);
    setSettingsOpen(false);
  };

  const rejectAll = () => {
    saveConsent({
      necessary: true,
      analytics: false,
      marketing: false,
      timestamp: new Date().toISOString(),
    });
    setVisible(false);
    setSettingsOpen(false);
  };

  const savePreferences = () => {
    saveConsent({
      necessary: true,
      analytics,
      marketing,
      timestamp: new Date().toISOString(),
    });
    setVisible(false);
    setSettingsOpen(false);
  };

  if (!visible) return null;

  return (
    <>
      <div
        role="dialog"
        aria-label="Consenso cookie"
        aria-live="polite"
        className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-5 animate-fade-in-up"
      >
        <Card className="mx-auto max-w-4xl border-border/60 bg-card/95 backdrop-blur-xl shadow-elevated p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-start gap-5">
            <div className="flex items-start gap-4 flex-1 min-w-0">
              <div className="hidden sm:flex h-11 w-11 shrink-0 rounded-xl bg-primary-soft text-primary items-center justify-center">
                <Cookie className="h-5 w-5" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <h2 className="font-display text-lg font-semibold leading-tight">
                  Rispettiamo la tua privacy
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Usiamo cookie tecnici necessari al funzionamento del sito e, previo tuo consenso,
                  cookie analitici e di marketing per migliorare l'esperienza. Maggiori dettagli
                  nella{" "}
                  <Link to="/cookie" className="text-primary underline-offset-4 hover:underline">
                    Cookie Policy
                  </Link>
                  .
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row gap-2 md:shrink-0">
              <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
                Personalizza
              </Button>
              <Button variant="outline" size="sm" onClick={rejectAll}>
                Rifiuta
              </Button>
              <Button
                size="sm"
                onClick={acceptAll}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Accetta tutti
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Preferenze cookie</DialogTitle>
            <DialogDescription>
              Scegli quali categorie di cookie autorizzare. Puoi modificare la tua scelta in
              qualsiasi momento dalla Cookie Policy.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 p-4">
              <div className="space-y-1">
                <Label className="text-sm font-medium">Necessari</Label>
                <p className="text-xs text-muted-foreground">
                  Indispensabili al funzionamento del sito (sessione, sicurezza, preferenze).
                </p>
              </div>
              <Switch checked disabled aria-label="Cookie necessari (sempre attivi)" />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 p-4">
              <div className="space-y-1">
                <Label htmlFor="analytics-switch" className="text-sm font-medium">
                  Analitici
                </Label>
                <p className="text-xs text-muted-foreground">
                  Statistiche aggregate e anonime per migliorare il prodotto.
                </p>
              </div>
              <Switch
                id="analytics-switch"
                checked={analytics}
                onCheckedChange={setAnalytics}
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 p-4">
              <div className="space-y-1">
                <Label htmlFor="marketing-switch" className="text-sm font-medium">
                  Marketing
                </Label>
                <p className="text-xs text-muted-foreground">
                  Annunci personalizzati e misurazione delle campagne.
                </p>
              </div>
              <Switch
                id="marketing-switch"
                checked={marketing}
                onCheckedChange={setMarketing}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={rejectAll}>
              Rifiuta tutti
            </Button>
            <Button
              onClick={savePreferences}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Salva preferenze
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
