export default function Termini() {
  return (
    <article className="space-y-10">
      <header className="space-y-3">
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Termini e Condizioni
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 17 dicembre 2026</p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">1. Accettazione</h2>
        <p className="text-muted-foreground leading-relaxed">
          Utilizzando Movera accetti integralmente i presenti Termini e Condizioni. Se non accetti
          anche solo una clausola, ti preghiamo di non utilizzare il servizio.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">2. Descrizione del servizio</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera è una piattaforma SaaS per coach di ogni sport, preparatori atletici e
          nutrizionisti, che consente la gestione di atleti, schede di allenamento, piani nutrizionali,
          progressi e calendario sessioni.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">3. Account</h2>
        <p className="text-muted-foreground leading-relaxed">
          Sei responsabile della custodia delle credenziali e di tutte le attività svolte tramite
          il tuo account. Devi avere almeno 18 anni per registrarti.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">4. Abbonamenti e pagamenti</h2>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li>Per gli atleti usare Movera è gratuito. Gli abbonamenti a Movera sono per coach, preparatori e nutrizionisti che agiscono per la propria attività professionale.</li>
          <li>La prova gratuita dura 30 giorni, senza carta. Alla fine, se non scegli un piano, l'account passa in sola lettura.</li>
          <li>Gli abbonamenti sono mensili o annuali, a tua scelta: si pagano in anticipo e si rinnovano da soli per lo stesso periodo. Se ti abboni durante la prova, il primo pagamento parte alla sua fine.</li>
          <li>Puoi disdire quando vuoi dalla pagina Abbonamento: il piano resta attivo fino alla fine del periodo pagato.</li>
          <li>Se cambi piano o numero di professionisti, la differenza è calcolata sui giorni restanti. Non sono previsti altri rimborsi per periodi usati in parte.</li>
          <li>I prezzi sono IVA esclusa. I pagamenti sono gestiti da Stripe.</li>
          <li>Ti avvisiamo di un aumento di prezzo con almeno 30 giorni di anticipo.</li>
        </ul>
        <p className="text-muted-foreground leading-relaxed">
          Coach e nutrizionisti possono vendere i loro pacchetti agli atleti che seguono. In questo caso:
        </p>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li>Il contratto è tra l'atleta e il professionista, che riceve il pagamento sul proprio conto Stripe. Movera non incassa e non trattiene commissioni.</li>
          <li>Prezzo, fattura, recesso e rimborsi sono responsabilità del professionista.</li>
          <li>I pacchetti che si rinnovano si possono disdire dalla pagina Pagamenti: resta valido il periodo già pagato.</li>
          <li>Se un pagamento manca, il professionista può sospendere l'accesso alle schede e ai piani che ha scritto. I dati inseriti dall'atleta restano sempre accessibili.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">5. Uso accettabile</h2>
        <p className="text-muted-foreground leading-relaxed">
          È vietato utilizzare Movera per attività illecite, caricare contenuti che violino diritti
          di terzi, tentare di compromettere la sicurezza della piattaforma o effettuare reverse
          engineering del software.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">6. Proprietà intellettuale</h2>
        <p className="text-muted-foreground leading-relaxed">
          Tutti i diritti relativi al software, ai marchi e ai contenuti di Movera sono di proprietà
          di Movera S.r.l. I contenuti caricati dall'utente restano di sua proprietà.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">7. Limitazione di responsabilità</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera fornisce uno strumento gestionale. Ogni decisione professionale (programmazione
          allenamenti, piani alimentari, valutazioni) resta esclusiva responsabilità del coach.
          Non rispondiamo di danni indiretti derivanti dall'uso del servizio.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">8. Sospensione e recesso</h2>
        <p className="text-muted-foreground leading-relaxed">
          Possiamo sospendere o chiudere account che violino i presenti termini, con preavviso
          ragionevole salvo casi di gravi violazioni.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">9. Modifiche</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera si riserva il diritto di modificare i presenti termini. Le modifiche saranno
          comunicate via email o all'interno della piattaforma con almeno 15 giorni di preavviso.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">10. Legge applicabile</h2>
        <p className="text-muted-foreground leading-relaxed">
          I presenti termini sono regolati dalla legge italiana. Per ogni controversia è competente
          in via esclusiva il Foro di Milano.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">11. Contatti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Per qualsiasi domanda scrivi a
          <a href="mailto:legal@fitnessbymovera.com" className="text-primary hover:underline"> legal@fitnessbymovera.com</a>.
        </p>
      </section>
    </article>
  );
}
