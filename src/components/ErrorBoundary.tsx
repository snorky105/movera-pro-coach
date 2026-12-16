import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/reportError";

/** Al posto di una pagina bianca mostra un messaggio, e segnala l'errore. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError("render", error, info.componentStack ?? "");
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-display text-2xl font-semibold">Qualcosa è andato storto</h1>
        <p className="text-sm text-muted-foreground max-w-md">
          Abbiamo registrato l'errore. I dati già salvati sono al sicuro: ricarica la pagina per continuare.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.reload()}>Ricarica la pagina</Button>
          <Button variant="outline" onClick={() => window.location.assign("/")}>Torna all'inizio</Button>
        </div>
      </div>
    );
  }
}
