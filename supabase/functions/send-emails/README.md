# send-emails

Spedisce con [Resend](https://resend.com) le email in coda nella tabella `email_outbox`:
inviti, richieste degli atleti e risposte. Inoltra anche i messaggi del modulo contatti
(`contact_messages`) a `CONTACT_TO`, che se manca vale `hello@fitnessbymovera.com`.

## Attivazione

1. Applica le migrazioni fino a `20261216210000_email_notifications.sql`.
2. Su Resend verifica il dominio da cui scrivere e crea una API key con permesso di solo invio.
3. Imposta i secret, dal pannello Supabase (Edge Functions > Secrets) o da terminale:

   ```sh
   supabase secrets set RESEND_API_KEY=re_xxx EMAIL_FROM="Movera <noreply@tuodominio.it>" APP_URL=https://tuodominio.it
   ```

   `APP_URL` è l'indirizzo pubblico dell'app, usato nei link. La chiave di Resend non va
   mai nel `.env` del frontend: le variabili `VITE_*` finiscono nel browser.
4. Pubblica la funzione: `supabase functions deploy send-emails`.

## Come funziona

- I trigger del database accodano l'email insieme all'evento. L'app chiama la funzione subito dopo.
- La stessa email non riparte entro 24 ore. Ogni utente può avviare 30 inviti o richieste al giorno.
- Se l'invio fallisce per un problema temporaneo, l'email resta in coda e riparte alla prossima
  chiamata utile: fino a 5 tentativi in 23 ore. Un job ogni 10 minuti (`20261217110000`) la
  garantisce anche senza attività degli utenti: richiede `project_url` e `anon_key` nel Vault.
- Le righe vengono eliminate dopo 30 giorni.

Per vedere cosa non è partito (SQL Editor):

```sql
select created_at, kind, status, attempts, last_error from email_outbox
where status in ('pending', 'sending', 'failed') order by created_at desc;
```
