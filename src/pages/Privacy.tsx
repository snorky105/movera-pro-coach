export default function Privacy() {
  return (
    <article className="space-y-10">
      <header className="space-y-3">
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Informativa sulla Privacy
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 29 aprile 2026</p>
      </header>

      <section className="prose-section space-y-4">
        <h2 className="font-display text-2xl font-bold">1. Titolare del trattamento</h2>
        <p className="text-muted-foreground leading-relaxed">
          Il titolare del trattamento dei dati è <strong className="text-foreground">Movera S.r.l.</strong>,
          con sede legale in Italia. Per qualsiasi richiesta puoi contattarci all'indirizzo
          <a href="mailto:privacy@fitnessbymovera.com" className="text-primary hover:underline"> privacy@fitnessbymovera.com</a>.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">2. Dati raccolti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Raccogliamo le seguenti categorie di dati:
        </p>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li><strong className="text-foreground">Dati account</strong>: nome, email, password (cifrata).</li>
          <li><strong className="text-foreground">Dati professionali</strong>: dati dei tuoi atleti che inserisci nella piattaforma.</li>
          <li><strong className="text-foreground">Dati tecnici</strong>: indirizzo IP, browser, log di accesso.</li>
          <li><strong className="text-foreground">Dati di pagamento</strong>: gestiti da provider terzi (es. Stripe).</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">3. Finalità del trattamento</h2>
        <p className="text-muted-foreground leading-relaxed">
          I dati vengono trattati per fornire il servizio Movera, gestire l'account, elaborare pagamenti,
          inviare comunicazioni di servizio e migliorare la piattaforma.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">4. Base giuridica</h2>
        <p className="text-muted-foreground leading-relaxed">
          Il trattamento si basa sull'esecuzione del contratto (art. 6.1.b GDPR), su obblighi legali
          (art. 6.1.c) e sul legittimo interesse del titolare (art. 6.1.f).
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">5. Conservazione</h2>
        <p className="text-muted-foreground leading-relaxed">
          I dati sono conservati per la durata del contratto e per il tempo necessario ad adempiere
          obblighi fiscali e legali (massimo 10 anni).
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">6. Diritti dell'interessato</h2>
        <p className="text-muted-foreground leading-relaxed">
          In qualsiasi momento puoi esercitare i diritti previsti dagli artt. 15-22 GDPR:
          accesso, rettifica, cancellazione, limitazione, portabilità e opposizione. Dalla pagina "Il mio account" puoi correggere i tuoi dati,
          scaricarne una copia ed eliminare l'account.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">7. Cookie</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera utilizza cookie tecnici essenziali al funzionamento e cookie analitici aggregati.
          Puoi gestire le preferenze dal banner cookie.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">8. Contatti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Per qualsiasi domanda relativa alla privacy, scrivi a
          <a href="mailto:privacy@fitnessbymovera.com" className="text-primary hover:underline"> privacy@fitnessbymovera.com</a>.
        </p>
      </section>
    </article>
  );
}
