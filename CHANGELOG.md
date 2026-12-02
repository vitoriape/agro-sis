# Changelog <img src="assets/estancia-symbol-white.svg" height="48" align="right" alt="Estância"/>

![Project](https://img.shields.io/badge/project-agro--sis-475569?style=flat-square&logo=github&logoColor=white) ![Version](https://img.shields.io/badge/version-0.1.0-334155?style=flat-square)

<details>
<summary><strong>Index</strong></summary>

- [About](#about)
- [0.1.0 — 2026-12-02](#010---2026-12-02)
- [Versioning](#versioning)

</details>

## About

Release history for Estância, maintained in the `agro-sis` repository.

## [0.1.0] - 2026-12-02

### Added

- Local Node.js application with embedded SQLite, migrations and a fictitious demo farm.
- Herd registration, combined handling operations, reproduction, sales, SIAPEC reconciliation, occurrences and financial records.
- Spreadsheet import, anonymization, import reports and Portuguese user interface.
- Regression tests for domain calculations, complete workflows, HTTP validation and database maintenance.

### Fixed

- Reject nonexistent calendar dates, malformed request paths and non-object JSON bodies.
- Validate local hosts and request origins before accessing the application.
- Prevent concurrent application/maintenance access to the same database through a process lock.
- Preserve an import backup and keep the previous database if final replacement fails.
- Honor the port configured in `.env` when opening the Windows browser shortcut.

### Documentation

- Document setup, calculation rules, import mappings, recovery, privacy and current limitations with indexed documentation and project badges.

## Versioning

Use `MAJOR.MINOR.PATCH`: incompatible changes increment MAJOR, compatible features increment MINOR, and fixes increment PATCH. Keep `package.json` and this changelog aligned. Use Conventional Commits and date releases in `America/Sao_Paulo`.

---

© 2026 Estância
