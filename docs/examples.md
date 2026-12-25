# Example Prompts (`@inline-ui`)

Ready-to-paste prompts for [https://gemini.google.com](https://gemini.google.com) with **Auto-UI on** (automatically activates the `@inline-ui` skill).

---

## Travel & Cooking

### 1. Travel Itinerary (`travel`)
> Organizza un itinerario di 5 giorni in Giappone tra Tokyo e Kyoto con orari, spostamenti in treno, costi stimati e una checklist di cosa mettere in valigia.

*English:*
> Plan a 5-day trip to Tokyo and Kyoto with daily schedules, train connections, cost estimates, and a packing checklist.

### Plan, architecture and parts (`ui`)
> Give me a plan for a Sunday lamb roast, I'm having friends over and still figuring out the numbers.

> Show me the complete architecture of Netflix.

> Break down the design of a 7-speed bike.

### Composed tool with a map (`ui`)
> Creami uno strumento per una giornata a Roma: mappa con le tappe e il percorso, foto dei monumenti e una casella per segnare quelli visitati.

*English:*
> Build a tool to split a dinner bill: I can add people, change what each one paid and the tip, and see who owes whom.

### 2. Interactive Recipe Card (`recipe`)
> Dammi la ricetta della pasta alla carbonara per 4 persone con grammature degli ingredienti, passaggi dettagliati, tempi di cottura e qualche consiglio finale.

*English:*
> Give me an interactive recipe for Pasta alla Carbonara for 4 servings with ingredient quantities, step-by-step instructions, cooking timers, and tips.

---

## Business, Finance & Product Comparisons

### 3. Personal Budget & Expenses (`metrics` + `chart`)
> Fammi un'analisi visiva di un budget mensile da 2.800 € diviso tra affitto, spesa, trasporti, bollette, svago e risparmi, con KPI principali e grafico delle spese.

### 4. E-Commerce Funnel (`metrics` + `chart`)
> Simula i dati di un funnel e-commerce mensile (100.000 visite, 4.200 carrelli, 1.450 checkout, 980 acquisti, scontrino medio 68 €) con KPI principali e grafico di conversione.

### 5. Compound Investment Comparison (`chart` line + `metrics`)
> Confronta visivamente la crescita in 15 anni di 300 € al mese investiti al 3%, 6% e 8% annuo, mostrando capitale versato vs rendimento composto.

### 6. Product / Cloud Comparison (`table` + `chart` radar)
> Confronta visivamente 4 smartphone top di gamma del 2026 (prezzo, batteria, fotocamera, display, prestazioni) con una tabella comparativa e un grafico radar.

---

## Planning, Workflows & Systems

### 7. Project Roadmap (`diagram` Gantt + `flow`)
> Prepara la roadmap di lancio di una nuova app mobile in 6 settimane: fasi di design, sviluppo, beta testing e marketing con una timeline visiva e i passi operativi.

### 8. Operational Workflow (`flow`)
> Descrivi passo dopo passo il flusso di onboarding di un nuovo cliente B2B, includendo un ciclo di revisione fino all'approvazione finale.

### 9. Mind Map (`markmap`)
> Crea una mappa mentale per organizzare il trasloco di casa (documenti, utenze, imballaggio, mobili, pulizie, cambio residenza).

### 10. System Architecture (`diagram` + `graph`)
> Mostrami con uno schema visivo l'architettura di un e-commerce moderno (frontend, API gateway, autenticazione, pagamenti, database e coda ordini) e come comunicano i componenti.

### 11. Service Dependencies (`graph` DAG)
> Rappresenta come network graph le dipendenze tra i servizi di un'app di streaming (Auth, Catalogo, Raccomandazioni, Transcoder, CDN, Pagamenti).

### 12. Relational Data Model (`schema`)
> Progetta lo schema relazionale con PK e FK di un'app per prenotazioni mediche (pazienti, medici, ambulatori, appuntamenti, referti, pagamenti) e mostralo visivamente.

### 13. API Sequence Diagram (`diagram` sequence)
> Disegna un sequence diagram del flusso di pagamento con carta 3D Secure tra Browser, Backend, Stripe e Banca emittente.

---

## Interactive Calculators & Tools (`html` `<!-- gemini-ui -->`)

### 14. Mortgage / Loan Simulator
> Creami un simulatore interattivo inline per calcolare la rata mensile di un mutuo con slider per importo, durata in anni e tasso annuo.

### 15. Freelance Rate Calculator
> Creami un calcolatore interattivo inline per stimare la tariffa oraria/giornaliera di un freelance partendo da RAL desiderata, tasse, settimane di ferie e spese fisse mensili.

### 16. Pomodoro Timer
> Creami un mini timer Pomodoro interattivo inline (25/5 min con Play, Pausa, Reset e contatore sessioni completate).

---

## Math, Control Systems & Algorithms

### 17. Math & Bode Plot (`plot`)
> Mostra il diagramma di Bode di un sistema con guadagno 20 e poli in -2 e -50, spiegando margine di fase e frequenza di taglio.

### 18. Algorithm Execution Trace (`trace`)
> Fammi vedere passo dopo passo l'esecuzione dell'algoritmo Two Sum con hash map sull'array `[2, 7, 11, 15]` e target `9`.
