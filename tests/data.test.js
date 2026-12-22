// Intégrité de la base de produits. Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PRODUCTS, STABILITY, BUFFER_SYSTEMS, STORAGE, META_PROFILES } = require('../js/products.js');

/** Chiffre de contrôle CAS : somme pondérée des chiffres (de droite à gauche) mod 10. */
function casValid(cas) {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(cas);
  if (!m) return false;
  const digits = (m[1] + m[2]).split('').reverse().map(Number);
  return digits.reduce((s, d, i) => s + d * (i + 1), 0) % 10 === Number(m[3]);
}

test('identifiants de produits uniques', () => {
  const ids = PRODUCTS.map(p => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

for (const p of PRODUCTS) {
  test(`produit ${p.id} : données cohérentes`, () => {
    assert.ok(p.name && p.formula && p.family && p.group, 'champs requis');
    assert.ok(p.mw > 0 && p.mw < 2000, 'MW plausible');
    assert.ok(casValid(p.cas), `CAS invalide : ${p.cas}`);
    assert.ok(STABILITY[p.stab], `profil de stabilité inconnu : ${p.stab}`);
    assert.ok(['solid', 'liquid'].includes(p.kind));
    if (p.kind === 'liquid') assert.ok(p.density > 0.5 && p.density < 3, 'masse volumique requise');
    assert.ok(p.assay > 0 && p.assay <= 100);
  });
}

test('les formes d’une même famille ont des MW croissantes avec l’hydratation', () => {
  const nah = PRODUCTS.filter(p => p.family === 'na2hpo4').map(p => p.mw);
  assert.deepEqual([...nah].sort((a, b) => a - b), nah);
});

test('systèmes tampon : familles et profils existants, plage autour du pKa', () => {
  for (const s of Object.values(BUFFER_SYSTEMS)) {
    assert.ok(PRODUCTS.some(p => p.family === s.comp1), `${s.id}: comp1 ${s.comp1}`);
    if (s.comp2) assert.ok(PRODUCTS.some(p => p.family === s.comp2), `${s.id}: comp2 ${s.comp2}`);
    else assert.ok(s.titrant, `${s.id}: titrant requis sans comp2`);
    assert.ok(STABILITY[s.stab], `${s.id}: profil ${s.stab}`);
    assert.ok(s.rangeMin < s.pka + 1.01 && s.rangeMax > s.pka - 1.01 && s.rangeMin < s.rangeMax);
    assert.ok(s.defaultPh >= s.rangeMin && s.defaultPh <= s.rangeMax);
    if (s.mode === 'acid_base_salt') assert.ok(PRODUCTS.find(p => p.family === s.comp1).kind === 'liquid');
  }
});

test('profils de stabilité : durées positives ou null pour chaque conservation', () => {
  for (const [id, prof] of Object.entries(STABILITY)) {
    for (const { id: st } of STORAGE) {
      const v = prof[st];
      assert.ok(v === null || (Number.isInteger(v) && v > 0), `${id}.${st} = ${v}`);
    }
    assert.ok(prof.lbl);
  }
});

test('profils de métadonnées : clés uniques par profil', () => {
  for (const p of Object.values(META_PROFILES)) {
    const k = p.fields.map(f => f.k);
    assert.equal(new Set(k).size, k.length);
  }
});

test('contrôle CAS : détecte une erreur', () => {
  assert.ok(casValid('7647-14-5'));
  assert.ok(!casValid('7647-14-4'));
});
