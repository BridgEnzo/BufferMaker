/*
 * BufferMaker — calculs de chimie des solutions et de durée de vie.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Fonctions PURES, sans DOM ni état global : testées dans tests/chem.test.js.
 * Unités internes : mol/L (M), litres pour les calculs, mg / µL / mL pour l'affichage.
 */
(function (root) {
  'use strict';

  const DAY_MS = 864e5;

  /** Henderson–Hasselbalch : répartition acide / base conjuguée pour un pH donné. */
  function hhSplit(totalM, pH, pKa) {
    const ratio = Math.pow(10, pH - pKa);          // [base]/[acide]
    const acidM = totalM / (1 + ratio);
    return { acidM, baseM: totalM - acidM, ratio };
  }

  /** Charge négative moyenne d'un polyacide HnA (0 … n) à un pH donné. */
  function meanCharge(pH, pkas) {
    const h = Math.pow(10, -pH);
    let term = 1, sum = 1, charge = 0;
    pkas.forEach((pk, i) => { term *= Math.pow(10, -pk) / h; sum += term; charge += (i + 1) * term; });
    return charge / sum;
  }

  /** pKa à la température T (°C), linéaire autour de 25 °C. */
  function pkaAt(pka25, dPkaDT, tempC) { return pka25 + (dPkaDT || 0) * ((tempC == null ? 25 : tempC) - 25); }

  /**
   * Répartition acide / base pour un système tampon.
   * Monoacide : Henderson–Hasselbalch. Polyacide mélangé à son sel complet (ex. acide
   * citrique + citrate trisodique, sys.pkas) : bilan de charge sur toutes les formes.
   */
  function bufferSplit(sys, totalM, pH, tempC) {
    if (!sys.pkas) return hhSplit(totalM, pH, pkaAt(sys.pka, sys.dpka, tempC));
    const pkas = sys.pkas.map(p => pkaAt(p, sys.dpka, tempC));
    const free = totalM > 0 ? Math.pow(10, -pH) / totalM : 0;
    const x = clamp((meanCharge(pH, pkas) - free) / pkas.length, 0, 1);
    return { acidM: totalM * (1 - x), baseM: totalM * x, ratio: x / (1 - x) };
  }

  /**
   * pH d'un tampon après ajout d'acide ou de base forts.
   * cb : cations forts nets (mol/L) ajoutés à la forme entièrement protonée (négatif = excès d'acide).
   * Résout le bilan de charge [H⁺] + cb = [OH⁻] + C·z(pH) par dichotomie.
   */
  function solvePh(pkas, C, cb) {
    let lo = -1, hi = 15;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2, h = Math.pow(10, -m); if (h + cb - 1e-14 / h - C * meanCharge(m, pkas) > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /** Cations nets nécessaires pour amener le tampon à un pH (inverse de solvePh). */
  function cationsForPh(pkas, C, pH) { return Math.pow(10, pH - 14) - Math.pow(10, -pH) + C * meanCharge(pH, pkas); }
  /** Pouvoir tampon relatif au maximum d'un monoacide (1 à pH = pKa). */
  function bufferPower(pH, pKa) { const r = Math.pow(10, pH - pKa); return 4 * r / Math.pow(1 + r, 2); }
  /** Dilution en série : concentration de chaque tube et volumes à transférer. */
  function serialDilution(c0, factor, n, finalVol) {
    const transfer = finalVol / (factor - 1);
    return { transfer, diluent: finalVol, conc: Array.from({ length: n }, (_, i) => c0 / Math.pow(factor, i + 1)) };
  }
  /** Force centrifuge relative (× g) ; rayon en cm. */
  function rcf(rpm, radiusCm) { return 1.118e-5 * radiusCm * rpm * rpm; }
  function rpmFor(g, radiusCm) { return Math.sqrt(g / (1.118e-5 * radiusCm)); }

  /** pH à régler à `measC` pour obtenir `pH` à `useC`. */
  function phToSetAt(pH, dPkaDT, useC, measC) { return pH + (dPkaDT || 0) * (measC - useC); }

  /** Fraction d'azoture sous forme HN₃ (acide hydrazoïque, toxique et volatil). pKa ≈ 4,7. */
  function hn3Fraction(pH) { return 1 / (1 + Math.pow(10, pH - 4.7)); }

  /**
   * Convertit une concentration cible en mol/L.
   * unités : 'M', 'mM', 'µM', 'g/L', 'mg/mL', '%w/v' (g/100 mL)
   */
  function toMolar(value, unit, mw) {
    switch (unit) {
      case 'M': return value;
      case 'mM': return value / 1e3;
      case 'µM': return value / 1e6;
      case 'g/L':
      case 'mg/mL': return value / mw;
      case '%w/v': return (value * 10) / mw;
      default: throw new Error('Unité inconnue : ' + unit);
    }
  }

  /**
   * Quantité à prélever pour préparer V mL d'une solution à C mol/L.
   *   solide  → masse en mg, corrigée de la pureté (%)
   *   liquide → volume en µL, corrigé du titre massique (assay, %) et de la masse volumique
   */
  function amountFor(product, concM, volumeMl, purityPct) {
    const purity = (purityPct == null ? 100 : purityPct) / 100;
    if (!(purity > 0)) throw new Error('Pureté invalide');
    const mol = concM * (volumeMl / 1e3);
    const massMg = (mol * product.mw * 1e3) / purity;
    if (product.kind === 'liquid') {
      const assay = (product.assay || 100) / 100;
      const volUl = (massMg / 1e3) / assay / product.density * 1e3;
      return { kind: 'liquid', mol, massMg, volumeUl: volUl };
    }
    return { kind: 'solid', mol, massMg };
  }

  /**
   * Quantité d'un ingrédient de recette. Comme amountFor, avec en plus '%v/v' (liquides),
   * et sans passer par la masse molaire pour les unités massiques.
   */
  function ingredientAmount(product, conc, unit, volumeMl, purityPct) {
    if (unit === '%v/v') {
      if (product.kind !== 'liquid') throw new Error('% v/v réservé aux liquides');
      return { kind: 'liquid', volumeUl: conc / 100 * volumeMl * 1e3, massMg: conc / 100 * volumeMl * product.density * 1e3 };
    }
    return amountFor(product, toMolar(conc, unit, product.mw), volumeMl, purityPct);
  }

  /** Concentration en mol/L d'un ingrédient, '%v/v' compris. */
  function ingredientMolar(product, conc, unit) {
    return unit === '%v/v' ? (conc * 10 * product.density) / product.mw : toMolar(conc, unit, product.mw);
  }

  /** C1·V1 = C2·V2 → volume de solution mère (même unité que V2). */
  function dilutionVolume(stockConc, targetConc, finalVolume) {
    if (!(stockConc > 0)) return Infinity;
    return (targetConc / stockConc) * finalVolume;
  }

  /**
   * Composition d'un tube RMN : tampon nX, complément D₂O, échantillon.
   * Volumes en µL.
   */
  function tubeComposition({ volumeUl, factor, bufD2oPct = 0, tubeD2oPct = 10 }) {
    const V = volumeUl;
    const vBuf = V / factor;
    const bD = clamp(bufD2oPct, 0, 100), tD = clamp(tubeD2oPct, 0, 100);
    const vD2oFromBuf = vBuf * (bD / 100);
    const vD2o = Math.max(0, V * (tD / 100) - vD2oFromBuf);
    const vSample = Math.max(0, V - vBuf - vD2o);
    return { vBuf, vD2o, vD2oFromBuf, vSample, finalD2oPct: ((vD2oFromBuf + vD2o) / V) * 100 };
  }

  // ---------------------------------------------------------------------------
  // Durée de vie
  // ---------------------------------------------------------------------------

  /** Durée de vie (jours) d'un profil dans une condition ; null si déconseillé. */
  function shelfLifeDays(profile, storageId) {
    if (!profile) return null;
    const d = profile[storageId];
    return (typeof d === 'number' && d > 0) ? d : null;
  }

  /** Date de péremption (ms epoch) ou null si inconnue. */
  function expiryFrom(preparedAt, days) {
    if (preparedAt == null || days == null) return null;
    return preparedAt + days * DAY_MS;
  }

  /** La plus proche des dates de péremption connues (ignore null/undefined). */
  function earliest(...dates) {
    const v = dates.flat().filter(d => typeof d === 'number' && isFinite(d));
    return v.length ? Math.min(...v) : null;
  }

  /**
   * Statut d'une péremption à l'instant `now`.
   * 'none' (inconnue) · 'ok' · 'soon' (≤ warnDays) · 'expired'
   */
  function expiryStatus(expiresAt, now, warnDays = 7) {
    if (expiresAt == null) return { state: 'none', daysLeft: null };
    const daysLeft = Math.floor((expiresAt - now) / DAY_MS);
    if (expiresAt <= now) return { state: 'expired', daysLeft };
    return { state: daysLeft <= warnDays ? 'soon' : 'ok', daysLeft };
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  const BMChem = { solvePh, cationsForPh, bufferPower, serialDilution, rcf, rpmFor, DAY_MS, hhSplit, meanCharge, pkaAt, bufferSplit, phToSetAt, hn3Fraction, ingredientAmount, ingredientMolar, toMolar, amountFor, dilutionVolume, tubeComposition, shelfLifeDays, expiryFrom, earliest, expiryStatus, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = BMChem;
  else root.BMChem = BMChem;
})(typeof globalThis !== 'undefined' ? globalThis : this);
