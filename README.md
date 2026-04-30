![Status](https://img.shields.io/badge/status-active-success)
![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind-4-38B2AC?logo=tailwind-css&logoColor=white)

Applicazione gestionale dedicata a **palestre, personal trainer e centri fitness**: gestione clienti, abbonamenti, schede di allenamento, prenotazioni corsi e pagamenti, tutto in un'unica piattaforma moderna e responsive.

---

## 📑 Indice

- [Caratteristiche](#-caratteristiche)
- [Screenshot](#-screenshot)
- [Stack Tecnologico](#-stack-tecnologico)
- [Installazione](#-installazione)
- [Utilizzo](#-utilizzo)
- [Struttura del Progetto](#-struttura-del-progetto)
- [Deploy](#-deploy)
- [Roadmap](#-roadmap)
- [Contribuire](#-contribuire)
- [Licenza](#-licenza)

---

## ✨ Caratteristiche

- 👥 **Gestione Clienti** — Anagrafica completa, schede personali, storico attività
- 💳 **Abbonamenti** — Creazione, rinnovo, scadenze e notifiche automatiche
- 📅 **Prenotazioni Corsi** — Calendario corsi, iscrizioni, gestione capienza sale
- 🏋️ **Schede di Allenamento** — Creazione e assegnazione schede personalizzate
- 👨‍🏫 **Gestione Trainer** — Profili istruttori, disponibilità, agenda lezioni
- 💰 **Pagamenti & Fatturazione** — Tracciamento incassi, ricevute e report
- 📊 **Dashboard Analitica** — KPI, grafici presenze, fatturato e statistiche
- 🔔 **Notifiche** — Promemoria scadenze abbonamento e prenotazioni
- 📱 **Responsive Design** — Ottimizzato per desktop, tablet e mobile

---

## 📸 Screenshot

> Aggiungi qui gli screenshot della tua applicazione

```
docs/
├── screenshot-dashboard.png
├── screenshot-clienti.png
└── screenshot-corsi.png
```

---

## 🛠 Stack Tecnologico

| Categoria | Tecnologia |
|-----------|------------|
| **Framework** | TanStack Start (React 19 + SSR) |
| **Linguaggio** | TypeScript |
| **Build Tool** | Vite 7 |
| **Styling** | Tailwind CSS 4 |
| **UI Components** | shadcn/ui + Radix UI |
| **Routing** | TanStack Router (file-based) |
| **Backend** | Lovable Cloud (PostgreSQL + Auth + Storage) |
| **Deploy** | Cloudflare Workers (Edge) |

---

## 🚀 Installazione

### Prerequisiti

- [Node.js](https://nodejs.org/) ≥ 20
- [Bun](https://bun.sh/) (consigliato) oppure npm/pnpm

### Setup

```bash
# 1. Clona il repository
git clone https://github.com/tuo-username/gestionale-fitness.git
cd gestionale-fitness

# 2. Installa le dipendenze
bun install

# 3. Avvia il server di sviluppo
bun run dev
```

L'app sarà disponibile su [http://localhost:5173](http://localhost:5173)

### Variabili d'ambiente

Crea un file `.env` nella root del progetto:

```env
VITE_API_URL=...
DATABASE_URL=...
```

---

## 💻 Utilizzo

### Comandi disponibili

```bash
bun run dev        # Server di sviluppo
bun run build      # Build di produzione
bun run preview    # Anteprima della build
bun run lint       # Linting del codice
```

### Primo accesso

1. Avvia l'applicazione
2. Registra l'account amministratore
3. Configura la tua palestra (anagrafica, sale, orari)
4. Inizia ad aggiungere clienti, trainer e corsi

---

## 📁 Struttura del Progetto

```
src/
├── routes/            # Pagine (file-based routing)
│   ├── __root.tsx     # Layout principale
│   ├── index.tsx      # Home / Dashboard
│   ├── clienti.tsx    # Gestione clienti
│   ├── corsi.tsx      # Gestione corsi
│   └── api/           # Endpoint server
├── components/        # Componenti riutilizzabili
│   └── ui/            # Componenti shadcn/ui
├── hooks/             # Custom React hooks
├── lib/               # Utility e helper
├── server/            # Logica server-side
└── styles.css         # Design system & tokens
```

---

## 🌐 Deploy

Il progetto è ottimizzato per **Cloudflare Workers** ma può essere deployato su qualsiasi piattaforma compatibile con TanStack Start.

```bash
bun run build
```

L'output di build è pronto per l'edge deployment.

---

## 🗺 Roadmap

- [ ] App mobile companion (React Native)
- [ ] Integrazione pagamenti Stripe
- [ ] Check-in tramite QR code
- [ ] Esportazione dati in PDF/Excel
- [ ] Modulo nutrizione e piani alimentari
- [ ] Multi-sede / multi-palestra
- [ ] Integrazione wearable (Apple Health / Google Fit)

---

## 🤝 Contribuire

I contributi sono benvenuti! Per modifiche importanti, apri prima una issue per discutere cosa vorresti cambiare.

1. Fai il fork del progetto
2. Crea il tuo branch (`git checkout -b feature/NuovaFeature`)
3. Committa le modifiche (`git commit -m 'Aggiunta NuovaFeature'`)
4. Pusha sul branch (`git push origin feature/NuovaFeature`)
5. Apri una Pull Request

---

## 📄 Licenza

Distribuito con licenza MIT. Vedi `LICENSE` per maggiori informazioni.

---

## 📬 Contatti

**Il tuo nome** — [@tuo-twitter](https://twitter.com/tuo-twitter) — email@esempio.com

Link al progetto: [https://github.com/tuo-username/gestionale-fitness](https://github.com/tuo-username/gestionale-fitness)

---

<p align="center">Made with ❤️ for the fitness community</p>
