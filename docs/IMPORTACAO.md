# Spreadsheet Import <img src="../assets/project-icon.svg" width="48" height="48" align="right" alt="AgroSIS"/>

![Project](https://img.shields.io/badge/project-agro--sis-475569?style=flat-square&logo=github&logoColor=white)


<details>
<summary><strong>☰ Index</strong></summary>

- [About](#about)
- [General rules](#general-rules)
- [`Sistema Agrop.xlsx`](#sistema-agropxlsx)
- [`Resumo Estação.xlsx`](#resumo-estaçãoxlsx)
- [`Resumo Manejo.xlsm`, `Suporte Manejo.xlsm`](#resumo-manejoxlsm-suporte-manejoxlsm)
- [`Controle Saldo SIAPEC.xlsx`](#controle-saldo-siapecxlsx)
- [`Formulário Venda.xlsx`](#formulário-vendaxlsx)
- [Anonymization (`--anonimizar`)](#anonymization---anonimizar)
- [Recovery](#recovery)

</details>

## About

Reference for `npm run importar`. The code is in [`src/importacao/planilhas.js`](../src/importacao/planilhas.js), and files are found by name prefix, ignoring accents and case.

## General rules

- **Empty markers become empty values.** `-`, `#N/A`, `#REF!`, `#NÃO POSSUI`, `#Desconhecido`, `DESCONHECIDO` and similar are treated as empty.
- **Dates.** Excel serial numbers and `dd/mm/yyyy` text are converted. A date of `0` is treated as empty.
- **`SIM`/`NÃO` columns become flags.**
- **Linking events to animals:** by `id_animal` first, then by electronic tag, then by management number (`numero`, or the number inside codes such as `BO1234F`). Active animals take priority when a number repeats.
- **Events for animals missing from every herd tab** (`MANE`, `PESO`, `COVE`, `REPR`, `MODE`) become one "verify" occurrence per animal, listing its events.
- **Technical rows** are skipped: `REPR` rows marked "LANÇAMENTO DE PARÂMETRO", which carry no data.
- **Derived columns are not imported** (`anos`, `meses`, `idade`, `situacao`, `inventario`, `resumo`, `siapec`, `ua`, `timeline*`). The system recalculates them.

## `Sistema Agrop.xlsx`

| Tab | Becomes | Notes |
|---|---|---|
| `BOVI` | Active cattle | Farm, pasture (`localizacao`), lot and owner are created as needed. `bottom_sn = SIM` + `F982…` ID → electronic tag. Pregnancy and calf status come from `situacao_prenhez` / `situacao_paridez`. |
| `NABO` | Active horses, sheep, mini cattle | This tab has no farm column, so these animals are assigned to the farm with the most animals (stated in the report). |
| `FEBO`, `FENB` | Written-off animals | Exit date, type, cause (`causa_morte` / `motivo_baixa`), buyer and value. The exit weight becomes a weighing. |
| `MANE` | Movements | Lot and pasture, origin → destination, with the farm codes used in the spreadsheet. |
| `PESO` | Weighings | Reason and note kept. |
| `COVE` | Health treatments | `Vermifugação` / `Vermífugo` are unified. |
| `REPR` | Seasons, protocols and reproductive cycles | Protocol code gets the season appended (`IATF I 22-23`). Diagnosis codes: `P` pregnant, `V`/`AV`/`VB`/`VF`/`VABS`/`AD` open, `VABT` aborted, `PA` calved, `PN`/`PM` calved and lost the calf, `RE` rejected, `IA`/`TE` served. Rows with no protocol (`PARÂMETRO`) are skipped. |
| `DESM` | Weanings | Calves never registered in the herd tabs (provisional codes) go into the **mother's history**. |
| `MODE` | Cull decisions | |
| `VERI` | Pending checks | Resolution and date kept. |
| `OBSE` | Notes | |
| `MOVI` | Sales (completed, header only) and purchase expenses | Transfers and entries have no financial effect and become observations. |
| `CVGE` | Auction revenue and expenses | Sign of `total_liquido`. The description keeps the share, type and lot. |
| `COFI` | Ledger entries | Account, cost centre, supplier, due and payment dates. |
| `NASC` | Births of calves with no herd record | Calves already in the herd are skipped (they and their cycles are imported). Calves known only here are written into the **mother's history** (sex, breed, protocol, weaning). |
| `ATVE` | Vet visits → expenses | Category "Veterinário", the vet as a person, the visit as description, paid when a payment date exists. |
| `PAAG`, `PARU` | Partnership contracts | Livestock and rural partnerships, linked to the owner and the partner. |
| `BRIN` | Re-tagging → animal history | |
| `PROT` | Not imported | Legend table for the spreadsheet's own formulas. |

## `Resumo Estação.xlsx`

Tab `Desmamas`: weaned calf numbers by month. Numbers missing from `DESM` and from the herd become one "verify" occurrence per month. Signature and note cells are ignored. The other tabs are aggregates of the main base.

## `Resumo Manejo.xlsm`, `Suporte Manejo.xlsm`

Checked and not imported:
- `bd_bovinos` equals `BOVI`.
- `tb_verificar` is contained in `VERI`.
- The handling data tab is an empty template.
- The rest are lookup tools and pivot summaries.

## `Controle Saldo SIAPEC.xlsx`

Tab `SIAPEC`, rows with `Origem = SIAPEC`: farm (by name) × band × balance. Date: `--data-siapec=YYYY-MM-DD`, or the latest event date in the main base.

Tab `Ativos` (an export of the active herd) and tab `Atualização` (band evolution) are not imported. Every `Ativos` row matches an animal already in the main base.

## `Formulário Venda.xlsx`

- **`Total` tab:** read as label/value pairs (buyer, tax ID, state registration, date, origin and destination farms, type, lot).
- **`Pesagem` tab:** rows whose category mentions a shipment (`1a REMESSA`…) become sale items with weight and value.

The result is one completed sale plus its revenue entry, marked as not yet received.

## Anonymization (`--anonimizar`)

Runs after the import, in the same transaction, from [`src/importacao/anonimizar.js`](../src/importacao/anonimizar.js).

- **Fictitious names are consistent.** The same real name always becomes the same fictitious name, everywhere it appears, including free text, abbreviations ("M. Name") and first names on their own.
- **No overlap with the real data.** Fictitious names never reuse a word from the real names.
- **Records and fields:**
  - Farms are renamed and get new codes.
  - People, owners, sellers, origins and buyers are replaced whole.
  - Pastures are renamed by base name, keeping their numbers. Generic names such as SEDE or CORREDOR are kept.
  - Bulls, embryos and animal names are mapped to fictitious names.
  - Electronic tags and registrations are regenerated, and breeder prefixes in animal numbers are recoded.
  - Tax IDs, state registrations, contacts, addresses and coordinates are removed.
- **Names that appear only in notes**, such as nicknames or animals mentioned in passing, can be listed in a `--termos` file.

## Recovery

Close the server before importing. A successful replacement keeps the previous database beside the current file as `<database>.antes-importacao-<timestamp>-<id>.bak`. If the final rename fails, the previous target is preserved. Restore a backup only while all application processes are stopped, and keep the current file separately before replacing it.
