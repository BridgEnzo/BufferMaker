# BufferMaker

**Offline bench companion for preparing buffers and stock solutions — with a weighable-product database, solution shelf-life tracking, NMR tube preparation and an automatic lab notebook.**

[![Tests](https://github.com/BridgEnzo/BufferMaker/actions/workflows/tests.yml/badge.svg)](https://github.com/BridgEnzo/BufferMaker/actions/workflows/tests.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-offline-1f7a5a.svg)](https://bridgenzo.github.io/BufferMaker/)

**▶ Open the app: <https://bridgenzo.github.io/BufferMaker/>** — install it on a phone or tablet via *“Add to Home Screen”*. It works fully offline; data never leaves the device.

> 🇫🇷 [Version française plus bas](#-version-française)

---

## Features

| Module | What it does |
|---|---|
| **Weighing** | Pick a product from the database (34 common reagents with CAS number, formula, molar mass, hydrate forms, density, GHS pictograms) or add your own. Enter a target concentration (M, mM, µM, g/L, mg/mL, % w/v) and volume → mass to weigh, corrected for purity, or volume to pipette for liquids (corrected for density and assay, e.g. HCl 37 %). |
| **Solution shelf life** | Every prepared solution gets a lot number, preparation date, storage condition (RT, 2–8 °C, −20 °C, −80 °C) and an expiry date computed from a **stability-in-solution profile**. Profiles are editable. Expired or soon-to-expire solutions are flagged everywhere they are used. |
| **Buffer stocks** | Henderson–Hasselbalch calculator for 8 buffer systems (Na/K phosphate, acetate, formate, citrate, MES, HEPES, Tris-HCl) with selectable hydrate forms. Concentrated *n*X working buffer prepared from stock solutions by C₁V₁ = C₂V₂. **The expiry of an *n*X buffer is capped by the earliest expiry of the stocks it was made from**, and topping up a leftover keeps the earliest date. |
| **NMR tubes** | Pipetting checklist for an NMR tube of any volume (600 µL 5 mm, 200 µL 3 mm…): buffer, sample, D₂O top-up, final reference (DSS or TSP-d₄) and NaN₃ concentrations. Each tube records the buffer lot used. |
| **Samples** | Sample inventory with aliquoting, parent/child tracking and remaining volumes. Metadata fields follow a selectable profile (*generic* or *vine & wine*). |
| **Analyses** | NMR tube register with status workflow (prepared → autosampler → acquired → processed). |
| **Lab notebook** | Every preparation, lot, tube and edit is logged automatically with timestamp and operator; manual notes, observations and deviations can be added. |
| **Exports** | Full JSON backup/restore, CSV (samples, tubes, solution inventory), Markdown notebook, print/PDF. |

## Stability data — please read

The shelf-life values shipped with BufferMaker are **indicative, conservative defaults** reflecting common laboratory practice. They are **not** a substitute for the supplier’s technical data sheet, the SDS, or your laboratory’s SOPs. Review and adjust them in *Solutions → Produits → Stabilité en solution*; your overrides are stored with your data and logged in the notebook. See [`docs/DATA.md`](docs/DATA.md).

## Calculations

All chemistry lives in [`js/chem.js`](js/chem.js) as pure functions covered by unit tests:

- Henderson–Hasselbalch: `[HA] = C / (1 + 10^(pH − pKa))`, `[A⁻] = C − [HA]`
- Solid: `m (mg) = C (mol/L) × V (L) × M (g/mol) × 1000 / (purity/100)`
- Liquid: `V (µL) = m (mg) / (assay/100) / ρ (g/mL)`
- Dilution: `C₁V₁ = C₂V₂`
- Expiry: `preparation date + shelf life(profile, storage)`; mixtures take `min()` of the ingredient expiries.

pKa values are practical values at 25 °C and moderate ionic strength. Always verify the final pH with a calibrated pH meter.

## Project layout

```
index.html            markup of the single-page app
css/app.css           styles
js/products.js        DATA — products, stability profiles, buffer systems, metadata profiles
js/chem.js            pure calculation functions (no DOM)
js/app.js             user interface and state (localStorage)
sw.js                 service worker (offline cache)
manifest.webmanifest  PWA manifest
assets/icons/         app icons
tests/                node:test unit tests (calculations + database integrity, incl. CAS check digits)
docs/DATA.md          data model and how to contribute products / stability data
```

No build step, no dependencies. Plain HTML/CSS/JS so the app can be audited, hosted anywhere and kept forever.

## Development

```bash
git clone https://github.com/BridgEnzo/BufferMaker.git
cd BufferMaker
npm test                 # runs node --test (Node ≥ 18), no install needed
npx serve .              # or any static server, then open http://localhost:3000
```

The service worker only registers over `http(s)`. When releasing, bump `CACHE` in `sw.js` so installed apps pick up the new files.

## Data & privacy

Everything is stored in the browser’s `localStorage` on the device. Nothing is sent to a server. **Export a JSON backup regularly** — clearing browser data deletes it. The app reminds you when the last backup is older than 7 days.

Upgrading from *RMN Bench*: existing data is migrated automatically on first launch (vine metadata is preserved and the *vine & wine* profile is activated).

## Contributing

Contributions are welcome — especially products and **referenced** stability data. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright © 2026 BridgEnzo.
BufferMaker is free software: you can redistribute it and/or modify it under the terms of the **GNU General Public License v3.0 or later**. See [LICENSE](LICENSE).

This software is provided **without any warranty**. It is a calculation aid: you remain responsible for checking critical preparations and for following your institution’s safety rules.

---

## 🇫🇷 Version française

**BufferMaker** est une application de paillasse hors ligne pour préparer tampons et solutions mères. Elle comprend une **base de données de produits à peser**, le **suivi de la durée de vie des solutions**, la préparation de **tubes RMN** et un **cahier de laboratoire** automatique.

**▶ Ouvrir l’application : <https://bridgenzo.github.io/BufferMaker/>** puis *« Ajouter à l’écran d’accueil »*. Tout fonctionne hors connexion et les données restent sur l’appareil.

### Fonctionnalités

- **Pesée** : choisissez un produit dans la base (CAS, formule, masse molaire, formes hydratées, masse volumique, pictogrammes SGH) ou ajoutez le vôtre. Indiquez une concentration (M, mM, µM, g/L, mg/mL, % m/v) et un volume : l’application donne la masse à peser corrigée de la pureté, ou le volume à prélever pour un liquide (corrigé de la masse volumique et du titre).
- **Durée de vie des solutions** : chaque préparation reçoit un n° de lot, une date de préparation, une condition de conservation et une **date de péremption** calculée à partir d’un **profil de stabilité en solution** (modifiable). Les solutions périmées ou proches de l’être sont signalées partout où elles sont utilisées.
- **Tampons** : calcul Henderson–Hasselbalch pour 8 systèmes (phosphate Na/K, acétate, formiate, citrate, MES, HEPES, Tris-HCl), choix de la forme hydratée et de la pureté. Tampon de travail *n*X préparé à partir des solutions mères. **La péremption du tampon *n*X est plafonnée par celle des solutions mères utilisées.**
- **Tubes RMN** : liste de pipetage pour tout volume de tube, référence DSS ou TSP-d₄. Chaque tube garde la trace du lot de tampon utilisé.
- **Échantillons** : inventaire, aliquotes, métadonnées selon un profil (*générique* ou *vigne & vin*).
- **Analyses**, **cahier de labo** horodaté et **exports** (JSON, CSV, Markdown, PDF).

### Données de stabilité

Les durées de vie fournies sont **indicatives et prudentes**. Elles ne remplacent ni la fiche technique du fournisseur, ni la FDS, ni la SOP de votre laboratoire. Elles sont **modifiables** dans *Solutions → Produits → Stabilité en solution*, et chaque modification est tracée dans le cahier.

### Licence

Logiciel libre sous licence **GNU GPL v3.0 ou ultérieure**, fourni **sans garantie**. Vérifiez toujours les préparations critiques.
