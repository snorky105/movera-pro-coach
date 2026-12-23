/** Dati non arrivati: sempre lo stesso testo, annunciato anche a chi usa un lettore di schermo. */
export function LoadError({ error }: { error: Error }) {
  return <p role="alert" className="text-sm text-destructive">Errore caricamento: {error.message}</p>;
}
