import { Link } from "react-router-dom";
import { HealthNotice } from "@/components/HealthNotice";

export default function Privacy() {
  return (
    <article className="space-y-10">
      <header className="space-y-3">
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Informativa sulla Privacy
        </h1>
        <p className="text-sm text-muted-foreground">Ultimo aggiornamento: 17 dicembre 2026</p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">1. Titolare del trattamento</h2>
        <p className="text-muted-foreground leading-relaxed">
          Il titolare del trattamento dei dati è <strong className="text-foreground">Movera S.r.l.</strong>, con sede
          legale in Italia. Per qualsiasi richiesta scrivi a{" "}
          <a href="mailto:privacy@fitnessbymovera.com" className="text-primary hover:underline">privacy@fitnessbymovera.com</a>.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">2. Dati raccolti</h2>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li><strong className="text-foreground">Dati dell'account</strong>: nome, email, foto profilo se la carichi, ruolo e password (conservata solo in forma cifrata). Se accedi con Google riceviamo da Google nome, email e immagine del profilo.</li>
          <li><strong className="text-foreground">Dati relativi alla salute</strong>: peso e misure corporee, foto dei progressi, sonno, passi e check-in, allenamenti, piani alimentari, diario alimentare, anamnesi e allergie. Li inserisci tu o il professionista che hai accettato.</li>
          <li><strong className="text-foreground">Dati professionali</strong>: per coach e nutrizionisti, il profilo mostrato nella vetrina e i dati degli atleti seguiti.</li>
          <li><strong className="text-foreground">Dati di pagamento</strong>: per chi si abbona, piano, stato dei pagamenti e dati di fatturazione. Per gli atleti che comprano un pacchetto, che cosa hanno comprato, quanto costa e fino a quando vale: lo vede anche il professionista che lo vende. I dati della carta li tratta solo Stripe.</li>
          <li><strong className="text-foreground">Dati tecnici</strong>: registro degli accessi e delle attività, errori dell'app e tipo di browser. I fornitori dell'infrastruttura trattano anche l'indirizzo IP per far funzionare e proteggere il servizio.</li>
          <li><strong className="text-foreground">Messaggi</strong>: quello che ci scrivi dal modulo contatti, con nome ed email.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">3. Perché li usiamo e su quale base</h2>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li><strong className="text-foreground">Fornire il servizio</strong>: gestire account, schede, piani, agenda ed email di servizio, per eseguire il contratto (art. 6.1.b GDPR).</li>
          <li><strong className="text-foreground">Dati relativi alla salute</strong>: li trattiamo solo con il tuo consenso esplicito (art. 9.2.a GDPR), chiesto prima di aprire l'area atleta.</li>
          <li><strong className="text-foreground">Sicurezza e assistenza</strong>: prevenire abusi, correggere errori e rispondere ai messaggi, per legittimo interesse (art. 6.1.f GDPR).</li>
        </ul>
        <p className="text-muted-foreground leading-relaxed">
          Non vendiamo i tuoi dati, non li usiamo per pubblicità e non prendiamo decisioni automatizzate su di te.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">4. Informativa sui dati relativi alla salute</h2>
        <HealthNotice />
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">5. Chi può vedere i dati</h2>
        <p className="text-muted-foreground leading-relaxed">
          Un professionista vede i dati di un atleta solo dopo che l'atleta ha accettato il collegamento, e smette di vederli
          quando la collaborazione finisce. Il diario personale resta visibile solo all'atleta. Il professionista è a sua volta
          responsabile di come usa i dati dei propri atleti.
        </p>
        <p className="text-muted-foreground leading-relaxed">
          Ci appoggiamo a questi fornitori, che trattano i dati per nostro conto:
        </p>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li><strong className="text-foreground">Supabase</strong>: database, accessi e file, con server in Irlanda.</li>
          <li><strong className="text-foreground">Cloudflare</strong>: distribuzione del sito e inoltro della posta.</li>
          <li><strong className="text-foreground">Resend</strong>: invio delle email di servizio.</li>
          <li><strong className="text-foreground">Stripe</strong>: pagamenti e fatturazione degli abbonamenti, e pagamenti degli atleti sul conto del professionista.</li>
          <li><strong className="text-foreground">Google</strong>: solo se scegli di accedere con Google.</li>
        </ul>
        <p className="text-muted-foreground leading-relaxed">
          Alcuni di questi fornitori hanno sede negli Stati Uniti: eventuali trasferimenti fuori dall'Unione Europea avvengono con le garanzie previste dal GDPR.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">6. Per quanto tempo</h2>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground marker:text-primary">
          <li><strong className="text-foreground">Account e dati inseriti</strong>: finché l'account è attivo. Se lo elimini vengono cancellati; possono restare per pochi giorni nelle copie di sicurezza.</li>
          <li><strong className="text-foreground">Consensi</strong>: data e versione di quelli dati e revocati, finché esiste l'account.</li>
          <li><strong className="text-foreground">Documenti fiscali</strong>: 10 anni, come richiede la legge.</li>
          <li><strong className="text-foreground">Registro di accessi e attività</strong>: 12 mesi.</li>
          <li><strong className="text-foreground">Email di servizio inviate</strong>: 30 giorni.</li>
          <li><strong className="text-foreground">Messaggi del modulo contatti</strong>: 12 mesi.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">7. I tuoi diritti</h2>
        <p className="text-muted-foreground leading-relaxed">
          Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opposizione (artt. 15-22 GDPR). Dalla
          pagina "Il mio account" puoi correggere i tuoi dati, scaricarne una copia ed eliminare l'account. Per il resto scrivi
          a{" "}
          <a href="mailto:privacy@fitnessbymovera.com" className="text-primary hover:underline">privacy@fitnessbymovera.com</a>. Puoi anche presentare reclamo al Garante per la protezione dei dati personali.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold">8. Cookie</h2>
        <p className="text-muted-foreground leading-relaxed">
          Movera non usa cookie pubblicitari né di analisi. Salva sul tuo dispositivo solo i dati tecnici descritti nella{" "}
          <Link to="/cookie" className="text-primary hover:underline">Cookie Policy</Link>.
        </p>
      </section>
    </article>
  );
}
