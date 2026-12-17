import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { watchGlobalErrors } from "./lib/reportError";
import "@fontsource-variable/archivo/wdth.css";
import "./index.css";

watchGlobalErrors();

// Dopo un rilascio una scheda aperta può cercare file che non esistono più: si ricarica, al massimo una volta al minuto.
window.addEventListener("vite:preloadError", (e) => {
  const last = Number(sessionStorage.getItem("movera:reload") ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem("movera:reload", String(Date.now()));
  e.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
