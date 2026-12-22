// Tests des calculs (node --test). Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/chem.js');

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≉ ${b}`);

test('Henderson–Hasselbalch : pH = pKa → 50/50', () => {
  const r = C.hhSplit(1, 6.86, 6.86);
  close(r.acidM, 0.5); close(r.baseM, 0.5);
});

test('Henderson–Hasselbalch : pH = pKa + 1 → base/acide = 10', () => {
  const r = C.hhSplit(1.1, 7.86, 6.86);
  close(r.baseM / r.acidM, 10); close(r.acidM + r.baseM, 1.1);
});

test('Pesée : 1 L de NaCl 1 M = 58,44 g', () => {
  const r = C.amountFor({ kind: 'solid', mw: 58.44 }, 1, 1000, 100);
  close(r.massMg, 58440);
});

test('Pesée : correction de pureté (98 %)', () => {
  const r = C.amountFor({ kind: 'solid', mw: 100 }, 0.1, 100, 98);
  close(r.massMg, 1000 / 0.98);
});

test('Liquide : acide acétique glacial, 10 mL à 1 M → 572,5 µL', () => {
  const r = C.amountFor({ kind: 'liquid', mw: 60.05, density: 1.049 }, 1, 10, 100);
  close(r.volumeUl, 600.5 / 1.049, 1e-9);
});

test('Liquide : HCl 37 % (ρ 1,19), 100 mL à 1 M → ≈ 8,28 mL', () => {
  const r = C.amountFor({ kind: 'liquid', mw: 36.46, density: 1.19, assay: 37 }, 1, 100, 100);
  close(r.volumeUl, 3646 / 0.37 / 1.19, 1e-9);
  assert.ok(r.volumeUl > 8200 && r.volumeUl < 8300);
});

test('Conversion d’unités vers mol/L', () => {
  close(C.toMolar(150, 'mM', 1), 0.15);
  close(C.toMolar(5, 'µM', 1), 5e-6);
  close(C.toMolar(58.44, 'g/L', 58.44), 1);
  close(C.toMolar(0.9, '%w/v', 58.44), 9 / 58.44);
  assert.throws(() => C.toMolar(1, 'ppm', 1));
});

test('Dilution C1V1 = C2V2', () => {
  close(C.dilutionVolume(1500, 750, 10), 5);
  assert.equal(C.dilutionVolume(0, 1, 1), Infinity);
});

test('Tube RMN 600 µL, tampon 5X, 10 % D₂O', () => {
  const t = C.tubeComposition({ volumeUl: 600, factor: 5, bufD2oPct: 0, tubeD2oPct: 10 });
  close(t.vBuf, 120); close(t.vD2o, 60); close(t.vSample, 420); close(t.finalD2oPct, 10);
});

test('Tube RMN : le D₂O du tampon est déduit du complément', () => {
  const t = C.tubeComposition({ volumeUl: 600, factor: 5, bufD2oPct: 50, tubeD2oPct: 10 });
  close(t.vD2oFromBuf, 60); close(t.vD2o, 0); close(t.vSample, 480); close(t.finalD2oPct, 10);
});

test('Durée de vie : profil × conservation', () => {
  const prof = { rt: 7, c4: 30, m20: null };
  assert.equal(C.shelfLifeDays(prof, 'c4'), 30);
  assert.equal(C.shelfLifeDays(prof, 'm20'), null);
  assert.equal(C.expiryFrom(0, 30), 30 * C.DAY_MS);
  assert.equal(C.expiryFrom(null, 30), null);
});

test('Péremption d’un mélange = la plus proche des dates connues', () => {
  assert.equal(C.earliest(500, null, 200, [300, undefined]), 200);
  assert.equal(C.earliest(null, undefined), null);
});

test('Statut de péremption', () => {
  const D = C.DAY_MS, t = 1000 * D;
  assert.equal(C.expiryStatus(null, t).state, 'none');
  assert.equal(C.expiryStatus(t - 1, t).state, 'expired');
  assert.equal(C.expiryStatus(t + 3 * D, t, 7).state, 'soon');
  assert.equal(C.expiryStatus(t + 30 * D, t, 7).state, 'ok');
  assert.equal(C.expiryStatus(t + 30 * D, t, 7).daysLeft, 30);
});
