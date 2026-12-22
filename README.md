# BufferMaker

**The bench companion for buffers: recipe books, worked calculations, pH reference sheets, solution stocks and a lab notebook. Free, offline, on your phone.**

[![Tests](https://github.com/BridgEnzo/BufferMaker/actions/workflows/tests.yml/badge.svg)](https://github.com/BridgEnzo/BufferMaker/actions/workflows/tests.yml)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPLv3-blue.svg)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-offline-1f7a5a.svg)](https://bridgenzo.github.io/BufferMaker/)

**▶ Open the app: <https://bridgenzo.github.io/BufferMaker/>**, then *“Add to Home Screen”*. It works without a connection and your data stays on the device. The interface is in French.

> 🇫🇷 [Version française plus bas](#-version-française)

| Bench | Books | Recipe | Guided mode | pH lab | Notebook |
|---|---|---|---|---|---|
| ![Bench](docs/screens/bench.jpg) | ![Books](docs/screens/books.jpg) | ![Recipe](docs/screens/recipe.jpg) | ![Guided mode](docs/screens/guided.jpg) | ![pH lab](docs/screens/ph-lab.jpg) | ![Notebook](docs/screens/notebook.jpg) |

The screen takes the universal-indicator colour of the pH being prepared.

## What it does

| Space | Content |
|---|---|
| **Bench** | Prepared solutions stand on shelves with their level, lot and expiry. Global search, timers, current experiment. |
| **Books** | 63 recipes in 9 books: custom-pH buffers, stock solutions, salines, DNA/RNA, proteins, culture media, cells and tissues, NMR, and your own. Each recipe has its steps, its calculations with the actual numbers, and an explanation (pH, pitfalls, role of each ingredient, storage). Ingredients are weighed or taken from a stock solution, which is then deducted. |
| **Guided mode** | One step per screen, with large buttons for gloved hands and optional voice reading. |
| **Calculations** | Dilution, serial dilution, weighing, conversion, reaction mix, centrifugation, UV quantification, and a titration simulator. |
| **Sheets** | 14 buffers compared by pH, incompatibility checker, how-to sheets, commercial acids, detergent CMC, quiz, and a database of 72 reagents (CAS, molar mass, GHS). |
| **Notebook** | One page per day, filled in automatically by preparations. Notes, measurements with plots, photos. Experiments group everything related to them. Nothing is erased: corrections keep the previous version, and a signed page shows any later change. Samples are sorted by storage place. |
| **NMR** | Working buffer, tube composition, tube rack and status tracking. |

## Calculations

All chemistry lives in [`js/chem.js`](js/chem.js) as pure functions covered by unit tests.

- Weak acid: `[HA] = C / (1 + 10^(pH − pKa))`. Citrate: charge balance over its three pKa.
- Temperature: `pKa(T) = pKa(25 °C) + ΔpKa/°C × (T − 25)`
- Solid: `m = C × V × M / purity`. Liquid: `V = m / assay / ρ`. Dilution: `C₁V₁ = C₂V₂`.
- Titration: numerical solution of the charge balance.
- Expiry: preparation date + shelf life, never later than the earliest ingredient.

Citrate and phosphate ratios are tested against the Sigma-Aldrich Buffer Reference Center tables, and every molar mass against its formula.

## Please read

BufferMaker is a calculation aid. Shelf lives are **indicative defaults**, not a validated stability study, and recipes are common formulations. Check them against your own protocols, supplier data sheets and safety data sheets, and always verify the final pH with a calibrated meter. The incompatibility list covers common cases only. A page signature is a tamper indicator, not a legal electronic signature.

## Data and privacy

Data is stored in the browser (`localStorage`, and `IndexedDB` for photos). Nothing is sent to a server. **Export a backup regularly** from *Réglages*: clearing the browser data deletes everything. The backup file includes photos. Data from earlier versions is migrated on first launch.

## Project layout

```
index.html            markup of the single-page app
css/app.css           styles, light and dark themes
js/products.js        DATA: reagents, stability profiles, buffer systems
js/recipes.js         DATA: recipe books
js/knowledge.js       DATA: buffer sheets, ingredient roles, incompatibilities, quiz
js/chem.js            pure calculation functions (no DOM)
js/glass.js           real-time glassware renderer (WebGL) and pH colours
js/ui.js              bench screen, hero visuals, guided mode
js/app.js             state, storage, NMR buffer and tubes, exports
js/recipes-ui.js      recipe screen and stock withdrawals
js/pages.js           books, calculators, sheets, pH lab, quiz, timers, search
js/notebook.js        notebook, experiments, photos, samples, backups
js/example.js         optional example data
sw.js                 service worker (offline cache)
tests/                node:test unit tests
docs/DATA.md          data model and how to contribute
```

No build step and no runtime dependencies: plain HTML, CSS and JavaScript.

## Development

```bash
git clone https://github.com/BridgEnzo/BufferMaker.git
cd BufferMaker
npm test                 # Node ≥ 18, nothing to install
npx serve .              # or any static server
```

When releasing, bump the version in `package.json`, `sw.js`, `CITATION.cff` and the `?v=` addresses in `index.html`. A test checks that they match.

## Contributing

Recipes, reagents and **referenced** stability data are especially welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright © 2026 BridgEnzo.

BufferMaker is free software: you can redistribute it and/or modify it under the terms of the **GNU Affero General Public License**, version 3 or (at your option) any later version. See [LICENSE](LICENSE). In particular, if you modify it and let users interact with it over a network, you must offer them the source code of your version. It is provided **without any warranty**.

Version 1.0.0 was released under GPL-3.0-or-later; later versions are under AGPL-3.0-or-later. The bundled fonts derive from Barlow and are under the [SIL Open Font License](assets/fonts/LICENSE-Barlow.txt).

---

## 🇫🇷 Version française

**Le compagnon de paillasse pour vos tampons : livres de recettes, calculs détaillés, fiches sur le pH, stocks de solutions et cahier de labo. Libre, hors ligne, sur votre téléphone.**

**▶ Ouvrir l’application : <https://bridgenzo.github.io/BufferMaker/>**, puis *« Ajouter à l’écran d’accueil »*.

- **Paillasse** : vos solutions sur des étagères, avec leur niveau, leur lot et leur péremption. Recherche globale et minuteurs.
- **Livres** : 63 recettes en 9 livres, plus les vôtres. Chacune donne ses étapes, ses calculs avec leurs nombres, et des explications : pH, pièges, rôle des ingrédients, conservation. Les solutions mères utilisées sont déduites du stock.
- **Mode guidé** : une étape par écran, de gros boutons pour les mains gantées, lecture à voix haute en option.
- **Calculs** : dilution, gamme, pesée, conversions, mix de réactions, centrifugation, dosage UV et labo de titrage.
- **Fiches** : 14 tampons comparés, testeur d’incompatibilités, bons gestes, acides commerciaux, quiz, base de 72 réactifs.
- **Cahier** : une page par jour, remplie par vos préparations. Notes, mesures, photos, manips, signature de page. Rien ne s’efface : une correction garde l’ancienne version. Les échantillons sont rangés par lieu.

### À lire

BufferMaker est une aide au calcul. Les durées de conservation sont **indicatives** et les recettes sont des formulations courantes : comparez-les à vos protocoles, aux fiches techniques et aux fiches de sécurité, et vérifiez toujours le pH final. La signature d’une page signale les retouches ; ce n’est pas une signature électronique au sens légal.

Les données restent dans le navigateur. **Exportez régulièrement une sauvegarde** depuis les Réglages ; elle contient aussi les photos.

### Licence

Logiciel libre sous licence **GNU AGPL v3.0 ou ultérieure**, sans garantie. Si vous modifiez l’application et la proposez en ligne, vous devez donner accès au code de votre version. La version 1.0.0 était sous GPL-3.0-or-later.
