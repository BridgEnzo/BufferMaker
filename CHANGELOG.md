# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/), and versions follow [Semantic Versioning](https://semver.org/).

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
- README (EN/FR), GPL-3.0 license, contributing guide, data documentation.

### Changed
- Split the single HTML file into `css/`, `js/products.js` (data), `js/chem.js` (calculations) and `js/app.js` (UI).
- Buffer systems now refer to the product database instead of hard-coded molar masses.
- New installations start with empty, undated stock bottles.

### Migration
- Data from *RMN Bench* (`rmn_bench_v10–v12`) is imported automatically. Existing vine metadata is kept and the *vine & wine* profile is activated.
