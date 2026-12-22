# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/), and versions follow [Semantic Versioning](https://semver.org/).

## [3.0.0] — 2026-12-22

### ⚠ Check your citrate buffers
Citric acid / trisodium citrate mixtures were computed with a single pKa in 1.0.0. For a target of pH 5.0 the app gave 28 % citrate instead of about 65 %, for an actual pH near 3.5. It now uses a charge balance over the three pKa, checked against the Sigma-Aldrich table (pH 3.0–6.2).

### Changed
- **New interface**: screens take the indicator colour of the pH being prepared; real-time glassware; light and dark themes; new icon. Navigation: Bench, Books, Calculations, Sheets, Notebook.
- **New notebook**: one page per day, experiments, measurements with plots, photos, drafts, calendar, search, page signature with SHA-256 fingerprint. Corrections keep the previous version; struck lines stay readable.
- Samples are sorted by storage place.
- **License: AGPL-3.0-or-later** (previously GPL-3.0-or-later).
- Fonts are bundled: no more requests to Google Fonts.

### Added
- 63 recipes in 9 books, with worked calculations, pH notes, ingredient roles and pitfalls; user recipes; buffers at any pH with a slider.
- Guided mode, one step per screen, with optional voice reading.
- Calculators, titration simulator, buffer comparison, incompatibility checker, how-to sheets, quiz, timers, global search.
- Stock solutions can be used as ingredients and are deducted; withdrawals are logged.
- 38 reagents and 6 buffer systems. Temperature-corrected pKa. Hydrazoic acid warning for azide in acidic buffers.
- Backups include photos.

### Fixed
- Bottle contents are recorded when a solution is prepared: editing a calculator field, the nX factor or the buffer system no longer changes what the app believes is in the bottle.
- Preparations and tubes can no longer be validated silently with empty, insufficient or expired stocks.
- Unreadable saved data is set aside instead of being overwritten, and failed saves are reported.
- The notebook no longer drops entries beyond 5000.
- Undo is refused when other actions followed, instead of erasing them.
- Numbers typed with thousands spaces, names containing `<`, `>` or quotes, small volumes rounded to 10 µL.
- The offline cache no longer stores error pages and takes over after 2.5 s on a slow network.
- GHS pictograms of imidazole (GHS07, not GHS06).

### Migration
Data from 1.0.0 and *RMN Bench* is imported automatically. Bottles that were already full receive the composition 1.0.0 attributed to them.

## [1.0.0] — 2026-11-30

First public release under the name **BufferMaker** (formerly *RMN Bench*).

### Added
- **Product database**: 34 common reagents with CAS number, formula, molar mass, hydrate forms, density, assay and GHS pictograms; user-defined products.
- **Generic weighing calculator**: M / mM / µM / g/L / mg/mL / % w/v; corrected for purity, plus density and assay for liquids.
- **Solution shelf life**: stability-in-solution profiles by storage condition (RT, 2–8 °C, −20 °C, −80 °C), editable.
- Lot number, preparation date, storage and expiry on every stock bottle. The expiry of an *n*X buffer is capped by its stock solutions. Expired and soon-to-expire badges and warnings.
- Inventory of prepared solutions, with CSV export.
- Purity field for weighed buffer components; potassium phosphate buffer system.
- Configurable NMR tube volume; choice of reference compound (DSS or TSP-d₄).
- Sample metadata profiles (*generic*, *vine & wine*).
- Unit tests for calculations and data integrity (CAS check digits), with CI.
- README (EN/FR), AGPL-3.0 license, contributing guide, data documentation.

### Changed
- Split the single HTML file into `css/`, `js/products.js` (data), `js/chem.js` (calculations) and `js/app.js` (UI).
- Buffer systems now refer to the product database instead of hard-coded molar masses.
- New installations start with empty, undated stock bottles.

### Migration
- Data from *RMN Bench* (`rmn_bench_v10–v12`) is imported automatically. Existing vine metadata is kept and the *vine & wine* profile is activated.
