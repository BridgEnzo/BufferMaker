// Tests v1.1 : polyacides, température, recettes, masses molaires. Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/chem.js');
const { PRODUCTS, BUFFER_SYSTEMS, STABILITY } = require('../js/products.js');
const { RECIPES } = require('../js/recipes.js');
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} ≉ ${b} (±${tol})`);

test('citrate : conforme à la table Sigma-Aldrich (0,1 M, pH 3,0–6,2)', () => {
  const table = { 3.0: 18, 3.4: 27, 3.8: 36.5, 4.2: 46, 4.6: 55.5, 5.0: 65, 5.4: 74.5, 5.8: 84, 6.2: 92 };
  for (const [pH, pct] of Object.entries(table)) near(C.bufferSplit(BUFFER_SYSTEMS.citrate, 0.1, +pH, 25).baseM * 1000, pct, 1.5, `pH ${pH}`);
});
test('phosphate : conforme à la table Sigma-Aldrich (0,1 M, pH 5,8–7,4)', () => {
  const table = { 5.8: 8, 6.4: 26.5, 6.8: 49, 7.0: 61, 7.4: 81 };
  for (const [pH, pct] of Object.entries(table)) near(C.bufferSplit(BUFFER_SYSTEMS.phosphate, 0.1, +pH, 25).baseM * 1000, pct, 4, `pH ${pH}`);
});
test('charge moyenne : monoacide = Henderson–Hasselbalch', () => near(C.meanCharge(7.86, [6.86]), 10 / 11, 1e-9));
test('Tris : pH 8,0 à 4 °C → régler 7,41 à 25 °C', () => near(C.phToSetAt(8, -0.028, 4, 25), 7.412, 1e-9));
test('azoture : 50 % HN₃ à pH 4,7, < 1 % à pH 7', () => { near(C.hn3Fraction(4.7), 0.5, 1e-9); assert.ok(C.hn3Fraction(7) < 0.01); });
test('PBS 1 L : masses usuelles', () => {
  const g = id => { const it = RECIPES.find(r => r.id === 'pbs').items.find(x => x.p === id); return C.ingredientAmount(PRODUCTS.find(p => p.id === id), it.c, it.u, 1000).massMg / 1000; };
  near(g('nacl'), 8.0, 0.02); near(g('kcl'), 0.2, 0.005); near(g('na2hpo4_anh'), 1.42, 0.005); near(g('kh2po4'), 0.245, 0.002);
});
test('% v/v : 0,1 % de Tween dans 1 L = 1 mL ; refusé pour un solide', () => {
  near(C.ingredientAmount({ kind: 'liquid', mw: 1, density: 1.1 }, 0.1, '%v/v', 1000).volumeUl, 1000, 1e-6);
  assert.throws(() => C.ingredientAmount({ kind: 'solid', mw: 1 }, 1, '%v/v', 1));
});
test('recettes : produits, profils et unités valides', () => {
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
  for (const r of RECIPES) {
    assert.ok(STABILITY[r.stab], r.id);
    for (const it of r.items) { const p = PRODUCTS.find(x => x.id === it.p); assert.ok(p, `${r.id}: ${it.p}`); assert.ok(C.ingredientMolar(p, it.c, it.u) > 0); }
  }
});

const AW = { H: 1.008, D: 2.014, Br: 79.904, B: 10.81, C: 12.011, N: 14.007, O: 15.999, Na: 22.990, Mg: 24.305, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, K: 39.098, Ca: 40.078 };
function massOf(formula) {
  return formula.split('·').reduce((tot, part) => {
    const [, n, body] = /^(\d*)(.*)$/.exec(part);
    let m = 0;
    body.replace(/([A-Z][a-z]?)(\d*)/g, (_, el, k) => { assert.ok(AW[el], el); m += AW[el] * (k ? +k : 1); return ''; });
    return tot + m * (n ? +n : 1);
  }, 0);
}
for (const p of PRODUCTS.filter(p => p.formula && !p.mix && !p.formula.includes(')n'))) {
  test(`masse molaire de ${p.id} cohérente avec ${p.formula}`, () => {
    const f = p.formula.replace('CH3COOH', 'C2H4O2').replace('CH3COONa', 'C2H3O2Na');
    near(p.mw, massOf(f), 0.06);
  });
}
