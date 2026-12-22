// Tests v3 : titrage, dilutions, centrifugation, livres et fiches. Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/chem.js');
const { PRODUCTS, BUFFER_SYSTEMS } = require('../js/products.js');
const { RECIPES, BOOKS } = require('../js/recipes.js');
const K = require('../js/knowledge.js');
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ''} ${a} ≉ ${b}`);
test('titrage : eau pure et base forte', () => { near(C.solvePh([7], 0, 0), 7, 1e-6); near(C.solvePh([7], 0, 0.01), 12, 1e-6); near(C.solvePh([7], 0, -0.01), 2, 1e-3); });
test('titrage : demi-équivalence = pKa, et inverse', () => { near(C.solvePh([7.2], 0.1, 0.05), 7.2, 0.001); for (const p of [3, 5, 7, 9]) near(C.solvePh([2.97, 4.39, 5.73], 0.1, C.cationsForPh([2.97, 4.39, 5.73], 0.1, p)), p, 1e-6); });
test('titrage : acide acétique 0,1 M → pH ≈ 2,88', () => near(C.solvePh([4.76], 0.1, 0), 2.88, 0.01));
test('pouvoir tampon : max au pKa, 33 % à ± 1', () => { near(C.bufferPower(7, 7), 1, 1e-9); near(C.bufferPower(8, 7), 0.3306, 1e-3); });
test('dilution en série au 1/10 : 100 µL dans 900 µL', () => { const s = C.serialDilution(1000, 10, 3, 900); near(s.transfer, 100, 1e-9); assert.deepEqual(s.conc.map(Math.round), [100, 10, 1]); });
test('centrifugation : 13 000 rpm, r = 8 cm → ≈ 15 100 g, et inverse', () => { near(C.rcf(13000, 8), 15115, 5); near(C.rpmFor(C.rcf(9000, 7), 7), 9000, 1e-6); });
test('livres : chaque recette est rangée et expliquée', () => {
  const ids = new Set(BOOKS.map(b => b.id));
  for (const r of RECIPES) { assert.ok(ids.has(r.book), `${r.id}: livre ${r.book}`); assert.ok(r.use && r.use.length > 15, `${r.id}: usage`); assert.ok(r.sys ? BUFFER_SYSTEMS[r.sys] : r.items.length, r.id); }
  for (const b of BOOKS) if (b.id !== 'mine') assert.ok(RECIPES.some(r => r.book === b.id), b.id);
});
test('recettes : ingrédients expliqués, solides jamais en % v/v', () => {
  for (const r of RECIPES) for (const it of r.items) { const p = PRODUCTS.find(x => x.id === it.p); assert.ok(p, it.p); assert.ok(K.ROLES[p.family], `rôle manquant : ${p.family}`); if (it.u === '%v/v') assert.equal(p.kind, 'liquid', `${r.id} ${it.p}`); if (p.mix) assert.ok(['g/L', '%w/v'].includes(it.u)); }
});
test('recettes : aucune incompatibilité grave dans les livres', () => {
  for (const r of RECIPES) for (const w of K.conflicts(r.items.map(it => PRODUCTS.find(x => x.id === it.p).family), r.ph)) assert.ok(w.lvl < 3, `${r.id}: ${w.t}`);
});
test('fiches tampons : pKa dans la plage', () => { for (const b of K.BUFFERS) { assert.ok(b.lo < b.pka && b.hi > b.pka, b.n); if (b.sys) near(b.pka, BUFFER_SYSTEMS[b.sys].pkas ? b.pka : BUFFER_SYSTEMS[b.sys].pka, 0.001, b.n); } });
test('quiz : une bonne réponse valide', () => { for (const q of K.QUIZ) assert.ok(q.a.length >= 3 && q.ok < q.a.length && q.why); });
