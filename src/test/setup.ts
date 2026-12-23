import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Le pagine si caricano a richiesta: la prima apertura può superare il secondo predefinito.
configure({ asyncUtilTimeout: 5000 });

// jsdom non sa scorrere: basta che la chiamata non dia errore.
if (typeof window !== "undefined") window.scrollTo = () => {};

// I test con "@vitest-environment node" non hanno window.
if (typeof window !== "undefined") Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
