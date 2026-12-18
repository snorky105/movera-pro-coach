# Movera

Gestionale per coach, preparatori atletici e nutrizionisti, con un'area dedicata agli atleti: schede di
allenamento, piani nutrizionali, progressi, agenda e vetrina dei professionisti.

## Com'è fatto

| Parte | Tecnologia |
|---|---|
| Sito | React 18, TypeScript, Vite, Tailwind, shadcn/ui (SPA) |
| Backend | Supabase: Postgres con RLS, Auth, Storage, Edge Function (`send-emails`, `billing`, `stripe-webhook`, `calendar-feed`) |
| Email | Resend ([dettagli](supabase/functions/send-emails/README.md)) |
| Hosting | Cloudflare Workers, file statici |
| Rilasci | GitHub Actions |

Le regole di accesso ai dati stanno nel database (`supabase/migrations`), non nel sito.

## Sviluppo

Serve Node 24 (`.nvmrc`).

```bash
npm ci
cp .env.example .env   # inserire URL e chiave pubblica del progetto di staging
npm run dev
```

Prima di una pull request: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
I test delle regole del database (`supabase/tests/rls_permissions.sql`) girano nei controlli di GitHub.
**Non vanno mai eseguiti in produzione.**

## Rilasci

- **Staging** (https://staging.fitnessbymovera.com): ogni modifica su `main` viene pubblicata se i controlli passano.
- **Produzione** (https://fitnessbymovera.com): Actions > "Rilascio in produzione" > Run workflow, da `main`.
  Accetta solo un commit già pubblicato su staging.

Ordine: database, funzione, sito. Le migrazioni devono quindi funzionare anche con il sito già online: prima si
aggiunge, si rimuove in un rilascio successivo. Una migrazione già applicata non si modifica: se ne crea una nuova.

Per tornare indietro si annulla la modifica con una pull request di revert. Il database si corregge con una nuova migrazione.

## Preparare la produzione

1. Supabase: nuovo progetto in Irlanda (eu-west-1), con backup. I backup del database non comprendono i file di Storage.
2. GitHub > Settings > Environments > `production`:
   - Required reviewers, e solo il branch `main`;
   - secret `SUPABASE_ACCESS_TOKEN`, `CLOUDFLARE_API_TOKEN`;
   - variabili `PROJECT_REF`, `SITE_URL` (`https://fitnessbymovera.com`), `SUPABASE_PUBLISHABLE_KEY`.
3. Supabase Auth: Site URL e redirect, provider Google, SMTP di Resend.
4. Supabase Edge Functions: secret `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`.
5. Supabase Vault: `project_url` e `anon_key`, usati dalla coda delle email.
