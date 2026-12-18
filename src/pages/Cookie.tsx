export default function Cookie() {
  return (
    <article className="space-y-10">
      <header className="space-y-3">
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Cookie Policy
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 18 dicembre 2026</p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">1. In breve</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera non usa cookie pubblicitari, di profilazione o di analisi. Per funzionare salva alcune informazioni tecniche nella
          memoria del tuo browser. Sono indispensabili al servizio che chiedi, quindi non richiedono consenso e non trovi un banner.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">2. Cosa viene salvato</h2>
        <div className="overflow-x-auto rounded-xl border border-border/60">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="text-left">
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">Durata</th>
                <th className="px-4 py-3 font-medium">A cosa serve</th>
              </tr>
            </thead>
            <tbody className="text-muted-foreground">
              {[
                ["sb-…-auth-token", "Fino all'uscita dall'account", "Mantiene l'accesso"],
                ["movera.activeRole.…", "Finché non lo cancelli", "Ricorda l'area aperta se hai più ruoli"],
                ["movera:bozza:…", "30 giorni, o fino al salvataggio o all'uscita dall'account", "Conserva la scheda che stai scrivendo, se chiudi prima di salvarla"],
                ["movera:inizio:…", "Finché non lo cancelli", "Ricorda che hai nascosto i primi passi"],
                ["movera:reload", "Fino alla chiusura della scheda", "Evita ricariche ripetute dopo un aggiornamento"],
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
        <h2 className="font-display text-2xl font-bold">3. Servizi esterni</h2>
        <p className="text-muted-foreground leading-relaxed">
          Se scegli "Continua con Google" passi dal sito di Google, che può usare i propri cookie secondo le sue regole.
          Lo stesso vale per Stripe quando paghi o gestisci l'abbonamento.
          Se apri un video di YouTube da una scheda, Google riceve il tuo indirizzo IP e può salvare dati nel browser; prima del clic non viene contattato.
          Cloudflare, che distribuisce il sito, può usare cookie tecnici di sicurezza.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">4. Come cancellarli</h2>
        <p className="text-muted-foreground leading-relaxed">
          Esci dall'account, oppure elimina i dati del sito dalle impostazioni del browser: dovrai accedere di nuovo.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">5. Contatti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Per domande scrivi a{" "}
          <a href="mailto:privacy@fitnessbymovera.com" className="text-primary hover:underline">privacy@fitnessbymovera.com</a>.
        </p>
      </section>
    </article>
  );
}
