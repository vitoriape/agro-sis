# AgroSIS <img src="assets/project-icon.svg" width="48" height="48" align="right" alt="AgroSIS"/>

![Project](https://img.shields.io/badge/project-agro--sis-475569?style=flat-square&logo=github&logoColor=white) ![Version](https://img.shields.io/badge/version-0.1.0-334155?style=flat-square) ![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=nodedotjs&logoColor=white) ![Database](https://img.shields.io/badge/database-SQLite-003B57?logo=sqlite&logoColor=white) ![License](https://img.shields.io/badge/license-MIT-475569?style=flat-square)


<details>
<summary><strong>☰ Index</strong></summary>

- [About](#about)
- [Quick start](#quick-start)
- [What it does](#what-it-does)
- [Importing the farm spreadsheets](#importing-the-farm-spreadsheets)
- [Reading the SIAPEC screen](#reading-the-siapec-screen)
- [Commands](#commands)
- [How the numbers are calculated](#how-the-numbers-are-calculated)
- [Project structure](#project-structure)
- [Data and privacy](#data-and-privacy)
- [Tests](#tests)
- [Known limitations](#known-limitations)
- [Glossary](#glossary)
- [Versioning](#versioning)
- [License](#license)

</details>

## About

A local ERP for beef-cattle operations: herd registry, corral handling (manejos), reproduction seasons, sales, SIAPEC herd-balance reconciliation and a simple ledger. It runs entirely on your machine, with the database embedded in the application as a single SQLite file.

The data model and calculations come from the spreadsheets a working farm used day to day, and those spreadsheets can be imported directly.

> The interface is in Brazilian Portuguese, the language of its users. Domain terms are explained in the [glossary](#glossary).

## Quick start

Requires **Node.js 24 or newer**. There are no npm dependencies, so there's nothing to install.

**Windows:** double-click `iniciar.bat`. It checks the Node version, starts the server and opens the browser.

**Any OS:**

```bash
npm start
```

Then open <http://localhost:3080>.

On the first start, the database file `data/estancia.db` is created and filled with a fictitious demo farm (about 370 animals, a full breeding season, sales and ledger entries). Demo dates are relative to the current day, so the alerts and calendar always have content. To start with real data instead, see [Importing the farm spreadsheets](#importing-the-farm-spreadsheets).

Optional settings go in a `.env` file (copy `.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3080` | HTTP port. The server only listens on `127.0.0.1`. |
| `ESTANCIA_DB` | `data/estancia.db` | Path of the SQLite file |
| `ESTANCIA_DEMO` | `1` | Load demo data when the database is empty (`0` = start empty) |

The previous display name has been replaced with **AgroSIS**. Existing database files and legacy `ESTANCIA_*` settings remain compatible. `AGROSIS_DB` and `AGROSIS_DEMO` are the preferred settings for new configuration.

## What it does

| Screen | Purpose |
|---|---|
| **Painel** | Head count, animal units (UA) and stocking rate (UA/ha) per farm, average weight, pregnancy rate for the current season, herd by category, monthly weight per category, weight gain per day (GMD), breeding calendar and actionable alerts: calves overdue for weaning, calves old enough to change phase, expected calvings, scheduled culls, open occurrences, SIAPEC divergences. |
| **Rebanho** | Herd list with filters (farm, pasture, lot, owner, category, situation, flags), sortable and configurable columns, multi-select for batch handling or sale, CSV export, and a grouped view by lot, pasture, farm, category, inventory line, owner or SIAPEC band, with head count, UA, average and total weight and arrobas per group. |
| **Animal record** | Identity, location, situation, derived category, UA and SIAPEC band, weight curve and GMD, genealogy and offspring, and a full timeline of every event. Actions: register a handling, a birth, an occurrence, a write-off, or edit the record. |
| **Manejos** | The corral workflow. Build the animal list by scanning or typing numbers / electronic tags, pasting a list, or adding a whole lot. Tick any combination of **movement, weighing, health treatment, weaning, reproduction step (D0 / AI-ET-natural service / pregnancy diagnosis), cull decision, classification and note**, and fill per-animal weights or diagnoses (Enter jumps to the next animal; weights more than 30% away from the last one are highlighted). Everything is saved in one transaction and produces a summary report: category × owner, average weight, products applied, reproductive results, rejects by reason, destinations. |
| **Reprodução** | Breeding seasons and protocols. Per-season results by protocol and method (IATF, ET, natural service): service rate, pregnancy rate, rejects by reason, abortions, births and expected calvings by month, weanings, and results per bull, semen or embryo. Also the pregnant-cow list with expected calving dates. |
| **Vendas** | Sales with multiple shipments (remessas), per-head weight, price per arroba, live totals per shipment. Concluding a sale writes off the animals and books the revenue; reopening reverses both. Includes a printable sale report with totals, shipments, SIAPEC age bands and the weighing list. |
| **SIAPEC** | Reconciles the herd balance declared to the animal-health agency with the system, per farm and per sex/age band. New declarations can be recorded pre-filled with the system count. See [Reading the SIAPEC screen](#reading-the-siapec-screen). |
| **Ocorrências** | Pending checks (lost tag, wrong number, owner to confirm…) and notes, with resolution tracking. |
| **Financeiro** | Revenue and expenses by month and category, receivables and payables. Sales feed it automatically. |
| **Pastos** | Pastures (area and live stocking rate, UA/ha) and the farms they belong to. |
| **Lotes** | Management groups, with head count and UA. |
| **Pessoas** | Buyers, suppliers, partners and vets; the owners of the cattle (including partnership cattle); and partnership contracts. |
| **Configurações** | Calculation parameters: UA per category, kg per arroba, company name. |

## Importing the farm spreadsheets

Put the spreadsheets in a folder, **stop the server**, and run:

```bash
npm run importar -- "C:\path\to\the\spreadsheets"
```

The import **replaces** the current database. It runs into a temporary file, preserves a timestamped `.bak` copy of the previous database, and only swaps it in after the whole import succeeds. If replacement fails, the previous database remains in place. At the end it prints a report (records per type, rows skipped and why), also saved as `data/importacao-<date>.json`.

Options:

| Option | Purpose |
|---|---|
| `--data-siapec=YYYY-MM-DD` | Date of the declared SIAPEC balance. Default: the latest event in the data. |
| `--anonimizar` | Replace every real name with a fictitious one: farms, people, owners, pastures, sellers and buyers, animal, bull and embryo names. Also generates fake electronic tags, registrations and breeder prefixes, removes tax IDs and contacts, and rewrites names inside notes. The herd, events and figures are kept. |
| `--termos=<file>` | With `--anonimizar`: extra names to replace, one per line (`NAME` or `NAME=REPLACEMENT`). Use it for names that appear only inside free-text notes. Keep this file outside the project. |

| File | What is imported |
|---|---|
| `Sistema Agrop.xlsx` | The main base: active and written-off animals (all species), farms, pastures, lots, owners, movements, weighings, health treatments, breeding seasons, protocols and cycles, weanings, cull decisions, pending checks, notes, invoices (sales and purchases), auctions and ledger entries. |
| `Controle Saldo SIAPEC.xlsx` | Declared balance per farm and age band. The declaration date defaults to the latest event in the base; set it explicitly with `--data-siapec=YYYY-MM-DD`. |
| `Formulário Venda.xlsx` | The sale form: buyer, destination, price per arroba, and every head with weight and shipment. |
| `Resumo Estação.xlsx` | Weaning lists by month: numbers not found anywhere else become occurrences to verify. The rest of the workbook is aggregates of the main base. |
| `Resumo Manejo`, `Suporte Manejo` | Checked against the main base and not imported: they repeat its data (herd copy, pending checks, an empty handling template). |

Things to know:

- **Animal IDs change over an animal's life.** For example, `BO1234F` before the electronic tag and `F982…` after it. When an event's ID doesn't match, the importer falls back to the management number and reports how many rows it matched that way.
- **Derived columns are recalculated, not copied.** Age, situation, inventory line, category, UA and SIAPEC band all come from the rules below. On a real base, the recalculated categories reproduce the spreadsheet's own summary column exactly.
- **Ages move forward to today.** The spreadsheets are a snapshot, so an old snapshot will show calves past weaning age and similar alerts until the herd is updated.
- **Nothing is dropped silently.**
  - Calves known only through a birth or weaning record, with no herd record of their own, are kept in the **mother's history**.
  - Events that point at animals missing from every herd tab become **occurrences to verify**, one per animal.
  - The only rows skipped are technical placeholder rows with no data.

The tab-by-tab mapping is in [docs/IMPORTACAO.md](docs/IMPORTACAO.md).

## Reading the SIAPEC screen

| Column | Meaning |
|---|---|
| Declarado | Last balance declared to the agency, per sex/age band |
| Sistema na declaração | The system's herd on that declaration date, with ages on that date |
| Divergência | System on the declaration date minus declared. It should be zero; anything else means the declaration or the records are wrong. |
| Sistema em (date) | The herd on the reference date chosen at the top of the screen |
| Ajuste | Herd on the reference date minus last declared: what needs updating at the agency |
| Entram / saem (30d) | Animals that will move into or out of the band in the next 30 days as they age |

Clicking a band opens the herd list filtered to the animals in it.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Start the server (`iniciar.bat` does the same and opens the browser) |
| `npm run dev` | Start with automatic restart when server files change |
| `npm run importar -- "<folder>"` | Replace the database with the farm spreadsheets |
| `npm run demo` | Replace the database with the demo farm |
| `npm run db:reset` | Replace the database with an empty one |
| `npm test` | Run the test suite |
| `npm run check` | Syntax-check every JavaScript file |

The server, reset, demo and import commands share an exclusive `.lock` file and refuse to run concurrently for the same database. After a forced termination, a stale lock may remain: stop all application processes and verify its recorded PID before removing only the `.lock` file. Never remove the database, WAL or SHM files to clear a lock.

## How the numbers are calculated

Nothing derived is stored. Every screen recalculates from the records, so changing a parameter or editing an animal updates everything immediately. The rules live in [`src/domain/rebanho.js`](src/domain/rebanho.js).

**Situation code** (`situacao`). For breeding females it is pregnancy status + calf status: `V`azia (open), `P`renha (pregnant), `IA` (inseminated), `TE` (embryo transferred), each followed by `S`olteira (no calf at foot) or `P`arida (with calf). That gives `VS`, `VP`, `PS`, `PP`, `IAs`, `IAp`, `TEs`, `TEp`. Adult males are `TG`. Calves are `BM` (suckling) or `BD` (weaned).

**Category and inventory line.** These follow a fixed priority: test-competition animal (prova) → recipient (receptora) → calf → bull / steer → cull (descarte) → heifer in rearing (recria) → reproductive situation. For example, a pregnant cow with no calf is `VACAS / VACAS PRENHAS SOLTEIRAS`, and a recipient is always `RECEPTORAS` even if also marked as a cull.

**Animal units (UA)**, editable in Configurações:

| Category | UA |
|---|---|
| Bull | 1.8 |
| Cow | 1.15 |
| Heifer / heifer in rearing | 1.0 / 0.75 |
| Steer (garrote) | 0.75 |
| Calf | 0.25 |
| Test-competition animal | 0.5 |
| Mini cattle / horse / sheep | 0.5 / 1.0 / 0.2 |

**SIAPEC bands.** Bovines by sex and age in completed months. Females: 0–2, 3–8, 9–12, 13–24, 25–36, over 36 months. Males: 0–12, 13–24, 25–36, over 36 months.

**Weights and prices.** One arroba (@) = 30 kg of live weight (configurable). A sale item's value is weight ÷ 30 × price per arroba, unless a value is typed in.

**Reproduction.**
- Pregnancy rate = pregnancies diagnosed ÷ cycles diagnosed. Pregnancies later lost still count as diagnosed pregnancies, and abortions are reported as a subset.
- Service rate = served ÷ eligible (protocolled minus rejects).
- Expected calving = service date + 285 days.

**Automatic transitions.**
- A heifer's first calving turns her into a cow.
- A calving marks the mother as with-calf and open.
- Weaning the last calf at foot marks the mother as without calf.
- From the dashboard, calves aged 12 months or more can be promoted to steer or heifer in one click.

## Project structure

```
iniciar.bat              Windows launcher
src/
  server.js              HTTP server: static files + JSON API
  db.js                  Embedded SQLite (node:sqlite), migrations, transactions
  migrations/            Database schema
  domain/rebanho.js      Herd rules (age, situation, category, UA, SIAPEC, arroba)
  api/                   Endpoints by area: animais, manejos, reproducao, vendas,
                         siapec, cadastros (+ ocorrências, financeiro), painel
  importacao/            .xlsx reader (no dependencies) and the spreadsheet mapping
  demo.js                Demo farm generator
public/                  Web interface: plain JavaScript modules, no build step
  views/                 One module per screen
scripts/                 importar, demo, reset, check
tests/                   node:test suites
docs/IMPORTACAO.md       Spreadsheet → database mapping
```

## Data and privacy

- The database (`data/`) and the spreadsheets (`*.xlsx`, `*.xlsm`) are in `.gitignore`. Both contain real names and tax IDs and must stay local.
- The server only listens on `127.0.0.1` and accepts writes only as JSON, so other websites can't submit forms to it.
- There is no login: it is meant for one person on one machine.
- To back up, copy `data/estancia.db` while the server is stopped.

## Tests

```bash
npm test
```

The suite covers the domain rules (situation codes, category priority, UA, SIAPEC band boundaries), the main flows end to end (combined handling, transaction rollback, a full breeding cycle through calving and weaning, sale conclusion and reopening, edits and write-offs, SIAPEC reconciliation), the demo generator, and the HTTP layer. To also test the import against a real spreadsheet folder:

```bash
ESTANCIA_PLANILHAS="C:\path\to\the\spreadsheets" npm test
```

## Known limitations

- **No undo for a saved handling.** Mistakes are fixed by editing the animal or recording a new handling.
- **Single user, no authentication.** It is not intended to be exposed to a network.
- **Farm history is approximate.** A written-off animal keeps no farm, so the reconciliation of past SIAPEC dates uses each animal's current farm.
- **Pasture coordinates are stored but not shown on a map.**

## Glossary

| Term | Meaning |
|---|---|
| Manejo | A handling session in the corral (weighing, vaccinating, moving, sorting…) |
| Lote / Pasto (piquete) | Management group / paddock |
| Matriz, Novilha, Vaca | Breeding female, heifer, cow |
| Garrote, Touro, Bezerro(a) | Young male (steer), bull, calf |
| Recria | Heifers in rearing, not yet in the breeding season |
| Receptora | Recipient cow for embryo transfer |
| Descarte | Cull |
| Desmame | Weaning |
| IATF / TE / Monta natural | Fixed-time AI / embryo transfer / natural service |
| D0, D8 | Day 0 and day 8 of a synchronisation protocol |
| Refugo | Animal rejected from a protocol or transfer |
| Arroba (@) | Brazilian cattle weight unit, 30 kg of live weight here |
| UA (unidade animal) | Animal unit: 450 kg live-weight equivalent, used for stocking rate |
| GMD | Average daily weight gain |
| SIAPEC | State animal-health system where herd balances by sex and age band are declared |
| GTA | Animal transit permit |

## Versioning

Use `MAJOR.MINOR.PATCH`. Record delivered changes and dates in [CHANGELOG.md](CHANGELOG.md) and keep `package.json` aligned. Commits use Conventional Commits, such as `feat:`, `fix:` and `docs:`. Historical SQL Server schemas under `db/` are reference material; the application runs the SQLite migrations under `src/migrations/`.

## License

MIT. See [LICENSE](LICENSE).
