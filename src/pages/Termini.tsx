export default function Termini() {
  return (
    <article className="space-y-10 animate-fade-in-up">
      <header className="space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-accent font-medium">Legale</p>
        <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight">
          Termini e Condizioni
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 29 aprile 2026</p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">1. Accettazione</h2>
        <p className="text-muted-foreground leading-relaxed">
          Utilizzando Movera accetti integralmente i presenti Termini e Condizioni. Se non accetti
          anche solo una clausola, ti preghiamo di non utilizzare il servizio.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">2. Descrizione del servizio</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera è una piattaforma SaaS per coach di bodybuilding, preparatori atletici e
          nutrizionisti, che consente la gestione di atleti, schede di allenamento, piani nutrizionali,
          progressi e calendario sessioni.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">3. Account</h2>
        <p className="text-muted-foreground leading-relaxed">
          Sei responsabile della custodia delle credenziali e di tutte le attività svolte tramite
          il tuo account. Devi avere almeno 18 anni per registrarti.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">4. Abbonamenti e pagamenti</h2>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li>Gli abbonamenti sono mensili o annuali, con rinnovo automatico.</li>
          <li>Puoi cancellare in qualsiasi momento dal tuo pannello.</li>
          <li>I prezzi indicati sono IVA esclusa, salvo diversamente specificato.</li>
          <li>Non sono previsti rimborsi per periodi parzialmente fruiti.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">5. Uso accettabile</h2>
        <p className="text-muted-foreground leading-relaxed">
          È vietato utilizzare Movera per attività illecite, caricare contenuti che violino diritti
          di terzi, tentare di compromettere la sicurezza della piattaforma o effettuare reverse
          engineering del software.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">6. Proprietà intellettuale</h2>
        <p className="text-muted-foreground leading-relaxed">
          Tutti i diritti relativi al software, ai marchi e ai contenuti di Movera sono di proprietà
          di Movera S.r.l. I contenuti caricati dall'utente restano di sua proprietà.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">7. Limitazione di responsabilità</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera fornisce uno strumento gestionale. Ogni decisione professionale (programmazione
          allenamenti, piani alimentari, valutazioni) resta esclusiva responsabilità del coach.
          Non rispondiamo di danni indiretti derivanti dall'uso del servizio.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">8. Sospensione e recesso</h2>
        <p className="text-muted-foreground leading-relaxed">
          Possiamo sospendere o chiudere account che violino i presenti termini, con preavviso
          ragionevole salvo casi di gravi violazioni.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">9. Modifiche</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera si riserva il diritto di modificare i presenti termini. Le modifiche saranno
          comunicate via email o all'interno della piattaforma con almeno 15 giorni di preavviso.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">10. Legge applicabile</h2>
        <p className="text-muted-foreground leading-relaxed">
          I presenti termini sono regolati dalla legge italiana. Per ogni controversia è competente
          in via esclusiva il Foro di Milano.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold">11. Contatti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Per qualsiasi domanda scrivi a
          <a href="mailto:legal@movera.app" className="text-primary hover:underline"> legal@movera.app</a>.
        </p>
      </section>
    </article>
  );
}
