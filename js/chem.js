/*
 * BufferMaker — calculs de chimie des solutions et de durée de vie.
 * Copyright (C) 2026 BridgEnzo — GPL-3.0-or-later (voir LICENSE).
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

  const BMChem = { DAY_MS, hhSplit, toMolar, amountFor, dilutionVolume, tubeComposition, shelfLifeDays, expiryFrom, earliest, expiryStatus, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = BMChem;
  else root.BMChem = BMChem;
})(typeof globalThis !== 'undefined' ? globalThis : this);
