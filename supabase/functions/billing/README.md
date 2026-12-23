# Abbonamenti (Stripe)

- `billing`: chiamata dall'app per pagare, cambiare piano, aprire la pagina di gestione o chiudere l'abbonamento.
- `stripe-webhook`: riceve gli avvisi di Stripe, rilegge l'abbonamento e aggiorna `billing_accounts`.
- Piani e limiti stanno in `billing_plans`. I prezzi, l'IVA 22% e la pagina di gestione vengono creati in Stripe da soli alla prima richiesta.

Il prezzo annuale è dieci volte quello mensile (`YEAR_MONTHS` in `_shared/stripe.ts`, uguale in `src/lib/billing.ts`).

Se cambia un importo: nuova migrazione su `billing_plans` e `PLANS`/`STUDIO` in `src/lib/billing.ts`. Chi è già abbonato resta al prezzo vecchio.

## Configurazione, per ogni ambiente

1. Stripe > Sviluppatori > Chiavi API: copiare la chiave segreta (`sk_test_...` sullo staging, obbligatoria).
2. Stripe > Sviluppatori > Webhook > Aggiungi endpoint:
   - URL `https://<PROJECT_REF>.supabase.co/functions/v1/stripe-webhook`
   - eventi `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
   - copiare il segreto di firma (`whsec_...`).
3. Supabase > Edge Functions > Secrets: `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` (`APP_URL` c'è già).

In modalità test la carta `4242 4242 4242 4242`, con una data futura e un CVC qualsiasi, paga sempre.

## Limiti noti

- Stripe emette una ricevuta, non la fattura elettronica: per lo SDI serve un servizio esterno. Il codice destinatario o la PEC vengono raccolti al pagamento.
- L'IVA è sempre 22%: la vendita a clienti esteri va verificata con il commercialista.
