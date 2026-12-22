# Contributing to BufferMaker

Thanks for your interest! Bug reports, product additions, stability data and code improvements are all welcome.

## Reporting a bug or a wrong calculation

Open an issue with:
- what you entered (product, concentration, volume, pH…),
- what the app displayed,
- what you expected, and how you computed it.

**Wrong-calculation reports are treated as top priority.**

## Adding products or stability data

1. Edit `js/products.js` (see [`docs/DATA.md`](docs/DATA.md) for every field).
2. Use the CAS number and molar mass of the **exact form** (anhydrous vs. hydrate).
3. **Cite a source** in the pull request (supplier datasheet, pharmacopoeia, article) for any stability value. Unreferenced values stay at conservative defaults.
4. Run `npm test`.

## Adding a recipe

Edit `js/recipes.js`: concentrations are given at 1X, and `use` (what it is for) is required. Every ingredient family needs a role in `js/knowledge.js`. Cite your source in the pull request. `npm test` checks products, units, roles and serious incompatibilities.

## Code

- No build step and no runtime dependencies: plain HTML, CSS and JavaScript (ES2020).
- Put calculations in `js/chem.js` as pure functions, **with a unit test** in `tests/`.
- Keep user data backward compatible: never rename product ids or stored fields without a migration in `ensureDb()` (`js/app.js`).
- The user interface is in French. Keep wording short; it is used at the bench on a phone.
- Bump the version (see *Development* in the README) and add an entry to `CHANGELOG.md` for user-visible changes.

## License

By contributing, you agree that your contributions are licensed under the AGPL-3.0-or-later.
