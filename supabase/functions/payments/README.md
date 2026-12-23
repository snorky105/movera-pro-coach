# Pagamenti dell'atleta al professionista (Stripe Connect)

L'atleta paga sul conto Stripe del suo coach o nutrizionista. Movera non trattiene commissioni e i soldi non passano dal suo conto: i costi di Stripe li paga il professionista, che emette anche la fattura.

- `payments`: collega il conto, apre il pagamento, disdice un rinnovo, apre la pagina per cambiare carta.
- `payments-webhook`: riceve gli avvisi dai conti collegati e rilegge l'acquisto da Stripe.

## Configurazione, per ogni ambiente

1. Stripe > Connect: attivarlo (sullo staging in modalità di prova). Il profilo della piattaforma va completato prima di usarlo dal vivo.
2. Stripe > Sviluppatori > Webhook > Aggiungi endpoint, **diverso** da quello degli abbonamenti:
   - ascolta gli eventi degli **account connessi**
   - URL `https://<PROJECT_REF>.supabase.co/functions/v1/payments-webhook`
   - eventi `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `account.updated`, `account.application.deauthorized`
3. Supabase > Edge Functions > Secrets: `STRIPE_CONNECT_WEBHOOK_SECRET` con il segreto di questo endpoint (`STRIPE_SECRET_KEY` e `APP_URL` ci sono già).

## Scelte

- Un pacchetto che si rinnova e un collegamento chiuso non possono convivere: lo impedisce il database.
- Il rimborso si fa dal pannello Stripe del professionista. Quello totale di un pacchetto pagato una volta chiude la copertura; quello di un rinnovo no.
