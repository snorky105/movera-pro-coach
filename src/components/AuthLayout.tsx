import { Link } from "react-router-dom";
import { FloorLines } from "@/components/landing/FloorLines";
import { Wordmark } from "@/components/Wordmark";

/**
 * Accesso e recupero password: il modulo accanto a un pavimento da palestra, dove le
 * linee di più sport si sovrappongono in colori diversi come nei palazzetti.
 */
export function AuthLayout({ title, description, back, children }: {
  title: string;
  description: string;
  back: { to: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      <div className="relative overflow-hidden bg-primary text-primary-foreground px-5 py-5 lg:p-12">
        <Link to="/" className="relative z-10 inline-block"><Wordmark className="text-xl lg:text-2xl" /></Link>
        <div className="sport-floor" aria-hidden>
          <FloorLines sport="football" />
          <FloorLines sport="tennis" />
          <FloorLines sport="bodybuilding" />
        </div>
      </div>
      <main className="px-5 py-10 lg:p-12 flex lg:items-center justify-center">
        <div className="w-full max-w-md">
          <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 mb-7 text-muted-foreground">{description}</p>
          {children}
          <p className="mt-8 text-sm">
            <Link to={back.to} className="text-primary font-medium underline underline-offset-4">{back.label}</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
