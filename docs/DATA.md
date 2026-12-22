# Data model

All reference data lives in [`js/products.js`](../js/products.js). It is plain data with no DOM access, loaded by the app (`window.BMData`) and by the tests (`require`).

## Products (`PRODUCTS`)

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Unique, stable identifier. **Never rename**: saved user data references it. |
| `family` | string | Groups hydrate/salt forms of the same compound (e.g. `na2hpo4`). Buffer systems refer to families. |
| `group` | string | Display group (`Tampons`, `Sels`, `Références RMN`…). |
| `name`, `formula` | string | Display name (Unicode subscripts allowed) and ASCII formula. |
| `cas` | string | CAS Registry Number of **this exact form** (the hydrate has its own CAS). Check digit is verified by the tests. |
| `mw` | number | Molar mass of the weighed form in g/mol, water of hydration included. |
| `kind` | `solid` \| `liquid` | Solids are weighed; liquids are pipetted. |
| `density` | number | g/mL at 20–25 °C (liquids only, required). |
| `assay` | number | Mass fraction of the commercial liquid in % (e.g. 37 for HCl 37 %). Default 100. |
| `stab` | string | Id of the stability-in-solution profile (see below). |
| `ghs` | string | Main GHS pictograms. Informative only; refer to the supplier SDS. |
| `note` | string | Optional practical note. |

Users can add their own products from the app. These are stored in `db.customProducts` and included in backups.

## Stability profiles (`STABILITY`)

Each profile gives a shelf life in **days** for every storage condition in `STORAGE`:

| Key | Condition |
|---|---|
| `rt` | room temperature, 20–25 °C |
| `c4` | refrigerated, 2–8 °C |
| `m20` | frozen, −20 °C |
| `m80` | frozen, −80 °C |

`null` means storage in that condition is **not recommended**. In that case the app refuses to record the preparation with that condition.

The shipped values are **indicative and conservative**, typical of laboratory practice. They are not a validated stability study. Users override them per profile, stored in `db.stabilityOverrides`.

### Expiry rules implemented in the app

1. `expiry = preparation date + shelfLife(profile, storage)`.
2. An *n*X working buffer expires no later than the earliest expiry among the stock solutions it was made from (buffer stock, reference compound, NaN₃, D₂O if used).
3. Adding fresh solution to a leftover in the same bottle keeps the **earliest** expiry. If the leftover had no known date, the mixture stays undated.
4. Dates can be corrected manually. Every change is logged in the notebook.

## Buffer systems (`BUFFER_SYSTEMS`)

| Field | Meaning |
|---|---|
| `pka`, `rangeMin`, `rangeMax`, `defaultPh` | Practical pKa at 25 °C and useful pH range. |
| `dpka`, `pkas` | Change in pKa per °C; list of pKa values for a polyprotic acid mixed with its full salt (citrate). |
| `mode` | `two_solids` (acid + conjugate base weighed), `acid_base_salt` (liquid acid + solid salt), `zwitterion_naoh` (acid form weighed, titrated with NaOH), `base_hcl` (base form weighed, titrated with HCl). |
| `comp1`, `comp2` | Product **families** for the acid and base components. |
| `titrant` | Display name of the titrant when there is no `comp2`. |
| `stab` | Stability profile of the prepared buffer. |

## Recipes (`js/recipes.js`)

Concentrations in `items` (`p` product id, `c` value, `u` unit) are given at 1X. `ph: null` means no adjustment. `maxX` is the highest reasonable concentration factor. `book`, `use` and `tips` are required for display; `late` adds an ingredient after the pH, `post` after sterilisation, `then` lists the final steps. `sys` recipes compute their items from a buffer system and the chosen pH. Ingredient roles and incompatibilities live in `js/knowledge.js`, keyed by product family.

## Bottle contents (`db.stocks[k].content`)

Set when a solution is prepared and used for every later calculation. Bottles saved by v1.0 receive the composition the app attributed to them at the time of the upgrade.

## Contributing data

When adding or correcting a product or a stability value, please include a **source** in the pull request: a supplier data sheet, a pharmacopoeia, or a peer-reviewed article. Run `npm test` before submitting. The tests check unique ids, CAS check digits, the presence of a density for liquids, and the consistency of buffer systems and profiles.
