import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="text-center">
        <h1 className="mb-3 text-4xl font-bold">Pagina non trovata</h1>
        <p className="mb-6 text-muted-foreground">L'indirizzo è sbagliato o la pagina non esiste più.</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Torna alla pagina iniziale
        </a>
      </div>
    </div>
  );
};

export default NotFound;
