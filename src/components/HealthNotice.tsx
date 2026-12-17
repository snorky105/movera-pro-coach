const ITEMS: [string, string][] = [
  ["Quali dati", "Peso e misure del corpo, foto dei progressi, sonno, passi, energia e indolenzimento, allenamenti, piani e diario alimentare, anamnesi, allergie e diario personale."],
  ["Perché", "Per seguire allenamento, alimentazione e progressi. Non li usiamo per pubblicità e non li vendiamo."],
  ["Chi li vede", "Tu e i professionisti che accetti, finché dura la collaborazione. Il diario personale resta solo tuo. I fornitori tecnici li conservano per nostro conto, con database in Irlanda."],
  ["Per quanto tempo", "Finché hai l'account. Puoi cancellare i singoli dati o eliminare tutto da \"Il mio account\"."],
  ["Se non acconsenti", "Puoi tenere l'account, ma non usare l'area atleta, che funziona solo con questi dati."],
  ["Se cambi idea", "Revochi il consenso quando vuoi da \"Il mio account\". Da quel momento i professionisti non vedono più i tuoi dati e non ne raccogliamo altri. Quelli già inseriti restano conservati finché non li elimini. La revoca non rende illecito ciò che è avvenuto prima."],
];

/** Informativa sui dati sanitari. Se cambia nella sostanza, aggiornare HEALTH_CONSENT_VERSION. */
export function HealthNotice() {
  return (
    <dl className="space-y-3 text-sm">
      {ITEMS.map(([title, text]) => (
        <div key={title}>
          <dt className="font-medium text-foreground">{title}</dt>
          <dd className="text-muted-foreground leading-relaxed">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
