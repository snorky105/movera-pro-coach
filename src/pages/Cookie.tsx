export default function Cookie() {
  return (
    <article className="space-y-10 animate-fade-in-up">
      <header className="space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">Legale</p>
        <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight">
          Cookie Policy
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 29 aprile 2026</p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">1. Cosa sono i cookie</h2>
        <p className="text-muted-foreground leading-relaxed">
          I cookie sono piccoli file di testo che i siti web salvano sul tuo dispositivo durante la
          navigazione, per memorizzare informazioni utili al funzionamento o all'analisi del servizio.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">2. Tipologie di cookie utilizzati</h2>

        <div className="space-y-4">
          <div className="rounded-xl border border-border/60 bg-card/60 p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-lg font-semibold">Cookie tecnici</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary-soft text-primary font-medium">
                Sempre attivi
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Indispensabili per il funzionamento della piattaforma: autenticazione, sessione utente,
              preferenze di interfaccia. Non richiedono consenso.
            </p>
          </div>

          <div className="rounded-xl border border-border/60 bg-card/60 p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-lg font-semibold">Cookie analitici</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-accent-soft text-accent font-medium">
                Opzionali
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Raccolgono dati aggregati e anonimi sull'utilizzo della piattaforma per migliorarne
              le performance. Utilizziamo strumenti che rispettano l'anonimato dell'utente.
            </p>
          </div>

          <div className="rounded-xl border border-border/60 bg-card/60 p-5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-lg font-semibold">Cookie di terze parti</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-accent-soft text-accent font-medium">
                Opzionali
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Utilizzati da provider esterni come Stripe (per i pagamenti) e provider video per
              le sessioni online. Soggetti alle policy dei rispettivi fornitori.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">3. Tabella cookie</h2>
        <div className="overflow-x-auto rounded-xl border border-border/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="text-left">
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Durata</th>
                <th className="px-4 py-3 font-medium">Finalità</th>
              </tr>
            </thead>
            <tbody className="text-muted-foreground">
              {[
                ["movera_session", "Tecnico", "Sessione", "Mantiene l'utente loggato"],
                ["movera_prefs", "Tecnico", "1 anno", "Salva tema e lingua"],
                ["_analytics_id", "Analitico", "13 mesi", "Statistiche anonime di utilizzo"],
                ["stripe_*", "Terze parti", "Variabile", "Gestione pagamenti sicuri"],
              ].map((row) => (
                <tr key={row[0]} className="border-t border-border/60">
                  {row.map((cell, i) => (
                    <td key={i} className="px-4 py-3">
                      {i === 0 ? <code className="text-foreground">{cell}</code> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">4. Gestione del consenso</h2>
        <p className="text-muted-foreground leading-relaxed">
          Al primo accesso ti viene mostrato un banner che permette di accettare o rifiutare i
          cookie non essenziali. Puoi modificare le tue preferenze in qualsiasi momento dalle
          impostazioni del tuo account o eliminando i cookie dal browser.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">5. Disabilitazione dei cookie</h2>
        <p className="text-muted-foreground leading-relaxed">
          Puoi disabilitare i cookie tramite le impostazioni del tuo browser. Tieni presente che
          la disabilitazione dei cookie tecnici potrebbe compromettere il corretto funzionamento
          della piattaforma.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">6. Contatti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Per qualsiasi domanda relativa ai cookie scrivi a
          <a href="mailto:privacy@movera.app" className="text-primary hover:underline"> privacy@movera.app</a>.
        </p>
      </section>
    </article>
  );
}
