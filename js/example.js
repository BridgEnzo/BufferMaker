/* BufferMaker — jeu de données d'exemple (chargé à la demande). AGPL-3.0-or-later. */
function loadExample() {
  if (db.solutions.length || db.samples.length || db.journal.length) { toast('L’exemple ne se charge que sur une paillasse vide'); return; }
  const D = 864e5, t = Date.now(), day = n => t - n * D, lot = (p, n, k) => { const d = new Date(day(n)); return `${p}-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-0${k}`; };
  const rec = (id, f, V, left, ago, xp, k) => { const r = recipeById(id); return { id: uid('sol_'), lot: lot('R', ago, k), recipeId: id, sig: recipeSig(r), factor: f, name: rcpTitle(r, f), conc: f, unit: 'X', composition: r.items.map(it => `${productById(it.p).name} ${fmtNum(it.c * f)} ${RCP_UNIT_LBL[it.u] || it.u}`).join(', '), ph: r.ph, vol_mL: left, init_mL: V, storage: 'c4', preparedAt: day(ago), expiresAt: t + xp * D, operator: 'E. M.' }; };
  const sol = (p, c, u, V, left, ago, xp, k) => { const pr = productById(p); return { id: uid('sol_'), lot: lot('S', ago, k), productId: p, name: `${pr.name} ${c} ${u}`, conc: c, unit: u, C_M: BMChem.toMolar(c, u, pr.mw), vol_mL: left, init_mL: V, amount: fmtMg(BMChem.amountFor(pr, BMChem.toMolar(c, u, pr.mw), V, 100).massMg), purity: 100, storage: 'c4', preparedAt: day(ago), expiresAt: t + xp * D, operator: 'E. M.' }; };
  db.solutions = [rec('pbs', 10, 1000, 720, 1, 88, 1), rec('ripa', 1, 100, 55, 6, 4, 1), rec('tae', 50, 500, 410, 12, 78, 1), sol('nacl', 5, 'M', 250, 160, 20, 300, 1), rec('nmr_prot', 1, 50, 22, 30, 60, 1), sol('dtt', 1, 'M', 10, 6, 9, -2, 1)];
  db.samples = [['s_ex1', null, 'Moût Merlot 2026', 'Stock', 380, 500, 'Congélateur -80°C'], ['s_ex2', 's_ex1', 'Moût Merlot · Aliq #1', 'RMN T0', 8.7, 10, 'Chambre froide 4°C'], ['s_ex3', 's_ex1', 'Moût Merlot · Aliq #2', 'RMN à 24h', 4, 10, 'Congélateur -20°C'], ['s_ex4', null, 'Lysozyme ¹⁵N', 'HSQC', .85, 1.2, 'Congélateur -80°C']].map(([id, parentId, name, experiment, vol_mL, init_mL, location]) => ({ id, parentId, name, experiment, vol_mL, init_mL, location, treatment: 'Brut', tubesMade: id === 's_ex2' ? 3 : 0 }));
  db.activeSampleId = 's_ex2';
  const put = (k, vol, ago, xp, p) => { Object.assign(db.stocks[k], { vol, lot: lot(p, ago, 1), preparedAt: day(ago), expiresAt: t + xp * D, content: k === 'd2o' ? null : plannedContent(k) }); };
  put('phos', 32, 15, 75, 'M'); put('dss', 9.2, 15, 165, 'REF'); put('nan3', 9.4, 15, 350, 'AZ'); put('d2o', 7.1, 40, 325, 'D'); put('b5x', 8.6, 3, 72, 'T5X');
  db.tubes = Array.from({ length: 13 }, (_, i) => ({ id: uid('t_'), code: `RMN-${lot('', i < 5 ? 0 : 2, 1).slice(1, 7)}-${pad(13 - i)}`, ts: day(i < 5 ? 0 : 2) - i * 9e5, sampleId: 's_ex2', sampleName: 'Moût Merlot · Aliq #1', meta: {}, factor: 5, buffer: 'Phosphate', finPhos: 150, finDss: 1, finNan3: 1, refStd: 'DSS', tubeVolUl: 600, bufLot: db.stocks.b5x.lot, bufExpiresAt: db.stocks.b5x.expiresAt, vMust: 420, vBuf: 120, vD2o: 60, d2oPct: 10, exp: ['noesy', 'cpmg', 'jres'][i % 3], ph: 7, note: '', position: String(13 - i), status: ['prep', 'prep', 'queue', 'queue', 'acq', 'acq', 'proc', 'proc', 'proc', 'proc', 'proc', 'proc', 'proc'][i], operator: 'E. M.', spectro: '600 MHz', tempK: 300 }));
  // Une manip complète, du tampon au gel.
  db.exps = [{ id: 'x_lyso', name: 'Purification lysozyme ¹⁵N', aim: 'Obtenir 5 mg à plus de 95 % de pureté pour le HSQC.', c: 1, start: day(6), end: null, concl: '' }, { id: 'x_merlot', name: 'Suivi maturité Merlot', aim: 'Comparer les moûts à T0 et 24 h en RMN.', c: 0, start: day(15), end: null, concl: '' }]; db.activeExp = 'x_lyso';
  const at = (ago, h, m) => { const d = new Date(day(ago)); d.setHours(h, m, 0, 0); return Math.min(d.getTime(), t - 6e4 * (60 - h * 2)); }, S = db.solutions;
  const j = (ago, h, m, type, text, o = {}) => ({ id: uid('j_'), ts: at(ago, h, m), type, text, sampleId: o.s || null, operator: 'E. M.', manual: !!o.man, ref: o.ref || null, ...(o.x ? { exp: o.x } : {}), ...(o.v ? { v: o.v } : {}), ...(o.m ? { m: o.m } : {}), ...(o.photos ? { photos: o.photos } : {}) });
  const sv = x => ({ s: 'bottle', n: solShort(x), ph: solPh(x) }), ms = (ago, h, n, v, u) => j(ago, h, 0, 'measure', `${n} : ${v}${u ? ` ${u}` : ''}`, { man: 1, x: 'x_lyso', m: { n, v, u, c: '' } });
  db.journal = [
    j(6, 9, 10, 'solution', `RIPA 1X préparé (lot ${S[1].lot}) : 100 mL\nTris, NaCl, Triton, désoxycholate, SDS`, { ref: S[1].id, v: sv(S[1]), x: 'x_lyso' }), ms(6, 10, 'DO600', '0.12'), ms(6, 12, 'DO600', '0.48'), ms(6, 14, 'DO600', '1.10'), ms(6, 16, 'DO600', '2.35'),
    j(3, 11, 0, 'buffer', `Tampon Phosphate 5X préparé (lot ${db.stocks.b5x.lot}) : 10 mL`, { v: { s: 'bottle', n: 'RMN 5X', ph: 7 }, x: 'x_merlot' }),
    j(1, 9, 20, 'solution', `PBS 10X préparé (lot ${S[0].lot}) : 1 L, pH visé 7.4\nNaCl 80.06 g · KCl 2.013 g · Na₂HPO₄ 14.196 g · KH₂PO₄ 2.450 g`, { ref: S[0].id, v: sv(S[0]), x: 'x_lyso' }), j(1, 10, 45, 'obs', 'Lysat un peu visqueux, 2 passages de sonication en plus.', { man: 1, x: 'x_lyso' }), j(1, 15, 30, 'issue', 'Pression montée à 4 bar au chargement. Débit réduit à 0,5 mL/min.', { man: 1, x: 'x_lyso' }),
    j(0, 9, 5, 'solution', `50 mL de PBS 10X (lot ${S[0].lot}) utilisés : dialyse (reste 720 mL)`, { ref: S[0].id, v: { s: 'falcon', n: 'PBS', ph: 7.4 }, x: 'x_lyso' }), ms(0, 9, 'A280', '0.66'),
    j(0, 10, 30, 'photo', 'Gel d’élution : bande nette à 14 kDa en E2 et E3.', { man: 1, x: 'x_lyso', photos: ['p_gel'] }), j(0, 11, 0, 'edit', 'Stock corrigé : DSS 9.4 mL → 9.2 mL'), j(0, 11, 1, 'status', `${db.tubes[4].code} : Passeur → Acquis`, { ref: db.tubes[4].id }), j(0, 11, 20, 'tube', `${db.tubes[0].code} préparé — Moût Merlot · Aliq #1\n420 µL échantillon + 120 µL tampon 5X + 60 µL D₂O`, { ref: db.tubes[0].id, s: 's_ex2', v: { s: 'tube', n: 'RMN', ph: 7 }, x: 'x_merlot' }), j(0, 11, 40, 'note', 'Demain : concentrer E2 + E3, passer en tampon RMN pH 6,5.', { man: 1, x: 'x_lyso' })
  ].sort((a, b) => b.ts - a.ts);
  Photos.put('p_gel', fakeGel()).then(() => paintPhotos(document)).catch(() => {});
  db.stamps = { pbs: { n: 4, last: day(1) }, ripa: { n: 2, last: day(6) }, tae: { n: 1, last: day(12) }, nmr_prot: { n: 1, last: day(30) } };
  Object.assign(db.settings, { project: 'Métabolomique', operator: 'E. M.' }); db.example = true;
  save(); refreshAll(); go('home');
}

/** Gel SDS-PAGE dessiné : une photo d'exemple sans image embarquée. */
function fakeGel() {
  const c = document.createElement('canvas'), w = c.width = 960, h = c.height = 720, g = c.getContext('2d'), bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#dfe3f3'); bg.addColorStop(1, '#c3cbe6'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const band = (l, y, k, t) => { const x = 60 + l * 108; g.save(); g.filter = 'blur(2.5px)'; g.globalAlpha = k; g.fillStyle = '#1d2a86'; g.beginPath(); g.ellipse(x + 40, y, 42, t || 8, 0, 0, 7); g.fill(); g.restore(); };
  [90, 150, 215, 290, 380, 480, 575].forEach(y => band(0, y, .75, 6)); let r = 5; const R = () => (r = r * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { band(1, 80 + i * 21, .25 + R() * .5, 5); if (i % 2) band(2, 80 + i * 21, .2 + R() * .4, 5); if (i % 6 === 0) band(3, 100 + i * 21, .2, 4); }
  [[1, .5], [4, .55], [5, .98], [6, .9], [7, .4]].forEach(([l, k]) => band(l, 560, k, 6 + k * 13));
  g.fillStyle = '#25306b'; g.font = '600 30px "BM Cond", sans-serif'; g.textAlign = 'center'; ['kDa', 'L', 'FT', 'W', 'E1', 'E2', 'E3', 'E4'].forEach((t, i) => g.fillText(t, 100 + i * 108, 48)); return c.toDataURL('image/jpeg', .85);
}
