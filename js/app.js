/*
 * BufferMaker — interface de paillasse (préparation de tampons, tubes RMN, échantillons,
 * inventaire des solutions, cahier de laboratoire).
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Dépend de js/products.js (BMData) et js/chem.js (BMChem), chargés avant ce fichier,
 * ainsi que de js/recipes.js (BMRecipes). L'onglet Recettes est dans js/recipes-ui.js.
 */
const { STORAGE, STABILITY, PRODUCTS, BUFFER_SYSTEMS, META_PROFILES } = window.BMData;
const STORE_KEY = "buffermaker_v1";
const LEGACY_KEYS = ["rmn_bench_v12", "rmn_bench_v11", "rmn_bench_v10"];

// ---------- Base de produits (intégrée + produits personnalisés) ----------
function allProducts() { return PRODUCTS.concat((typeof db !== "undefined" && db && db.customProducts) || []); }
function productById(id) { return allProducts().find(p => p.id === id) || null; }
function productsOfFamily(fam) { return allProducts().filter(p => p.family === fam); }
function stabProfile(id) {
  const base = STABILITY[id] || STABILITY.generic;
  const ov = (db && db.stabilityOverrides && db.stabilityOverrides[id]) || {};
  return { ...base, ...ov };
}
function storageLbl(id, short) { const s = STORAGE.find(x => x.id === id); return s ? (short ? s.short : s.lbl) : "—"; }
function refProduct() { return productById(db.motherCalc.refProductId) || productById("dss"); }
function refName() { const p = refProduct(); return p.id === "tsp_d4" ? "TSP-d₄" : (p.id === "dss" ? "DSS" : p.name); }

function defaultDb() {
  return {
    stocks: {
      // Flacons vides à l'installation : chaque lot est daté dès sa première préparation.
      phos: { name: "Phosphate", vol: 0, maxVol: 50.0, color: "#1c64d6" },
      dss:  { name: "DSS",       vol: 0, maxVol: 25.0, color: "#2b8a3e" },
      nan3: { name: "NaN₃",      vol: 0, maxVol: 25.0, color: "#d9480f" },
      b5x:  { name: "Tampon",    vol: 0, maxVol: 25.0, color: "#6741d9" },
      d2o:  { name: "D₂O",       vol: 0, maxVol: 10.0, color: "#0b7f95" }
    },
    samples: [],
    collapsedParents: {},
    activeSampleId: null,
    expFilter: 'ALL',
    bufferSystemId: 'phosphate',
    motherCalc: {
      vol_mL: 10, conc_M: 1.5, ph: 7.0, d2o_pct: 0, tempC: 25, titrantM: 1,
      comp1FormId: 'nah2po4_h2o', comp1Mw: 137.99,
      comp2FormId: 'na2hpo4_anh', comp2Mw: 141.96,
      dss_vol: 10, dss_mM: 100, dss_d2o_pct: 0,
      nan3_vol: 10, nan3_mM: 100, nan3_d2o_pct: 0,
      refProductId: 'dss',
      storage: { phos: 'c4', dss: 'c4', nan3: 'c4' }
    },
    params: { finPhos: 150, finDss: 1.0, finNan3: 1.0, factor: 5, bufD2oPct: 0, tubeD2oPct: 10, nmrExp: 'noesy', tubeVolUl: 600, bufStorage: 'c4' },
    selectedMother: 'phos',
    checked: {},
    tubes: [],
    journal: [],
    solutions: [],          // inventaire générique des solutions préparées (onglet Produits)
    customProducts: [],     // produits ajoutés par l'utilisateur
    stabilityOverrides: {}, // durées de vie personnalisées par profil
    settings: { operator: '', project: '', spectro: '', tempK: 300, lastExport: null, metaProfile: 'generic', warnDays: 7 }
  };
}

// Champs de lot / péremption portés par chaque flacon de stock.
// lot, preparedAt (ms), storage (rt|c4|m20|m80), expiresAt (ms|null), manualExpiry (bool)
const STOCK_STAB = { phos: null, dss: 'nmr_ref', nan3: 'azide', b5x: null, d2o: 'd2o' }; // null → dépend du système tampon
function stockStabId(k) {
  if (k === 'phos' || k === 'b5x') return getBufSys().stab;
  if (k === 'dss') { const p = refProduct(); return p ? p.stab : 'nmr_ref'; }
  return STOCK_STAB[k] || 'generic';
}

let db = defaultDb();
let _loadError = null;   // données illisibles mises de côté au démarrage
let _saveOk = true;      // faux dès qu'une écriture échoue (stockage plein ou bloqué)
let _rawStore = null;
try {
  const raw = _rawStore = localStorage.getItem(STORE_KEY) || LEGACY_KEYS.map(k => localStorage.getItem(k)).find(Boolean);
  if (raw) {
    const p = JSON.parse(raw);
    db = {
      ...defaultDb(),
      ...p,
      stocks: defaultDb().stocks,
      collapsedParents: p.collapsedParents || {},
      params: { ...defaultDb().params, ...(p.params || {}) },
      motherCalc: { ...defaultDb().motherCalc, ...(p.motherCalc || {}) }
    };
    if (p.stocks) {
      for (const k of Object.keys(db.stocks)) {
        if (p.stocks[k]) db.stocks[k] = { ...db.stocks[k], ...p.stocks[k], color: defaultDb().stocks[k].color };
      }
    }
    if (Array.isArray(p.samples)) {
      db.samples = p.samples.map(s => ({ experiment: '', ...s }));
    }
  }
} catch(e) {
  // Ne jamais écraser des données illisibles : on en garde une copie avant de repartir à vide.
  _loadError = `${STORE_KEY}_illisible_${Date.now()}`;
  try { if (_rawStore) localStorage.setItem(_loadError, _rawStore); } catch (e2) {}
  db = defaultDb();
}

if (!BUFFER_SYSTEMS[db.bufferSystemId]) db.bufferSystemId = 'phosphate';
ensureDb();

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); _saveOk = true; }
  catch(e) { _saveOk = false; }
  const b = document.getElementById('save-alert');
  if (b) b.style.display = _saveOk ? 'none' : 'block';
  return _saveOk;
}
function num(v, fb = 0) { const n = parseFloat(String(v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isNaN(n) ? fb : n; }
function getBufSys() { return BUFFER_SYSTEMS[db.bufferSystemId] || BUFFER_SYSTEMS.phosphate; }
function getActiveSample() {
  if (!db.samples.length) { db.activeSampleId = null; return null; }
  let s = db.samples.find(x => x.id === db.activeSampleId);
  if (!s) { s = db.samples[0]; db.activeSampleId = s.id; }
  return s;
}

// ---------- Helpers d'interface (présentation uniquement) ----------
function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch(e) {} }
function unitHtml(v) { return String(v).replace(/\s(µL|mL|mg|g|mM|M|tubes?)$/, ' <small>$1</small>'); }
const CHK_SVG = '<svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg>';
function stepsHtml(rows, rerender, btnId) {
  const done = rows.filter(r => db.checked[r.k]).length;
  const all = rows.length > 0 && done === rows.length;
  const btn = document.getElementById(btnId);
  if (btn) btn.classList.toggle('ready', all);
  const meta = `<div class="steps-meta ${all ? 'complete' : ''}"><span>${done}/${rows.length}</span><div class="steps-bar"><i style="width:${rows.length ? (done / rows.length) * 100 : 0}%"></i></div><span>${all ? 'Prêt ✓' : 'étapes'}</span></div>`;
  return meta + rows.map(r => `
    <div class="step ${db.checked[r.k] ? 'done' : ''}" style="--c:${r.color}" onclick="haptic(${db.checked[r.k] ? 6 : 14});db.checked['${r.k}']=!db.checked['${r.k}'];${rerender}()">
      <div class="step-left">
        <div class="chk">${CHK_SVG}</div>
        <div class="step-txt"><div class="step-name">${r.name}</div><div class="step-sub">${r.sub}</div></div>
      </div>
      <div class="step-val">${unitHtml(r.val)}</div>
    </div>
  `).join('');
}
function staticStep(name, sub, val, color) {
  return `<div class="step static" style="--c:${color}"><div class="step-left"><div class="step-txt"><div class="step-name">${name}</div><div class="step-sub">${sub}</div></div></div><div class="step-val">${unitHtml(val)}</div></div>`;
}
/** Volume lisible : µL sous 1 mL, mL au-delà. */
function fmtMl(v) { v = v || 0; return v > 0 && v < 1 ? `${+(v * 1000).toFixed(1)} µL` : `${+v.toFixed(2)} mL`; }
/** Confirmation intégrée (window.confirm est bloqué dans certaines applis installées). */
function askConfirm(title, lines, okLabel, onOk) {
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmBody').innerHTML = lines.map(l => `<li>${esc(l)}</li>`).join('');
  const ok = document.getElementById('confirmOk');
  ok.textContent = okLabel;
  ok.onclick = () => { closeModal('confirmModal'); onOk(); };
  document.getElementById('confirmModal').classList.add('open');
}
function showAlert(el, html) { el.style.display = html ? 'block' : 'none'; el.innerHTML = html || ''; }
function flashBtn(btn) { if (!btn) return; btn.classList.add('ok'); haptic([12, 40, 18]); setTimeout(() => btn.classList.remove('ok'), 1200); }

function toggleBlock(id, btn) {
  const el = document.getElementById(id);
  el.classList.toggle('open');
  if (btn) {
    const isOpen = el.classList.contains('open');
    btn.textContent = btn.textContent.replace(isOpen ? '▾' : '▴', isOpen ? '▴' : '▾');
  }
}

function closeModal(id) { document.getElementById(id).classList.remove('open'); }

/** Navigation avec pile de retour (bouton Retour de l'écran et du téléphone). */
const _stack = [];
function go(id, param) {
  const cur = window._view;
  if (cur && (cur.id !== id || cur.p !== param)) { _stack.push({ ...cur, y: window.scrollY }); if (_stack.length > 40) _stack.shift(); try { history.pushState({ bm: 1 }, ''); } catch (e) {} }
  if (['home', 'books', 'tools', 'know', 'journal'].includes(id) && cur && cur.id !== id) _stack.length = Math.min(_stack.length, 1);
  show(id, param); window.scrollTo(0, 0);
}
function back() { const v = _stack.pop() || { id: 'home' }; show(v.id, v.p); window.scrollTo(0, v.y || 0); }
window.addEventListener('popstate', () => {
  const m = [...document.querySelectorAll('.modal-bg.open')].pop();
  if (m) { closeModal(m.id); return; }
  if (document.getElementById('guide').classList.contains('open')) { Guide.close(); return; }
  if (_stack.length) back();
});
function show(id, param) {
  window._view = { id, p: param };
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + id));
  document.querySelectorAll('.nav button').forEach(b => { const on = b.dataset.views.split(' ').includes(id); b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  keepAwake(['tube', '5x', 'recipes', 'products', 'mothers'].includes(id));
  if (id === 'home') renderHome();
  if (id === 'tube') { renderSampleSelector(); calcTube(); }
  if (id === 'samples') renderSamplesPage();
  if (id === '5x') { updateLabels(); calc5X(); }
  if (id === 'mothers') renderMothers();
  if (id === 'recipes') renderRecipes();
  if (id === 'products') renderProducts();
  if (id === 'analyses') renderAnalyses();
  if (id === 'journal') renderJournal();
  if (id === 'exp') renderExp(param);
  if (id === 'settings') renderSettings();
  document.body.classList.toggle('writing', id === 'journal' || id === 'exp');
  renderPage(id, param);
  onView(id);
}

function updateTopCounter() {
  const total = db.samples.reduce((a, s) => a + (s.tubesMade || 0), 0);
  document.getElementById('top-counter').textContent = `${total} tube${total > 1 ? 's' : ''}`;
}

// ==================== 1. TUBE RMN ====================
function renderSampleSelector() {
  const sel = document.getElementById('tube-sample-select');
  const active = getActiveSample();
  if (!db.samples.length) {
    sel.innerHTML = `<option value="">Aucun échantillon disponible</option>`;
    document.getElementById('asb-vol-ml').textContent = `0.0 mL`;
    document.getElementById('asb-tags').innerHTML = `<span class="tag">Aucun échantillon</span>`;
    updateTopCounter();
    return;
  }
  sel.innerHTML = db.samples.map(s => {
    const expLabel = s.experiment ? ` [${s.experiment}]` : '';
    return `<option value="${s.id}" ${active && s.id === active.id ? 'selected' : ''}>${esc(s.name)}${esc(expLabel)}</option>`;
  }).join('');
  if (active) {
    document.getElementById('asb-vol-ml').textContent = fmtMl(active.vol_mL);
    const loc = active.location || 'Non précisé';
    const cls = loc.includes('-80') || loc.includes('-20') ? 'frozen' : (loc.includes('4°') ? 'cold' : '');
    const expTag = active.experiment ? `<span class="tag exp">${esc(active.experiment)}</span> ` : '';
    document.getElementById('asb-tags').innerHTML = `${expTag}<span class="tag ${cls}">${esc(loc)}</span> <span class="tag">${esc(active.treatment || 'Brut')}</span>${metaLine(active) ? ` <span class="tag vine">${esc(metaLine(active))}</span>` : ''}`;
  }
  updateTopCounter();
}

function selectSampleFromTube(id) {
  db.activeSampleId = id; db.checked = {}; save(); renderSampleSelector(); calcTube();
}

function calcTube() {
  const V = db.params.tubeVolUl || 600;
  const f = db.params.factor || 5;
  const bufD2oPct = BMChem.clamp(db.params.bufD2oPct || 0, 0, 100);
  const comp = BMChem.tubeComposition({ volumeUl: V, factor: f, bufD2oPct, tubeD2oPct: db.params.tubeD2oPct != null ? db.params.tubeD2oPct : 10 });
  const { vBuf, vD2o, vD2oFromBuf, finalD2oPct } = comp;
  const vMust = comp.vSample;
  const active = getActiveSample();
  const sys = getBufSys();

  drawTubeHero(comp, V, f);

  const mism = bottleMismatch();
  let warn = '';
  if (mism) warn = mism;
  else if (vMust <= 0) warn = `Facteur ${f}X trop faible.`;
  else if (active && vMust > active.vol_mL * 1000) warn = `Échantillon insuffisant (reste ${fmtMl(active.vol_mL)}).`;
  else if (stockStatus('b5x').state === 'expired') warn = `Tampon ${f}X périmé (${fmtDate(stockExpiry('b5x'))}) — préparer un nouveau lot.`;
  else if (vD2o > 0.05 && stockStatus('d2o').state === 'expired') warn = `D₂O périmé (${fmtDate(stockExpiry('d2o'))}) — ouvrir un nouveau flacon.`;
  else if (finalD2oPct > (db.params.tubeD2oPct != null ? db.params.tubeD2oPct : 10) + 0.05) warn = `Le tampon apporte déjà ${finalD2oPct.toFixed(1)} % de D₂O, plus que les ${db.params.tubeD2oPct} % visés.`;
  const wEl = document.getElementById('tube-warn');
  showAlert(wEl, warn ? esc(warn) + (mism ? '<button class="alert-btn" onclick="applyBottleToTube()">Reprendre les valeurs du flacon</button>' : '') : '');

  const bufSub = bufD2oPct > 0
    ? `Contient ${bufD2oPct}% D₂O (${vD2oFromBuf.toFixed(0)} µL) · Stock ${(db.stocks.b5x.vol || 0).toFixed(1)} mL${stockXpSub('b5x')}`
    : `Stock ${(db.stocks.b5x.vol || 0).toFixed(1)} mL${stockXpSub('b5x')}`;

  const rows = [
    { k: 't5x',  name: `Tampon ${sys.shortName} ${f}X${bufD2oPct > 0 ? ` (${bufD2oPct}% D₂O)` : ''}`, sub: bufSub, val: `${vBuf.toFixed(1)} µL`, color: 'var(--buf)' },
    { k: 'tsmp', name: active ? esc(active.name) : 'Échantillon', sub: active && active.experiment ? esc(active.experiment) : 'Échantillon pur', val: `${vMust.toFixed(1)} µL`, color: 'var(--must)' }
  ];
  if (vD2o > 0.05) {
    rows.push({ k: 'td2o', name: 'D₂O 99.9%', sub: `Complément (${finalD2oPct.toFixed(1)}% final) · Stock ${(db.stocks.d2o.vol || 0).toFixed(1)} mL${stockXpSub('d2o')}`, val: `${vD2o.toFixed(1)} µL`, color: 'var(--d2o)' });
  }

  window._tubeRows = rows;
  document.getElementById('tube-steps').innerHTML = stepsHtml(rows, 'calcTube', 'btn-tube-done');

  window._tube = { V, f, sys, vBuf, vMust, vD2o, vD2oFromBuf, bufD2oPct, finalD2oPct };
}

/** Écart entre les réglages et ce que contient réellement le flacon de tampon nX ('' si cohérent). */
function bottleMismatch() {
  const s = db.stocks.b5x, c = s.content;
  if (!c || !((s.vol || 0) > 0)) return '';
  const f = db.params.factor, off = (a, b) => Math.abs(a - b) > 0.01 * Math.max(a, b, 0.01);
  const has = `Le flacon contient ${contentLabel('b5x')}`;
  if (c.systemId !== db.bufferSystemId) return `${has}, pas du ${getBufSys().shortName}.`;
  if (off(db.params.finPhos * f, c.phos_mM)) return `${has} : vos réglages demandent ${+(db.params.finPhos * f).toFixed(1)} mM.`;
  if (off(db.params.finDss * f, c.dss_mM) || off(db.params.finNan3 * f, c.nan3_mM)) return `${has} avec ${c.ref} ${c.dss_mM} mM et NaN₃ ${c.nan3_mM} mM : réglages différents.`;
  if (off(db.params.bufD2oPct || 0, c.d2oPct || 0)) return `${has} : le taux de D₂O du tampon ne correspond pas.`;
  return '';
}
function applyBottleToTube() {
  const c = db.stocks.b5x.content;
  if (!c) return;
  const r = v => +v.toFixed(4);
  if (BUFFER_SYSTEMS[c.systemId] && c.systemId !== db.bufferSystemId) setBufferSystemPlan(c.systemId, c.ph);
  Object.assign(db.params, { factor: c.factor, finPhos: r(c.phos_mM / c.factor), finDss: r(c.dss_mM / c.factor), finNan3: r(c.nan3_mM / c.factor), bufD2oPct: c.d2oPct || 0 });
  if (c.refId && productById(c.refId)) db.motherCalc.refProductId = c.refId;
  db.checked = {}; haptic(12);
  save(); syncInputsFromDb(); updateLabels(); calcTube(); calc5X();
  toast('Réglages alignés sur le flacon');
}
/** Vérifie avant de valider ; ce qui est impossible bloque, ce qui est douteux se confirme et se note au cahier. */
function finishTube() {
  calcTube();
  const t = window._tube, active = getActiveSample();
  const stop = !active ? 'Créez d’abord un échantillon' : bottleMismatch() ? 'Réglages différents du flacon de tampon' : t.vMust <= 0 ? 'Plus de place pour l’échantillon : augmentez le facteur' : '';
  if (stop) { toast(stop); return; }
  const pb = [];
  if (t.vMust / 1000 > active.vol_mL + 1e-6) pb.push(`Échantillon : il faut ${fmtMl(t.vMust / 1000)}, reste ${fmtMl(active.vol_mL)}`);
  pb.push(...stockProblems([['b5x', t.vBuf / 1000], ['d2o', t.vD2o / 1000]]));
  if (pb.length) askConfirm('Enregistrer malgré tout ?', pb, 'Enregistrer ce tube', () => commitTube(pb));
  else commitTube([]);
}
/** Problèmes de stock (manque, péremption) pour une liste [flacon, volume mL]. */
function stockProblems(needs) {
  const out = [];
  needs.forEach(([k, v]) => {
    if (!(v > 0.00005)) return;
    const have = db.stocks[k].vol || 0;
    if (v > have * 1.005 + 1e-6) out.push(`${stockName(k)} : il faut ${fmtMl(v)}, reste ${fmtMl(have)}`);
    if (have > 0 && stockStatus(k).state === 'expired') out.push(`${stockName(k)} périmé depuis le ${fmtDate(stockExpiry(k))}`);
  });
  return out;
}
function problemNote(pb) { return pb.length ? `\n⚠ Validé malgré : ${pb.join(' ; ')}` : ''; }
function takeStock(k, mL) { const s = db.stocks[k]; s.vol = Math.max(0, +((s.vol || 0) - mL).toFixed(4)); }

function commitTube(problems) {
  const snap = JSON.stringify(db);
  const f = db.params.factor || 5;
  const vBuf_mL = ((db.params.tubeVolUl || 600) / f) / 1000;
  const vMust_mL = window._tube ? window._tube.vMust / 1000 : 0.42;
  const vD2o_mL = window._tube ? window._tube.vD2o / 1000 : 0.06;
  const active = getActiveSample();
  if (active) {
    active.vol_mL = Math.max(0, +(active.vol_mL - vMust_mL).toFixed(4));
    active.tubesMade = (active.tubesMade || 0) + 1;
  }
  takeStock('b5x', vBuf_mL);
  takeStock('d2o', vD2o_mL);
  const rec = createTubeRecord(active, f, problemNote(problems));
  db.checked = {};
  save(); renderSampleSelector(); calcTube();
  const btn = document.getElementById('btn-tube-done');
  btn.textContent = `✓ Tube #${active ? active.tubesMade : ''} enregistré`;
  flashBtn(btn);
  toast(`${rec.code} enregistré`, () => restoreSnapshot(snap, 'Tube annulé, volumes restaurés'));
  setTimeout(() => btn.textContent = "Valider ce tube RMN", 1200);
}

// ==================== 2. ÉCHANTILLONS ====================
function addNewSample() {
  const name = document.getElementById('new-smp-name').value.trim() || `Échantillon ${db.samples.length + 1}`;
  const vol = Math.max(0, num(document.getElementById('new-smp-vol').value, 500));
  const experiment = document.getElementById('new-smp-exp').value.trim();
  const location = document.getElementById('new-smp-loc').value.trim() || 'Congélateur -80°C';
  const treatment = document.getElementById('new-smp-treat').value.trim() || 'Brut';
  const id = 's_' + Date.now();
  const meta = readMeta('new-smp');
  db.samples.unshift({ id, parentId: null, name, experiment, vol_mL: vol, init_mL: vol, location, treatment, tubesMade: 0, ...meta });
  metaFields().forEach(({ k }) => { const el = document.getElementById(`new-smp-${k}`); if (el) el.value = ''; });
  logEvent('sample', `Échantillon créé : ${name} — ${vol} mL${metaLine(meta) ? ` · ${metaLine(meta)}` : ''} · ${location}`, id);
  db.activeSampleId = id;
  document.getElementById('new-smp-name').value = '';
  document.getElementById('new-smp-exp').value = '';
  closeModal('newSampleModal');
  save(); renderSamplesPage();
}

function openAliquotModal(id) {
  const p = db.samples.find(x => x.id === id);
  if (!p) return;
  window._aliqParentId = id;
  document.getElementById('aliqTitle').textContent = `Aliquoter ${p.name}`;
  document.getElementById('aliq-vol').value = Math.min(50, +(p.vol_mL / 2).toFixed(1)) || 10;
  document.getElementById('aliq-qty').value = '1';
  document.getElementById('aliq-exp').value = p.experiment || '';
  document.getElementById('aliq-loc').value = '';
  document.getElementById('aliq-treat').value = p.treatment || 'Brut';
  updateAliqPreview();
  document.getElementById('aliquotModal').classList.add('open');
}

function updateAliqPreview() {
  const p = db.samples.find(x => x.id === window._aliqParentId);
  if (!p) return;
  const vol = Math.max(0, num(document.getElementById('aliq-vol').value, 0));
  const qty = Math.max(1, parseInt(document.getElementById('aliq-qty').value, 10) || 1);
  const tot = vol * qty;
  document.getElementById('aliq-preview').textContent = `Prélèvement : ${fmtMl(tot)} / ${fmtMl(p.vol_mL)}`;
  const w = document.getElementById('aliq-warn');
  if (tot > p.vol_mL + 0.001) { w.style.display = 'block'; w.textContent = 'Volume insuffisant.'; }
  else w.style.display = 'none';
}

function confirmAliquot() {
  const p = db.samples.find(x => x.id === window._aliqParentId);
  if (!p) return;
  const vol = num(document.getElementById('aliq-vol').value, 0);
  if (!(vol > 0)) { toast('Volume par aliquote requis'); return; }
  const qty = Math.max(1, parseInt(document.getElementById('aliq-qty').value, 10) || 1);
  if (vol * qty > p.vol_mL + 0.001) { toast('Volume insuffisant'); return; }
  const exp = document.getElementById('aliq-exp').value.trim();
  const loc = document.getElementById('aliq-loc').value.trim() || p.location;
  const treat = document.getElementById('aliq-treat').value.trim() || p.treatment;
  p.vol_mL = Math.max(0, +(p.vol_mL - vol * qty).toFixed(3));
  const rootId = p.parentId && db.samples.some(x => x.id === p.parentId) ? p.parentId : p.id;
  const idx = db.samples.findIndex(x => x.id === rootId);
  const baseCount = db.samples.filter(x => x.parentId === rootId).length;
  db.collapsedParents[rootId] = false;
  for (let i = 0; i < qty; i++) {
    const newId = 's_' + Date.now() + '_' + i;
    db.samples.splice(idx + 1 + i, 0, {
      id: newId, parentId: rootId, name: `${p.name} · Aliq #${baseCount + i + 1}`,
      experiment: exp, vol_mL: vol, init_mL: vol, location: loc, treatment: treat, tubesMade: 0, ...pickMeta(p)
    });
    db.activeSampleId = newId;
  }
  logEvent('aliquot', `${qty} aliquote${qty > 1 ? 's' : ''} de ${vol} mL prélevée${qty > 1 ? 's' : ''} sur ${p.name} → ${loc}${exp ? ` [${exp}]` : ''} (reste ${fmtMl(p.vol_mL)})`, p.id);
  save(); closeModal('aliquotModal'); renderSamplesPage();
}

function openEditSampleModal(id) {
  const s = db.samples.find(x => x.id === id);
  if (!s) return;
  document.getElementById('edit-smp-id').value = s.id;
  document.getElementById('edit-smp-name').value = s.name;
  document.getElementById('edit-smp-vol').value = s.vol_mL;
  document.getElementById('edit-smp-cap').value = s.init_mL || s.vol_mL;
  document.getElementById('edit-smp-exp').value = s.experiment || '';
  document.getElementById('edit-smp-loc').value = s.location || '';
  document.getElementById('edit-smp-treat').value = s.treatment || '';
  renderMetaForm('edit-smp');
  fillMeta('edit-smp', s);
  renderSampleHistory(s.id);
  document.getElementById('editSampleModal').classList.add('open');
}

function saveSampleEdit() {
  const s = db.samples.find(x => x.id === document.getElementById('edit-smp-id').value);
  if (!s) return;
  const oldCap = s.init_mL || s.vol_mL;
  s.name = document.getElementById('edit-smp-name').value.trim() || s.name;
  s.vol_mL = Math.max(0, num(document.getElementById('edit-smp-vol').value, s.vol_mL));
  const rawCap = num(document.getElementById('edit-smp-cap').value, oldCap);
  s.init_mL = Math.max(s.vol_mL, rawCap);
  s.experiment = document.getElementById('edit-smp-exp').value.trim();
  s.location = document.getElementById('edit-smp-loc').value.trim();
  s.treatment = document.getElementById('edit-smp-treat').value.trim();
  Object.assign(s, readMeta('edit-smp'));
  logEvent('edit', `Échantillon modifié : ${s.name} — ${s.vol_mL} mL${metaLine(s) ? ` · ${metaLine(s)}` : ''}`, s.id);
  save(); closeModal('editSampleModal'); renderSamplesPage(); renderHome();
}

function openDeleteSampleModal(id) {
  const s = db.samples.find(x => x.id === id);
  if (!s) return;
  window._deleteSampleId = id;
  const children = db.samples.filter(c => c.parentId === id).length;
  document.getElementById('del-smp-msg').textContent = children > 0
    ? `Supprimer « ${s.name} » (${s.vol_mL.toFixed(1)} mL) ? Ses ${children} aliquote(s) resteront conservées.`
    : `Supprimer définitivement « ${s.name} » (${s.vol_mL.toFixed(1)} mL) ?`;
  document.getElementById('deleteSampleModal').classList.add('open');
}

function confirmDeleteSample() {
  const id = window._deleteSampleId;
  if (!id) return;
  const delS = db.samples.find(x => x.id === id);
  if (delS) logEvent('delete', `Échantillon supprimé : ${delS.name} (${delS.vol_mL.toFixed(1)} mL)`, null);
  db.samples.forEach(c => { if (c.parentId === id) c.parentId = null; });
  db.samples = db.samples.filter(x => x.id !== id);
  if (db.activeSampleId === id) {
    db.activeSampleId = db.samples.length ? db.samples[0].id : null;
  }
  save(); closeModal('deleteSampleModal'); renderSamplesPage(); renderSampleSelector(); calcTube();
}

// ==================== 3. TAMPON ====================
function updateLabels() {
  const f = db.params.factor;
  const sys = getBufSys();
  const d2oTxt = (db.params.bufD2oPct || 0) > 0 ? ` · ${db.params.bufD2oPct}% D₂O` : '';
  document.getElementById('lbl-tube-buf-in').textContent = `${sys.shortName} final (mM)`;
  document.getElementById('buf-card-title').textContent = `${sys.shortName} ${f}X${d2oTxt}`;
  document.getElementById('lbl-b-phos').textContent = `${sys.shortName} ${f}X`;
  document.getElementById('lbl-b-dss').textContent = `${refName()} ${f}X`;
  document.getElementById('lbl-fin-dss').textContent = `${refName()} final (mM)`;
  document.getElementById('lbl-b-nan3').textContent = `NaN₃ ${f}X`;
  document.getElementById('in-lbl-phos').textContent = `${sys.shortName} (mM)`;
  document.getElementById('in-lbl-dss').textContent = `${refName()} (mM)`;
  document.getElementById('in-lbl-nan3').textContent = `NaN₃ (mM)`;
  document.querySelectorAll('#factorPills button').forEach(b => b.classList.toggle('active', parseInt(b.textContent) === f));
}

function syncFromTube() {
  db.params.finPhos = num(document.getElementById('finPhos').value, 150);
  db.params.finDss = num(document.getElementById('finDss').value, 1);
  db.params.finNan3 = num(document.getElementById('finNan3').value, 1);
  db.params.tubeD2oPct = Math.max(0, Math.min(100, num(document.getElementById('tubeD2oPctIn').value, 10)));
  const f = Math.max(1, num(document.getElementById('bufFactor').value, 5));
  db.params.factor = f;
  document.getElementById('stockPhosIn').value = +(db.params.finPhos * f).toFixed(2);
  document.getElementById('stockDssIn').value = +(db.params.finDss * f).toFixed(2);
  document.getElementById('stockNan3In').value = +(db.params.finNan3 * f).toFixed(2);
  save(); updateLabels(); calcTube(); calc5X();
}

function setTubeVol(raw) {
  const v = num(raw, NaN);
  if (!(v >= 50 && v <= 5000)) { document.getElementById('tubeVolIn').value = db.params.tubeVolUl; toast('Volume de tube entre 50 et 5000 µL'); return; }
  db.params.tubeVolUl = v; db.checked = {};
  save(); calcTube(); renderMothers();
}

function setFactor(f) {
  haptic();
  db.params.factor = f;
  document.getElementById('bufFactor').value = f;
  document.getElementById('stockPhosIn').value = +(db.params.finPhos * f).toFixed(2);
  document.getElementById('stockDssIn').value = +(db.params.finDss * f).toFixed(2);
  document.getElementById('stockNan3In').value = +(db.params.finNan3 * f).toFixed(2);
  save(); updateLabels(); calcTube(); calc5X();
}

function syncFromBufConc() {
  const f = db.params.factor || 5;
  db.params.finPhos = +(num(document.getElementById('stockPhosIn').value, 750) / f).toFixed(2);
  db.params.finDss = +(num(document.getElementById('stockDssIn').value, 5) / f).toFixed(3);
  db.params.finNan3 = +(num(document.getElementById('stockNan3In').value, 5) / f).toFixed(3);
  const d2oEl = document.getElementById('bufD2oPctIn');
  if (d2oEl) db.params.bufD2oPct = Math.max(0, Math.min(100, num(d2oEl.value, 0)));
  document.getElementById('finPhos').value = db.params.finPhos;
  document.getElementById('finDss').value = db.params.finDss;
  document.getElementById('finNan3').value = db.params.finNan3;
  save(); updateLabels(); calcTube(); calc5X();
}

function calc5X() {
  const f = db.params.factor || 5;
  const V_mL = num(document.getElementById('vol5x').value, 10);
  const sys = getBufSys();
  // Concentrations réellement en flacon (et non les champs de la prochaine préparation).
  const cP = contentOf('phos'), cD = contentOf('dss'), cN = contentOf('nan3');
  const mother_mM = cP.conc_mM;
  const bufD2oPct = Math.max(0, Math.min(100, db.params.bufD2oPct || 0));
  document.getElementById('stock5xDirect').value = (db.stocks.b5x.vol || 0).toFixed(1);

  const sPhos = +(db.params.finPhos * f).toFixed(2);
  const sDss = +(db.params.finDss * f).toFixed(2);
  const sNan3 = +(db.params.finNan3 * f).toFixed(2);

  document.getElementById('val-b-phos').textContent = `${sPhos} mM`;
  document.getElementById('val-b-dss').textContent = `${sDss} mM`;
  document.getElementById('val-b-nan3').textContent = `${sNan3} mM`;
  document.getElementById('val-b-stock').textContent = `${(db.stocks.b5x.vol || 0).toFixed(1)} mL`;

  const vPhos = (sPhos / mother_mM) * V_mL;
  const vDss = (sDss / cD.conc_mM) * V_mL;
  const vNan3 = (sNan3 / cN.conc_mM) * V_mL;
  const vD2o = (bufD2oPct / 100) * V_mL;
  const vH2o = V_mL - (vPhos + vDss + vNan3 + vD2o);

  const wEl = document.getElementById('buf-warn');
  const block = cP.systemId !== sys.id ? `Le flacon mère contient du ${BUFFER_SYSTEMS[cP.systemId].shortName}, pas du ${sys.shortName}. Videz-le dans Réactifs ou changez de système.`
    : cD.refId !== refProduct().id && vDss > 0 ? `Le flacon de référence contient ${cD.name}, pas ${refName()}.` : '';
  if (block) showAlert(wEl, esc(block));
  else if (vH2o < -0.001) {
    wEl.style.display = 'block';
    const maxD2oPct = Math.max(0, ((V_mL - (vPhos + vDss + vNan3)) / V_mL) * 100);
    wEl.textContent = `Volume (${(vPhos+vDss+vNan3+vD2o).toFixed(2)} mL) > ${V_mL} mL (max ${maxD2oPct.toFixed(0)}% D₂O avec ces solutions mères).`;
  } else wEl.style.display = 'none';

  // Péremption du futur lot : durée de vie propre du tampon, plafonnée par celles des mères utilisées.
  const ingr = [['phos', vPhos], ['dss', vDss], ['nan3', vNan3], ['d2o', vD2o]].filter(x => x[1] > 0.0001).map(x => x[0]);
  const ownXp = BMChem.expiryFrom(now(), BMChem.shelfLifeDays(stabProfile(sys.stab), db.params.bufStorage));
  const xpPlanned = ownXp == null ? null : BMChem.earliest(ownXp, ingr.map(stockExpiry));
  const expiredIngr = ingr.filter(k => stockStatus(k).state === 'expired');
  const unknownIngr = ingr.filter(k => stockExpiry(k) == null);
  if (expiredIngr.length && wEl.style.display === 'none') {
    wEl.style.display = 'block';
    wEl.textContent = `Solution(s) mère(s) périmée(s) : ${expiredIngr.map(stockName).join(', ')}.`;
  }
  const bs = document.getElementById('buf-storage');
  if (bs) bs.innerHTML = storageOpts(db.params.bufStorage);
  const xpEl = document.getElementById('buf-xp-preview');
  if (xpEl) {
    const limiting = xpPlanned != null && ownXp != null && xpPlanned < ownXp ? ingr.find(k => stockExpiry(k) === xpPlanned) : null;
    xpEl.innerHTML = ownXp == null
      ? `<span class="xp expired">Conservation déconseillée</span>`
      : `${fmtDate(xpPlanned)}${limiting ? `<small>limité par ${esc(stockName(limiting))}</small>` : ''}${unknownIngr.length ? `<small>⚠ date inconnue : ${unknownIngr.map(stockName).map(esc).join(', ')}</small>` : ''}`;
  }

  const az = document.getElementById('buf-azide');
  if (az) az.innerHTML = vNan3 > 0 ? azideHtml(cP.ph) : '';
  const fmt = mL => mL < 1 ? `${(mL * 1000).toFixed(mL < 0.1 ? 1 : 0)} µL` : `${mL.toFixed(2)} mL`;
  const rows = [
    { k: 'm_phos', name: `${BUFFER_SYSTEMS[cP.systemId].shortName} ${+(cP.conc_mM / 1000).toFixed(4)} M`, sub: `Stock ${(db.stocks.phos.vol || 0).toFixed(1)} mL${stockXpSub('phos')}`, val: fmt(vPhos), color: 'var(--phos)' },
    { k: 'm_dss',  name: `${esc(cD.name)} ${cD.conc_mM} mM`, sub: `Stock ${(db.stocks.dss.vol || 0).toFixed(1)} mL${stockXpSub('dss')}`, val: fmt(vDss), color: 'var(--dss)' },
    { k: 'm_nan3', name: `NaN₃ ${cN.conc_mM} mM`, sub: `Stock ${(db.stocks.nan3.vol || 0).toFixed(1)} mL${stockXpSub('nan3')}`, val: fmt(vNan3), color: 'var(--nan3)' }
  ].filter(r => ({ m_dss: vDss, m_nan3: vNan3 }[r.k] !== 0));
  if (vD2o > 0.0001) {
    rows.push({ k: 'm_d2o', name: `D₂O 99.9% (${bufD2oPct}%)`, sub: `Stock ${(db.stocks.d2o.vol || 0).toFixed(1)} mL${stockXpSub('d2o')}`, val: fmt(vD2o), color: 'var(--d2o)' });
  }
  if (vH2o > 0.001 || vD2o === 0) {
    rows.push({ k: 'm_h2o', name: 'H₂O Milli-Q', sub: 'Complément q.s.p.', val: fmt(Math.max(0, vH2o)), color: 'var(--water)' });
  }

  window._5xRows = rows;
  document.getElementById('steps-5x').innerHTML = stepsHtml(rows, 'calc5X', 'btn-5x-done');

  draw5xHero(cP, sPhos, V_mL, f);
  window._5x = { f, sys, mother_mM, V_mL, sPhos, sDss, sNan3, bufD2oPct, vPhos, vDss, vNan3, vD2o, vH2o, ingr, xpPlanned, ownXp, block, ph: cP.ph };
}

function finish5X() {
  calc5X();
  const b = window._5x;
  if (!b) return;
  const next = plannedContent('b5x'), cur = db.stocks.b5x.content;
  const stop = b.block ? 'Mauvais flacon mère' : !(b.V_mL > 0) ? 'Volume requis' : b.vH2o < -0.001 ? 'Solutions mères trop diluées pour ce tampon' : b.ownXp == null ? 'Choisir une conservation compatible'
    : (db.stocks.b5x.vol || 0) > 0 && !sameContent('b5x', cur, next) ? `Le flacon contient encore ${contentLabel('b5x')} : videz-le d’abord (Réactifs)` : '';
  if (stop) { toast(stop); return; }
  const pb = stockProblems([['phos', b.vPhos], ['dss', b.vDss], ['nan3', b.vNan3], ['d2o', b.vD2o]]);
  if (b.vNan3 > 0 && BMChem.hn3Fraction(b.ph) > HN3_WARN) pb.push(azideText(b.ph));
  if (pb.length) askConfirm('Enregistrer malgré tout ?', pb, 'Enregistrer ce tampon', () => commit5X(pb, next));
  else commit5X([], next);
}
function commit5X(problems, content) {
  const snap = JSON.stringify(db);
  const { V_mL, vPhos, vDss, vNan3, vD2o } = window._5x;
  const motherPh = contentOf('phos').ph, motherM = +(contentOf('phos').conc_mM / 1000).toFixed(4);
  takeStock('phos', vPhos); takeStock('dss', vDss); takeStock('nan3', vNan3); takeStock('d2o', vD2o);
  const b5 = window._5x;
  const lot = nextLot(`T${b5.f}X`);
  db.stocks.b5x.storage = db.params.bufStorage;
  const mLots = b5.ingr.map(k => db.stocks[k].lot ? `${stockName(k)} ${db.stocks[k].lot}` : null).filter(Boolean);
  const mixed = refillStock('b5x', V_mL, b5.xpPlanned, lot);
  db.stocks.b5x.content = content;
  logEvent('buffer', `Tampon ${b5.sys.shortName} ${b5.f}X préparé (lot ${lot}) : ${V_mL} mL — ${b5.sPhos} mM, ${refName()} ${b5.sDss} mM, NaN₃ ${b5.sNan3} mM${b5.bufD2oPct ? `, ${b5.bufD2oPct}% D₂O` : ''} (mère ${motherM} M, pH ${motherPh})` +
    `\nConservation ${storageLbl(db.params.bufStorage)} · ${b5.xpPlanned != null ? `péremption ${fmtDate(b5.xpPlanned)}` : 'péremption inconnue'}` +
    (mLots.length ? `\nMères : ${mLots.join(' · ')}` : '') +
    (mixed ? '\n⚠ Ajouté à un reste : péremption la plus proche conservée' : '') + problemNote(problems), null, { v: { s: 'bottle', n: `RMN ${b5.f}X`, ph: motherPh } });
  db.checked = {};
  save(); calc5X();
  const btn = document.getElementById('btn-5x-done');
  btn.textContent = `✓ +${V_mL} mL enregistrés`;
  flashBtn(btn);
  toast(`Tampon +${V_mL} mL enregistré`, () => restoreSnapshot(snap, 'Préparation annulée'));
  shelve('b5x');
  setTimeout(() => btn.textContent = "Valider & déduire des mères", 1200);
}

// ==================== 4. RÉACTIFS ====================
function setStockDirect(k, valStr) {
  const v = num(valStr, NaN);
  if (!isNaN(v) && v >= 0 && db.stocks[k]) {
    const old = db.stocks[k].vol || 0;
    if (Math.abs(v - old) < 1e-6) return;
    if (!(old > 0)) db.stocks[k].content = plannedContent(k);
    db.stocks[k].vol = v;
    if (v > db.stocks[k].maxVol) db.stocks[k].maxVol = v;
    logEvent('edit', `Stock corrigé : ${stockName(k)} ${fmtMl(old)} → ${fmtMl(v)}`);
    save(); renderMothers(); calc5X(); calcTube();
  }
}

function setStockMax(k, valStr) {
  const v = num(valStr, NaN);
  if (!isNaN(v) && v > 0 && db.stocks[k]) {
    db.stocks[k].maxVol = v;
    if (db.stocks[k].vol > v) db.stocks[k].vol = v;
    save(); renderMothers();
  }
}

function renderMothers() {
  const sys = getBufSys();
  const items = [
    { k: 'phos', name: BUFFER_SYSTEMS[contentOf('phos').systemId].shortName, conc: `${+(contentOf('phos').conc_mM / 1000).toFixed(4)} M · pH ${contentOf('phos').ph}` },
    { k: 'dss',  name: esc(contentOf('dss').name), conc: `${contentOf('dss').conc_mM} mM` },
    { k: 'nan3', name: 'NaN₃', conc: `${contentOf('nan3').conc_mM} mM` },
    { k: 'b5x',  name: `Tampon ${contentOf('b5x').factor}X`, conc: `${BUFFER_SYSTEMS[contentOf('b5x').systemId].shortName} ${contentOf('b5x').phos_mM} mM` },
    { k: 'd2o',  name: 'D₂O', conc: '99.9%' }
  ];

  document.getElementById('flacon-grid').innerHTML = items.map(it => {
    const s = db.stocks[it.k];
    const vol = s.vol || 0;
    const maxV = s.maxVol || 10;
    const pct = Math.max(0, Math.min(100, Math.round((vol / maxV) * 100)));
    const sel = db.selectedMother === it.k ? 'selected' : '';
    const low = pct < 15 ? 'low' : '';
    const xpCls = stockStatus(it.k).state === 'expired' ? 'expired' : '';
    return `
      <div class="vial-card ${sel} ${low} ${xpCls}" onclick="haptic();db.selectedMother='${it.k}';save();renderMothers()">
        <canvas width="92" height="136" data-glass="bottle" data-stock="${it.k}"></canvas>
        <div class="vial-name">${it.name}</div>
        <div class="vial-vol">${vol.toFixed(1)} mL</div>
        <div class="vial-conc">${it.conc}</div>
        ${vol > 0 ? expiryBadge(s.expiresAt) : `<span class="xp none">vide</span>`}
      </div>
    `;
  }).join('');

  paintGlass(document.getElementById('flacon-grid'));
  renderPrepCard();
}

// ---------- Contenu réel des flacons ----------
// `content` est figé au moment de la préparation : modifier ensuite un champ de calcul ne change
// plus ce que l'application croit trouver dans le flacon.
const HN3_WARN = 0.03;
function plannedContent(k) {
  const m = db.motherCalc, p = db.params, r = v => +v.toFixed(3);
  if (k === 'phos') return { systemId: db.bufferSystemId, conc_mM: r(m.conc_M * 1000), ph: m.ph };
  if (k === 'dss') return { refId: refProduct().id, name: refName(), conc_mM: r(m.dss_mM) };
  if (k === 'nan3') return { conc_mM: r(m.nan3_mM) };
  if (k === 'b5x') return { systemId: db.bufferSystemId, factor: p.factor, phos_mM: r(p.finPhos * p.factor), dss_mM: r(p.finDss * p.factor), nan3_mM: r(p.finNan3 * p.factor), d2oPct: p.bufD2oPct || 0, ref: refName(), refId: refProduct().id, ph: contentOf('phos').ph };
  return {};
}
function contentOf(k) { const s = db.stocks[k]; return (s.vol || 0) > 0 && s.content ? s.content : plannedContent(k); }
/** Même solution ? Le facteur seul (5X / 7,5X d'un même concentré) ne compte pas. */
function sameContent(k, a, b) {
  if (!a || !b) return true;
  return ['systemId', 'refId', 'conc_mM', 'phos_mM', 'dss_mM', 'nan3_mM', 'd2oPct', 'ph'].every(f => a[f] === b[f] || (typeof a[f] === 'number' && Math.abs(a[f] - b[f]) <= 0.005 * Math.max(Math.abs(a[f]), Math.abs(b[f]))));
}
function contentLabel(k) {
  const c = contentOf(k);
  if (k === 'phos') return `${BUFFER_SYSTEMS[c.systemId].shortName} ${+(c.conc_mM / 1000).toFixed(4)} M pH ${c.ph}`;
  if (k === 'dss') return `${c.name} ${c.conc_mM} mM`;
  if (k === 'nan3') return `NaN₃ ${c.conc_mM} mM`;
  if (k === 'b5x') return `Tampon ${BUFFER_SYSTEMS[c.systemId].shortName} ${c.factor}X (${c.phos_mM} mM)`;
  return stockName(k);
}
function emptyStock(k) {
  const s = db.stocks[k], snap = JSON.stringify(db);
  logEvent('delete', `Flacon vidé : ${contentLabel(k)}${s.lot ? ` (lot ${s.lot})` : ''}, ${fmtMl(s.vol)} éliminés`);
  Object.assign(s, { vol: 0, content: null, lot: '', preparedAt: null, expiresAt: null, manualExpiry: false });
  save(); renderMothers(); calc5X(); calcTube();
  toast('Flacon vidé', () => restoreSnapshot(snap, 'Flacon restauré'));
}
function azideText(ph) { return `À pH ${ph}, ${Math.round(BMChem.hn3Fraction(ph) * 100)} % de l’azoture passe en HN₃, gaz très toxique`; }
function azideHtml(ph) {
  return BMChem.hn3Fraction(ph) > HN3_WARN ? `<div class="hz strong"><b>Danger :</b> ${azideText(ph)}. Mettez NaN₃ à 0 et utilisez un autre conservateur.</div>` : '';
}

function setBufferSystemPlan(id, ph) {
  const sys = BUFFER_SYSTEMS[id], fam = f => productsOfFamily(f)[0];
  db.bufferSystemId = id;
  db.motherCalc.ph = ph != null ? ph : sys.defaultPh;
  db.motherCalc.comp1FormId = fam(sys.comp1).id; db.motherCalc.comp1Mw = fam(sys.comp1).mw;
  if (sys.comp2) { db.motherCalc.comp2FormId = fam(sys.comp2).id; db.motherCalc.comp2Mw = fam(sys.comp2).mw; }
}
function changeBufferSystem(id) {
  if (!BUFFER_SYSTEMS[id]) return;
  db.bufferSystemId = id;
  const sys = BUFFER_SYSTEMS[id];
  setBufferSystemPlan(id);
  logEvent('edit', `Système tampon : ${sys.shortName} (pKa ${sys.pka})${(db.stocks.phos.vol || 0) > 0 ? ` — le flacon contient encore ${fmtMl(db.stocks.phos.vol)} de ${contentLabel('phos')}` : ''}`);
  save(); renderMothers(); updateLabels(); calc5X(); calcTube();
}

function selectReagentForm(which, formId) {
  const sys = getBufSys();
  if (formId === 'custom') {
    if (which === 1) db.motherCalc.comp1FormId = 'custom'; else db.motherCalc.comp2FormId = 'custom';
    save(); renderPrepCard(); return;
  }
  const f = productsOfFamily(which === 1 ? sys.comp1 : sys.comp2).find(x => x.id === formId);
  if (f) {
    if (which === 1) { db.motherCalc.comp1FormId = f.id; db.motherCalc.comp1Mw = f.mw; }
    else { db.motherCalc.comp2FormId = f.id; db.motherCalc.comp2Mw = f.mw; }
    save(); renderPrepCard();
  }
}

function updateMotherInput(field, raw) {
  const v = num(raw, NaN);
  if (isNaN(v)) return;
  if (field === 'vol_mL' && v >= 0) db.motherCalc.vol_mL = v;
  if (field === 'conc_M' && v > 0) db.motherCalc.conc_M = v;
  if (field === 'ph' && v >= 0 && v <= 14) db.motherCalc.ph = v;
  if (field === 'tempC' && v >= 0 && v <= 100) db.motherCalc.tempC = v;
  if (field === 'titrantM' && v > 0) db.motherCalc.titrantM = v;
  if (field === 'd2o_pct' && v >= 0 && v <= 100) db.motherCalc.d2o_pct = v;
  if (field === 'comp1Mw' && v > 0) { db.motherCalc.comp1Mw = v; db.motherCalc.comp1FormId = 'custom'; }
  if (field === 'comp2Mw' && v > 0) { db.motherCalc.comp2Mw = v; db.motherCalc.comp2FormId = 'custom'; }
  if (field === 'dss_vol' && v >= 0) db.motherCalc.dss_vol = v;
  if (field === 'dss_mM' && v > 0) db.motherCalc.dss_mM = v;
  if (field === 'nan3_vol' && v >= 0) db.motherCalc.nan3_vol = v;
  if (field === 'nan3_mM' && v > 0) db.motherCalc.nan3_mM = v;
  if (/Purity$/.test(field) && v > 0 && v <= 100) db.motherCalc[field] = v;
  save(); calcMother();
}

function addPreparedMotherToStock() {
  const k = db.selectedMother;
  const add = k === 'phos' ? db.motherCalc.vol_mL : (k === 'dss' ? db.motherCalc.dss_vol : db.motherCalc.nan3_vol);
  if (add > 0 && db.stocks[k]) {
    const next = plannedContent(k), snap = JSON.stringify(db);
    if ((db.stocks[k].vol || 0) > 0 && !sameContent(k, db.stocks[k].content, next)) { toast(`Le flacon contient ${contentLabel(k)} : videz-le d’abord`); return; }
    const st = db.motherCalc.storage[k] || 'c4';
    const xp = computeExpiry(stockStabId(k), st, now(), []);
    if (xp == null) { toast(`Conservation déconseillée : ${storageLbl(st)}`); return; }
    const lot = nextLot(k === 'phos' ? 'M' : (k === 'dss' ? 'REF' : 'AZ'));
    db.stocks[k].storage = st;
    const label = k === 'phos'
      ? `${getBufSys().shortName} ${db.motherCalc.conc_M} M pH ${db.motherCalc.ph} (${[compProduct(1), compProduct(2)].filter(Boolean).map(p => p.name).join(' + ')})`
      : (k === 'dss' ? `${refName()} ${db.motherCalc.dss_mM} mM` : `NaN₃ ${db.motherCalc.nan3_mM} mM`);
    const mixed = refillStock(k, add, xp, lot);
    db.stocks[k].content = next;
    haptic([12, 40, 18]);
    logEvent('stock', `Solution mère ${label} (lot ${lot}) : +${add} mL (stock ${db.stocks[k].vol} mL)\nConservation ${storageLbl(st)} · péremption ${fmtDate(xp)}${mixed ? '\n⚠ Ajouté à un reste : péremption la plus proche conservée' : ''}`, null, { v: { s: 'bottle', n: k === 'phos' ? getBufSys().shortName : label.split(' ')[0], ph: k === 'phos' ? db.motherCalc.ph : null } });
    save(); renderMothers();
    toast(mixed ? `+${add} mL · lots mélangés` : `+${add} mL · lot ${lot}`, () => restoreSnapshot(snap, 'Préparation annulée'));
  }
}

function renderPrepCard() {
  const k = db.selectedMother;
  const title = document.getElementById('prep-title');
  const body = document.getElementById('prep-body');
  const s = db.stocks[k];

  const prepStorage = (k === 'phos' || k === 'dss' || k === 'nan3')
    ? `<div class="field" style="margin-bottom:10px;"><label>Conservation de la nouvelle préparation</label><select class="txt" onchange="db.motherCalc.storage['${k}']=this.value;save();renderPrepCard()">${storageOpts(db.motherCalc.storage[k] || 'c4')}</select></div>`
    : '';
  const stockBar = `
    <div class="grid-2" style="margin-bottom:10px;">
      <div class="field"><label>Stock actuel (mL)</label><input type="text" inputmode="decimal" value="${s.vol}" onchange="setStockDirect('${k}', this.value)"></div>
      <div class="field"><label>Capacité flacon (mL)</label><input type="text" inputmode="decimal" value="${s.maxVol}" onchange="setStockMax('${k}', this.value)"></div>
    </div>
    <div class="lot-box">
      <div class="lot-head"><span class="eyebrow" style="margin:0;">Lot en cours</span>${expiryBadge(s.expiresAt)}</div>
      <div class="grid-2" style="margin-bottom:8px;">
        <div class="field"><label>N° de lot</label><input type="text" class="txt" value="${esc(s.lot || '')}" placeholder="—" onchange="setStockField('${k}', 'lot', this.value)"></div>
        <div class="field"><label>Conservation</label><select class="txt" onchange="setStockField('${k}', 'storage', this.value)">${storageOpts(s.storage)}</select></div>
      </div>
      <div class="grid-2">
        <div class="field"><label>${k === 'd2o' ? 'Ouvert le' : 'Préparé le'}</label><input type="date" value="${dateInput(s.preparedAt)}" onchange="setStockField('${k}', 'preparedAt', this.value)"></div>
        <div class="field"><label>Périme le${s.manualExpiry ? ' (manuel)' : ''}</label><input type="date" value="${dateInput(s.expiresAt)}" onchange="setStockField('${k}', 'expiresAt', this.value)"></div>
      </div>
      ${s.vol > 0 ? `<div class="in-bottle"><span>En flacon : <b>${esc(contentLabel(k))}</b></span><button class="btn-ghost del" onclick="emptyStock('${k}')">Vider</button></div>` : ''}
      <div class="lot-note">${esc(stabSummary(stockStabId(k)))}</div>
    </div>
  `;

  if (k === 'phos') {
    const sys = getBufSys();
    title.textContent = `Préparer · ${sys.shortName}`;
    const opts = Object.values(BUFFER_SYSTEMS).map(b => `<option value="${b.id}" ${b.id === sys.id ? 'selected' : ''}>${b.shortName} (pKa ${b.pka})</option>`).join('');

    // Formes d'hydratation issues de la base de produits (famille), + MW personnalisée.
    const formRow = (which, fam, label) => {
      const cur = which === 1 ? db.motherCalc.comp1FormId : db.motherCalc.comp2FormId;
      const p = compProduct(which);
      const opts = productsOfFamily(fam).map(f => `<option value="${f.id}" ${cur === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('') +
        `<option value="custom" ${cur === 'custom' ? 'selected' : ''}>MW personnalisée</option>`;
      const pk = which === 1 ? 'comp1Purity' : 'comp2Purity';
      return `
        <div class="grid-3" style="margin-bottom:8px;">
          <div class="field"><label>${label}</label><select class="txt" onchange="selectReagentForm(${which}, this.value)">${opts}</select></div>
          <div class="field"><label>MW (g/mol)</label><input type="text" inputmode="decimal" value="${p.mw}" oninput="updateMotherInput('comp${which}Mw', this.value)"></div>
          <div class="field"><label>Pureté (%)</label><input type="text" inputmode="decimal" value="${db.motherCalc[pk] || 100}" oninput="updateMotherInput('${pk}', this.value)"></div>
        </div>`;
    };
    const hydHtml = formRow(1, sys.comp1, sys.comp2 ? 'Forme acide' : 'Forme pesée') + (sys.comp2 ? formRow(2, sys.comp2, 'Forme base') : '');

    body.innerHTML = `
      ${stockBar}
      <div class="field" style="margin-bottom:10px;"><label>Système tampon</label><select class="txt" onchange="changeBufferSystem(this.value)">${opts}</select></div>
      <div id="ph-scale-container"></div>
      <div class="grid-3" style="margin-bottom:8px;">
        <div class="field"><label>Volume (mL)</label><input type="text" inputmode="decimal" value="${db.motherCalc.vol_mL}" oninput="updateMotherInput('vol_mL', this.value)"></div>
        <div class="field"><label>Conc. (M)</label><input type="text" inputmode="decimal" value="${db.motherCalc.conc_M}" oninput="updateMotherInput('conc_M', this.value)"></div>
        <div class="field"><label>pH cible</label><input type="text" inputmode="decimal" value="${db.motherCalc.ph}" oninput="updateMotherInput('ph', this.value)"></div>
      </div>
      <div class="grid-${sys.comp2 ? 2 : 3}" style="margin-bottom:10px;">
        <div class="field"><label>Usage (°C)</label><input type="text" inputmode="decimal" value="${db.motherCalc.tempC}" oninput="updateMotherInput('tempC', this.value)"></div>
        ${sys.comp2 ? '' : `<div class="field"><label>${sys.titrant} (M)</label><input type="text" inputmode="decimal" value="${db.motherCalc.titrantM}" oninput="updateMotherInput('titrantM', this.value)"></div>`}
        <div class="field"><label>D₂O (%)</label><input type="text" inputmode="decimal" value="${db.motherCalc.d2o_pct || 0}" oninput="updateMotherInput('d2o_pct', this.value)"></div>
      </div>
      <button class="toggle-link" style="margin:0 0 10px;" onclick="toggleBlock('hyd-box', this)">Hydratation, MW, pureté ▾</button>
      <div id="hyd-box" class="collapsible" style="margin-bottom:10px;">${hydHtml}</div>
      ${prepStorage}
      <span class="eyebrow" style="margin-top:4px;">Pesées</span>
      <div id="prep-result"></div>
      <button class="btn-main" id="btn-add-mother" onclick="addPreparedMotherToStock()">+ Ajouter au stock</button>
    `;
  } else if (k === 'dss' || k === 'nan3') {
    const isDss = k === 'dss';
    title.textContent = isDss ? `Préparer · ${refName()}` : 'Préparer · NaN₃';
    const vKey = isDss ? 'dss_vol' : 'nan3_vol';
    const cKey = isDss ? 'dss_mM' : 'nan3_mM';
    const pKey = isDss ? 'dssPurity' : 'nan3Purity';
    const refSel = isDss
      ? `<div class="field" style="margin-bottom:8px;"><label>Composé de référence</label><select class="txt" onchange="setRefProduct(this.value)">${allProducts().filter(p => p.group === 'Références RMN').map(p => `<option value="${p.id}" ${p.id === refProduct().id ? 'selected' : ''}>${esc(p.name)} · MW ${p.mw}</option>`).join('')}</select></div>`
      : '';
    const extra = `${refSel}<div class="field" style="margin-bottom:10px;"><label>Pureté du lot (%)</label><input type="text" inputmode="decimal" value="${db.motherCalc[pKey] || 100}" oninput="updateMotherInput('${pKey}', this.value)"></div>${prepStorage}`;
    body.innerHTML = `
      ${stockBar}
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="field"><label>Préparer (mL)</label><input type="text" inputmode="decimal" value="${db.motherCalc[vKey]}" oninput="updateMotherInput('${vKey}', this.value)"></div>
        <div class="field"><label>Conc. (mM)</label><input type="text" inputmode="decimal" value="${db.motherCalc[cKey]}" oninput="updateMotherInput('${cKey}', this.value)"></div>
      </div>
      ${extra}
      <span class="eyebrow">Pesée</span>
      <div id="prep-result"></div>
      <button class="btn-main" id="btn-add-mother" onclick="addPreparedMotherToStock()">+ Ajouter au stock</button>
    `;
  } else {
    const isD2o = k === 'd2o';
    title.textContent = isD2o ? 'Flacon D₂O 99.9%' : `Flacon Tampon ${contentOf('b5x').factor}X`;
    const Vt = db.params.tubeVolUl || 600;
    const perTube = isD2o ? (window._tube && window._tube.vD2o > 0 ? window._tube.vD2o : Vt * 0.1) : (Vt / contentOf('b5x').factor);
    const tubes = Math.floor(((s.vol || 0) * 1000) / perTube);
    body.innerHTML = `
      ${stockBar}
      ${staticStep('Autonomie', `${perTube.toFixed(0)} µL / tube RMN`, `${tubes} tubes`, s.color)}
    `;
  }
  calcMother();
}

/** Produit effectivement pesé pour le composant 1 (acide / forme unique) ou 2 (base) du système tampon. */
function compProduct(which) {
  const sys = getBufSys();
  const fam = which === 1 ? sys.comp1 : sys.comp2;
  if (!fam) return null;
  const list = productsOfFamily(fam);
  const formId = which === 1 ? db.motherCalc.comp1FormId : db.motherCalc.comp2FormId;
  const base = list.find(p => p.id === formId) || list[0];
  if (formId === 'custom') {
    const mw = which === 1 ? db.motherCalc.comp1Mw : db.motherCalc.comp2Mw;
    return { ...base, name: `${base.name} (MW perso.)`, mw: mw > 0 ? mw : base.mw };
  }
  return base;
}
function hazardHtml(products) {
  const hz = products.filter(p => p && p.ghs).map(p => `<b>${esc(p.name)}</b> ${esc(p.ghs)}`);
  return hz.length ? `<div class="hz">⚠ SGH — ${hz.join(' · ')} — consulter la FDS.</div>` : '';
}
function setRefProduct(id) {
  if (!productById(id) || id === db.motherCalc.refProductId) return;
  const prev = refName();
  db.motherCalc.refProductId = id;
  logEvent('edit', `Référence RMN : ${prev} → ${refName()}${(db.stocks.dss.vol || 0) > 0 ? ` (le flacon contient encore ${db.stocks.dss.vol} mL de ${prev})` : ''}`);
  save(); updateLabels(); renderMothers(); calc5X(); calcTube();
}
/** Modification manuelle du lot en cours d'un flacon (traçée dans le cahier). */
function setStockField(k, field, raw) {
  const s = db.stocks[k];
  if (!s) return;
  if (field === 'lot') s.lot = raw.trim();
  if (field === 'storage' && STORAGE.some(x => x.id === raw)) s.storage = raw;
  if (field === 'preparedAt') s.preparedAt = parseDateInput(raw);
  if (field === 'expiresAt') { s.expiresAt = parseDateInput(raw); s.manualExpiry = s.expiresAt != null; }
  if ((field === 'storage' || field === 'preparedAt') && !s.manualExpiry) {
    s.expiresAt = computeExpiry(stockStabId(k), s.storage, s.preparedAt, []);
  }
  logEvent('edit', `${stockName(k)} : ${field === 'lot' ? `lot « ${s.lot} »` : field === 'storage' ? `conservation ${storageLbl(s.storage)}` : field === 'preparedAt' ? `préparé le ${fmtDate(s.preparedAt)}` : `péremption fixée au ${fmtDate(s.expiresAt)}`} → périme ${fmtDate(s.expiresAt)}`);
  save(); renderMothers(); calc5X(); calcTube();
}

function fmtMg(mg) { return mg >= 1000 ? `${(mg / 1000).toFixed(3)} g` : `${mg.toFixed(1)} mg`; }
function fmtVol(mL) { return mL < 1 ? `${(mL * 1000).toFixed(1)} µL` : `${mL.toFixed(2)} mL`; }

function calcMother() {
  const k = db.selectedMother;
  const res = document.getElementById('prep-result');
  if (!res) return;

  if (k === 'phos') {
    const sys = getBufSys();
    const V_mL = db.motherCalc.vol_mL;
    const V_L = V_mL / 1000;
    const C_M = db.motherCalc.conc_M;
    const pH = db.motherCalc.ph;

    const btn = document.getElementById('btn-add-mother');
    if (btn) btn.textContent = `+ Ajouter ${V_mL} mL au stock ${sys.shortName}`;

    const minS = 2, maxS = 12, span = maxS - minS;
    const zL = Math.max(0, Math.min(100, ((sys.rangeMin - minS) / span) * 100));
    const zW = Math.max(2, Math.min(100 - zL, ((sys.rangeMax - sys.rangeMin) / span) * 100));
    const cur = Math.max(0, Math.min(100, ((pH - minS) / span) * 100));
    const ok = pH >= sys.rangeMin && pH <= sys.rangeMax;

    const sc = document.getElementById('ph-scale-container');
    if (sc) {
      sc.innerHTML = `
        <div class="ph-gauge">
          <div class="ph-gauge-top">
            <span>pKa ${sys.pkas ? sys.pkas.join(' · ') : +BMChem.pkaAt(sys.pka, sys.dpka, db.motherCalc.tempC).toFixed(2)} | ${sys.rangeMin}–${sys.rangeMax}</span>
            <span style="color:${ok ? 'var(--accent)' : 'var(--nan3)'}">${ok ? '✓ Optimal' : '⚠ Hors plage'}</span>
          </div>
          <div class="ph-track">
            <div class="ph-zone" style="left:${zL}%;width:${zW}%;"></div>
            <div class="ph-cursor" style="left:${cur}%;"></div>
          </div>
          <div class="ph-scale-nums"><span>2</span><span>4</span><span>6</span><span>8</span><span>10</span><span>12</span></div>
        </div>
      `;
    }

    const { acidM: acid_M, baseM: base_M } = BMChem.bufferSplit(sys, C_M, pH, db.motherCalc.tempC);
    const p1 = compProduct(1), p2 = compProduct(2);
    const pur1 = db.motherCalc.comp1Purity || 100, pur2 = db.motherCalc.comp2Purity || 100;

    const mD2oPct = Math.max(0, Math.min(100, db.motherCalc.d2o_pct || 0));
    const vMotherD2o = V_mL * (mD2oPct / 100);
    const solvRow = mD2oPct > 0
      ? staticStep(`Solvant D₂O (${mD2oPct}%)`, `Compléter q.s.p. ${V_mL} mL avec H₂O`, fmtVol(vMotherD2o), 'var(--d2o)')
      : '';

    const qty = a => a.kind === 'liquid' ? fmtVol(a.volumeUl / 1000) : fmtMg(a.massMg);
    const sub = (cM, p, pur) => `${(cM * 1000).toFixed(0)} mM · MW ${p.mw}${pur < 100 ? ` · ${pur} %` : ''}${p.kind === 'liquid' ? ` · d ${p.density}` : ''}`;
    const c1 = p2 ? acid_M : C_M;  // sans base conjuguée pesée, on pèse la totalité sous une forme
    let html = staticStep(esc(p1.name), sub(c1, p1, pur1), qty(BMChem.amountFor(p1, c1, V_mL, pur1)), 'var(--phos)');
    if (p2) {
      html += staticStep(esc(p2.name), sub(base_M, p2, pur2), qty(BMChem.amountFor(p2, base_M, V_mL, pur2)), 'var(--phos)');
    } else {
      const vTit = (sys.mode === 'zwitterion_naoh' ? base_M : acid_M) * V_L * 1000 / db.motherCalc.titrantM; // mmol ÷ mol/L = mL
      html += staticStep(`${sys.titrant} ${db.motherCalc.titrantM} M`, 'Ajuster au pH-mètre (estimation)', `~${fmtVol(vTit)}`, 'var(--accent)');
      if (vTit > 0.7 * V_mL) html += `<div class="hz strong">Le titrant prendrait ${Math.round(vTit / V_mL * 100)} % du volume final : utilisez du ${sys.titrant} plus concentré.</div>`;
    }
    const T = db.motherCalc.tempC, pHset = BMChem.phToSetAt(pH, sys.dpka, T, 25);
    if (Math.abs(pHset - pH) >= 0.05) html += `<div class="hz">Pour avoir pH ${pH} à ${T} °C, régler <b>pH ${pHset.toFixed(2)}</b> si vous mesurez à 25 °C.</div>`;
    if (sys.id === 'phosphate' && C_M > 0.5 && db.motherCalc.storage.phos !== 'rt') html += `<div class="hz">Phosphate de sodium ${C_M} M : risque de cristallisation au froid. Conserver à température ambiante ou réchauffer et redissoudre avant usage.</div>`;
    res.innerHTML = html + solvRow + hazardHtml([p1, p2]);
  } else if (k === 'dss' || k === 'nan3') {
    const isDss = k === 'dss';
    const V = isDss ? db.motherCalc.dss_vol : db.motherCalc.nan3_vol;
    const C = isDss ? db.motherCalc.dss_mM : db.motherCalc.nan3_mM;
    const prod = isDss ? refProduct() : productById('nan3');
    const mg = BMChem.amountFor(prod, C / 1000, V, db.motherCalc[isDss ? 'dssPurity' : 'nan3Purity'] || 100).massMg;
    const btn = document.getElementById('btn-add-mother');
    if (btn) btn.textContent = `+ Ajouter ${V} mL au stock`;
    res.innerHTML = staticStep(esc(prod.name), `MW ${prod.mw} · q.s.p. ${V} mL H₂O`, fmtMg(mg), isDss ? 'var(--dss)' : 'var(--nan3)') + hazardHtml([prod]);
  }
}

/** Garde l'écran allumé sur les pages de pipetage (si le navigateur le permet). */
let _wake = null;
async function keepAwake(on) {
  try {
    if (on && !_wake && navigator.wakeLock && document.visibilityState === 'visible') { _wake = await navigator.wakeLock.request('screen'); _wake.addEventListener('release', () => { _wake = null; }); }
    else if (!on && _wake) { await _wake.release(); _wake = null; }
  } catch (e) { _wake = null; }
}

function openMath(tab) {
  const title = document.getElementById('mathTitle');
  const body = document.getElementById('mathBody');
  if (tab === 'tube') {
    const t = window._tube || { V: 600, f: 5, vBuf: 120, vMust: 420, vD2o: 60, vD2oFromBuf: 0, bufD2oPct: 0, finalD2oPct: 10 };
    title.textContent = `Formules Tube RMN (${t.V} µL)`;
    body.innerHTML = `<div class="calc-line">Tampon ${t.f}X : ${t.V} ÷ ${t.f} = ${t.vBuf.toFixed(1)} µL<br>D₂O apporté par tampon (${t.bufD2oPct}%) : ${t.vD2oFromBuf.toFixed(1)} µL<br>D₂O pur à ajouter : ${t.vD2o.toFixed(1)} µL (total ${t.finalD2oPct.toFixed(1)}%)<br>Échantillon : ${t.V} − ${t.vBuf.toFixed(1)} − ${t.vD2o.toFixed(1)} = ${t.vMust.toFixed(1)} µL</div>`;
  } else if (tab === '5x') {
    const b = window._5x || { f: 5, V_mL: 10, sPhos: 750, mother_mM: 1500, bufD2oPct: 0, vPhos: 5, vDss: 0.5, vNan3: 0.5, vD2o: 0, vH2o: 4 };
    title.textContent = `Formules Tampon ${b.f}X`;
    body.innerHTML = `<div class="calc-line">C₁V₁ = C₂V₂<br>Tampon : (${b.sPhos} ÷ ${b.mother_mM}) × ${b.V_mL} = ${b.vPhos.toFixed(2)} mL<br>${refName()} : ${b.vDss.toFixed(2)} mL · NaN₃ : ${b.vNan3.toFixed(2)} mL<br>D₂O (${b.bufD2oPct}%) : ${b.vD2o.toFixed(2)} mL<br>H₂O q.s.p. : ${Math.max(0, b.vH2o).toFixed(2)} mL</div>`;
  } else if (tab === 'weigh') {
    title.textContent = 'Pesée & durée de vie';
    body.innerHTML = `<div class="calc-line">n (mol) = C (mol/L) × V (L)<br>Solide : m (mg) = n × MW × 1000 ÷ (pureté/100)<br>Liquide : V (µL) = m (mg) ÷ (titre/100) ÷ ρ (g/mL)<br>g/L, mg/mL : C (M) = valeur ÷ MW · % m/v : C (M) = valeur × 10 ÷ MW</div>` +
      `<div class="calc-line">Péremption = date de préparation + durée de vie (profil × conservation)<br>Tampon nX : min(péremption propre, péremptions des solutions mères utilisées)<br>Ajout sur un reste : on garde la péremption la plus proche</div>`;
  } else {
    title.textContent = 'Henderson-Hasselbalch';
    body.innerHTML = `<div class="calc-line">pKa(T) = pKa(25 °C) + ΔpKa/°C × (T − 25)<br>Citrate : bilan de charge sur ses 3 pKa</div><div class="calc-line">pH = pKa + log₁₀([Base] / [Acide])<br>[Acide] = C ÷ (1 + 10^(pH − pKa))<br>m (mg) = C (mol/L) × V (L) × MW (g/mol) × 1000 ÷ (pureté/100)</div>`;
  }
  document.getElementById('mathModal').classList.add('open');
}

// ---------- Glisser vers le bas pour fermer les modales ----------
(function enableSheetDrag() {
  document.querySelectorAll('.modal-bg').forEach(bg => {
    const box = bg.querySelector('.modal-box');
    let y0 = null, dy = 0;
    box.addEventListener('touchstart', e => {
      if (box.scrollTop > 0) { y0 = null; return; }
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'button') { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (y0 === null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (dy > 0) { box.style.transition = 'none'; box.style.transform = `translateY(${dy}px)`; }
    }, { passive: true });
    box.addEventListener('touchend', () => {
      if (y0 === null) return;
      box.style.transition = ''; box.style.transform = '';
      if (dy > 90) closeModal(bg.id);
      y0 = null; dy = 0;
    });
  });
})();

// ==================== 5–6. ANALYSES RMN & CAHIER DE LABO ====================
const NMR_EXPS = [
  { id: 'noesy', name: '¹H NOESY-presat (noesygppr1d)' },
  { id: 'cpmg',  name: '¹H CPMG (cpmgpr1d)' },
  { id: 'zgpr',  name: '¹H zgpr (presat)' },
  { id: 'jres',  name: 'J-res 2D (jresgpprqf)' },
  { id: 'tocsy', name: '¹H-¹H TOCSY' },
  { id: 'hsqc',  name: '¹H-¹³C HSQC' },
  { id: 'c13',   name: '¹³C{¹H}' }
];
const TUBE_STATUS = [
  { id: 'prep',  lbl: 'Préparé', c: '#6b6f78' },
  { id: 'queue', lbl: 'Passeur', c: '#b86e00' },
  { id: 'acq',   lbl: 'Acquis',  c: '#1c64d6' },
  { id: 'proc',  lbl: 'Traité',  c: '#1f7a5a' }
];
const JTYPES = {
  note:     { lbl: 'Note',         ic: '✎', c: '#17181b' },
  measure:  { lbl: 'Mesure',       ic: '#', c: '#0b7f95' },
  photo:    { lbl: 'Photo',        ic: '▣', c: '#17181b' },
  obs:      { lbl: 'Observation',  ic: '◉', c: '#1c64d6' },
  issue:    { lbl: 'Problème',     ic: '!', c: '#d03535' },
  protocol: { lbl: 'Protocole',    ic: '§', c: '#6741d9' },
  tube:     { lbl: 'Tube RMN',     ic: '▮', c: '#9b2148' },
  status:   { lbl: 'Analyse',      ic: '↻', c: '#1c64d6' },
  buffer:   { lbl: 'Tampon',       ic: '◒', c: '#6741d9' },
  stock:    { lbl: 'Réactif',      ic: '+', c: '#0b7f95' },
  solution: { lbl: 'Solution',     ic: '⚗', c: '#0b7f95' },
  product:  { lbl: 'Produit',      ic: '◇', c: '#6b6f78' },
  sample:   { lbl: 'Échantillon',  ic: '◆', c: '#2b8a3e' },
  aliquot:  { lbl: 'Aliquote',     ic: '÷', c: '#2b8a3e' },
  edit:     { lbl: 'Modification', ic: '✎', c: '#8a8c93' },
  delete:   { lbl: 'Suppression',  ic: '✕', c: '#8a8c93' }
};
const JGROUPS = [
  ['ALL', 'Tout', null],
  ['notes', 'Notes', ['note', 'obs', 'issue', 'protocol', 'measure', 'photo']],
  ['tubes', 'Tubes & analyses', ['tube', 'status']],
  ['prep', 'Préparations', ['buffer', 'stock', 'solution', 'product']],
  ['samples', 'Échantillons', ['sample', 'aliquot', 'edit', 'delete']]
];
const NOTE_SNIPPETS = [
  'Décongelé sur glace, vortexé 10 s',
  'Centrifugé 10 min · 10 000 g · 4 °C',
  'Filtré 0,22 µm',
  'pH ajusté à ',
  'Précipité après ajout du tampon',
  'Shimming difficile, raie DSS large',
  'Lock D₂O instable'
];
// Toutes les clés de métadonnées connues (tous profils) : conservées et exportées même si
// le profil actif ne les affiche pas.
const META_ALL = [...new Set(Object.values(META_PROFILES).flatMap(p => p.fields.map(f => f.k)))];
function metaFields() { return (META_PROFILES[db.settings.metaProfile] || META_PROFILES.generic).fields; }
function renderMetaForm(prefix) {
  const box = document.getElementById(`${prefix}-meta`);
  if (!box) return;
  const prof = META_PROFILES[db.settings.metaProfile] || META_PROFILES.generic;
  box.innerHTML = `<span class="eyebrow">Métadonnées · ${esc(prof.lbl)}</span><div class="grid-2">` +
    prof.fields.map(f => `<div class="field" style="margin-bottom:8px;"><label>${esc(f.lbl)}</label><input type="text" ${f.numeric ? 'inputmode="numeric"' : 'class="txt"'} id="${prefix}-${f.k}" ${f.list ? `list="${f.list}"` : ''} placeholder="${esc(f.ph || '')}"></div>`).join('') +
    `</div>`;
}

/** Identifiants et nombres sûrs, y compris pour une sauvegarde importée. */
function sanitizeDb() {
  const id = v => (v == null ? v : String(v).replace(/[^\w-]/g, '_'));
  const fix = (list, refs, nums) => { if (Array.isArray(list)) list.forEach(o => { refs.forEach(k => { if (o[k] != null) o[k] = id(o[k]); }); nums.forEach(k => { if (o[k] != null) o[k] = num(o[k], 0); }); }); };
  fix(db.samples, ['id', 'parentId'], ['vol_mL', 'init_mL', 'tubesMade']);
  fix(db.tubes, ['id', 'sampleId'], ['ts', 'factor', 'finPhos', 'finDss', 'finNan3', 'vMust', 'vBuf', 'vD2o', 'd2oPct', 'tubeVolUl', 'ph']);
  fix(db.journal, ['id', 'sampleId', 'ref', 'exp'], ['ts']);
  if (Array.isArray(db.journal)) db.journal.forEach(e => { if (e.photos) e.photos = [].concat(e.photos).map(id); if (e.v) { e.v.s = ['bottle', 'tube', 'falcon', 'flask'].includes(e.v.s) ? e.v.s : 'bottle'; e.v.ph = e.v.ph == null ? null : num(e.v.ph, 7); } });
  fix(db.exps, ['id'], ['start', 'end', 'c']);
  fix(db.solutions, ['id', 'productId', 'recipeId'], ['vol_mL', 'C_M', 'factor']);
  fix(db.customProducts, ['id', 'family'], ['mw', 'density', 'assay']);
  fix(db.customRecipes, ['id'], []);
  if (db.stocks) Object.values(db.stocks).forEach(s => { s.vol = num(s.vol, 0); s.maxVol = num(s.maxVol, 10); });
}

function ensureDb() {
  const d = defaultDb();
  sanitizeDb();
  if (!Array.isArray(db.customRecipes)) db.customRecipes = [];
  if (!Array.isArray(db.timers)) db.timers = [];
  if (!Array.isArray(db.exps)) db.exps = [];
  if (!db.exps.some(x => x.id === db.activeExp)) db.activeExp = null;
  ['stamps', 'calc', 'play', 'signed'].forEach(k => { if (!db[k] || typeof db[k] !== 'object') db[k] = {}; });
  if (!Array.isArray(db.tubes)) db.tubes = [];
  if (!Array.isArray(db.journal)) db.journal = [];
  if (!Array.isArray(db.solutions)) db.solutions = [];
  if (!Array.isArray(db.customProducts)) db.customProducts = [];
  if (!db.stabilityOverrides || typeof db.stabilityOverrides !== 'object') db.stabilityOverrides = {};
  // Migration RMN Bench → BufferMaker : les données « vigne » existantes activent le profil vigne.
  const hadProfile = db.settings && db.settings.metaProfile;
  db.settings = { ...d.settings, ...(db.settings || {}) };
  if (!hadProfile && db.samples.some(s => s.cultivar || s.plot || s.vintage || s.stage)) db.settings.metaProfile = 'vine';
  if (!META_PROFILES[db.settings.metaProfile]) db.settings.metaProfile = 'generic';
  db.motherCalc.storage = { ...d.motherCalc.storage, ...(db.motherCalc.storage || {}) };
  if (!productById(db.motherCalc.refProductId)) db.motherCalc.refProductId = 'dss';
  if (!db.params.nmrExp) db.params.nmrExp = 'noesy';
  if (!(db.params.tubeVolUl > 0)) db.params.tubeVolUl = 600;
  if (!STORAGE.some(s => s.id === db.params.bufStorage)) db.params.bufStorage = 'c4';
  for (const k of Object.keys(db.stocks)) {
    const s = db.stocks[k];
    if (s.preparedAt === undefined) s.preparedAt = null;
    if (s.expiresAt === undefined) s.expiresAt = null;
    if (!s.storage) s.storage = k === 'd2o' ? 'rt' : 'c4';
    if (s.lot === undefined) s.lot = '';
  }
  // v1.0 → v1.1 : un flacon déjà plein reçoit la composition que l'application lui attribuait.
  ['phos', 'dss', 'nan3', 'b5x'].forEach(k => { const s = db.stocks[k]; if ((s.vol || 0) > 0 && !s.content) s.content = plannedContent(k); });
  ensureWeigh();
}

// ---------- Durée de vie des flacons ----------
function now() { return Date.now(); }
function stockExpiry(k) { const s = db.stocks[k]; return s ? s.expiresAt : null; }
function stockStatus(k) { return BMChem.expiryStatus(stockExpiry(k), now(), db.settings.warnDays); }
function fmtDate(ts) { return ts == null ? '—' : new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
function dateInput(ts) { if (ts == null) return ''; const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseDateInput(v) { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); }
function storageOpts(sel) { return STORAGE.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${{ rt: 'Ambiante', c4: '2–8 °C', m20: '−20 °C', m80: '−80 °C' }[s.id]}</option>`).join(''); }
function stockName(k) {
  const c = contentOf(k);
  return { phos: () => `${BUFFER_SYSTEMS[c.systemId].shortName} ${+(c.conc_mM / 1000).toFixed(4)} M`, dss: () => c.name, nan3: () => 'NaN₃', b5x: () => `Tampon ${c.factor}X`, d2o: () => 'D₂O' }[k]();
}
function stockXpSub(k) {
  const s = db.stocks[k], st = stockStatus(k);
  const lot = s.lot ? ` · ${esc(s.lot)}` : '';
  if (st.state === 'none') return lot;
  if (st.state === 'expired') return `${lot} · ⚠ PÉRIMÉ`;
  return `${lot} · J−${st.daysLeft}`;
}
function stabSummary(id) {
  const p = stabProfile(id);
  const d = v => (typeof v === 'number' && v > 0 ? `${v} j` : '—');
  return `${p.lbl} : TA ${d(p.rt)} · 4 °C ${d(p.c4)} · −20 °C ${d(p.m20)}${p.note ? `. ${p.note}` : ''}`;
}
function expiryText(st, expiresAt) {
  if (st.state === 'none') return 'Péremption inconnue';
  const d = fmtDate(expiresAt);
  if (st.state === 'expired') return `Périmé depuis le ${d}`;
  return `Péremption ${d} (J−${st.daysLeft})`;
}
function expiryBadge(expiresAt) {
  const st = BMChem.expiryStatus(expiresAt, now(), db.settings.warnDays);
  if (st.state === 'none') return `<span class="xp none">? date</span>`;
  if (st.state === 'expired') return `<span class="xp expired">Périmé</span>`;
  return `<span class="xp ${st.state}">J−${st.daysLeft}</span>`;
}
/** Péremption calculée pour une préparation datée maintenant, plafonnée par les péremptions des ingrédients. */
function computeExpiry(stabId, storage, preparedAt, ingredientExpiries) {
  const own = BMChem.expiryFrom(preparedAt, BMChem.shelfLifeDays(stabProfile(stabId), storage));
  return BMChem.earliest(own, ingredientExpiries || []);
}
/**
 * Ajoute un volume frais dans un flacon. Si le flacon contient déjà un reste, les lots sont
 * mélangés : on conserve la date de préparation la plus ancienne et la péremption la plus proche.
 */
function refillStock(k, addMl, newExpiry, lotLabel) {
  const s = db.stocks[k];
  const mixed = (s.vol || 0) > 0.0005;
  const t = now();
  s.vol = +((s.vol || 0) + addMl).toFixed(4);
  if (s.vol > s.maxVol) s.maxVol = s.vol;
  if (mixed) {
    // Reste non daté → le mélange reste non daté (on n'invente pas de date).
    s.preparedAt = s.preparedAt == null ? null : Math.min(s.preparedAt, t);
    s.expiresAt = s.expiresAt == null ? null : BMChem.earliest(s.expiresAt, newExpiry);
    s.manualExpiry = false;
    if (lotLabel && s.lot && s.lot !== lotLabel) s.lot = `${s.lot} + ${lotLabel}`;
    else if (lotLabel) s.lot = lotLabel;
  } else {
    s.preparedAt = t; s.expiresAt = newExpiry; s.lot = lotLabel || '';
  }
  return mixed;
}
function nextLot(prefix) {
  const d = new Date();
  const k = `${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const n = db.journal.filter(e => e.ts > new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() && (e.type === 'stock' || e.type === 'buffer' || e.type === 'solution')).length + 1;
  return `${prefix}-${k}-${pad(n)}`;
}

// ---------- Utilitaires ----------
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function pad(n) { return String(n).padStart(2, '0'); }
function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function fmtTime(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtDay(ts) {
  const k = dayKey(ts);
  if (k === dayKey(Date.now())) return "Aujourd'hui";
  if (k === dayKey(Date.now() - 864e5)) return 'Hier';
  return new Date(ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtStamp(ts) { return new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function fileStamp() { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`; }

function logEvent(type, text, sampleId, extra) {
  db.journal.unshift({
    id: uid('j_'), ts: Date.now(), type, text,
    sampleId: sampleId || null,
    operator: db.settings.operator || '',
    manual: !!(extra && extra.manual),
    ref: (extra && extra.ref) || null,
    // Manip en cours, vignette (récipient, pH, nom), mesure et photos : voir js/notebook.js
    ...(db.activeExp && !(extra && extra.noExp) ? { exp: db.activeExp } : {}),
    ...(extra && extra.v ? { v: extra.v } : {}), ...(extra && extra.m ? { m: extra.m } : {}), ...(extra && extra.photos && extra.photos.length ? { photos: extra.photos } : {})
  });
  return db.journal[0];
}

function metaLine(s) {
  if (!s) return '';
  return META_ALL.map(f => (s[f] == null ? '' : String(s[f]).trim())).filter(Boolean).join(' · ');
}
function pickMeta(s) { const o = {}; META_ALL.forEach(f => { if (s && s[f]) o[f] = s[f]; }); return o; }
function readMeta(prefix) {
  const o = {};
  metaFields().forEach(({ k }) => { const el = document.getElementById(`${prefix}-${k}`); if (el) o[k] = el.value.trim(); });
  return o;
}
function fillMeta(prefix, s) { metaFields().forEach(({ k }) => { const el = document.getElementById(`${prefix}-${k}`); if (el) el.value = (s && s[k]) || ''; }); }
function sampleHaystack(s) { return [s.name, s.experiment, s.location, s.treatment, ...META_ALL.map(f => s[f])].join(' ').toLowerCase(); }
function expName(id) { const e = NMR_EXPS.find(x => x.id === id); return e ? e.name : (id || '—'); }
function statusOf(id) { return TUBE_STATUS.find(s => s.id === id) || TUBE_STATUS[0]; }

// ---------- Toast + annulation ----------
let _toastTimer = null;
function toast(msg, undoFn) {
  const el = document.getElementById('toast');
  if (!el) return;
  document.getElementById('toast-msg').textContent = _saveOk ? msg : 'NON ENREGISTRÉ : stockage du téléphone plein ou bloqué';
  const jl = db.journal.length;
  const u = document.getElementById('toast-undo');
  u.style.display = undoFn ? '' : 'none';
  u.onclick = () => { el.classList.remove('show'); if (!undoFn) return; if (db.journal.length !== jl) toast('Annulation impossible : d’autres actions ont suivi'); else undoFn(); };
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), undoFn ? 6500 : 2400);
}
function restoreSnapshot(snap, label) {
  try {
    db = JSON.parse(snap);
    ensureDb(); logEvent('edit', label || 'Action annulée'); save(); refreshAll(); haptic(20);
    toast(label || 'Action annulée');
  } catch (e) {}
}
function syncInputsFromDb() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const f = db.params.factor;
  set('finPhos', db.params.finPhos); set('finDss', db.params.finDss); set('finNan3', db.params.finNan3);
  set('bufFactor', f); set('tubeD2oPctIn', db.params.tubeD2oPct != null ? db.params.tubeD2oPct : 10);
  set('bufD2oPctIn', db.params.bufD2oPct || 0);
  set('tubeVolIn', db.params.tubeVolUl || 600);
  set('stockPhosIn', +(db.params.finPhos * f).toFixed(2));
  set('stockDssIn', +(db.params.finDss * f).toFixed(2));
  set('stockNan3In', +(db.params.finNan3 * f).toFixed(2));
}
function refreshAll() {
  syncInputsFromDb(); initExtras(); updateLabels();
  renderSampleSelector(); calcTube(); calc5X();
  renderHome(); renderSamplesPage(); renderMothers(); renderRecipes(); renderProducts(); renderAnalyses(); renderJournal();
}

// ---------- Registre des tubes RMN ----------
function nextTubeCode() {
  const d = new Date();
  const k = `${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const n = db.tubes.filter(t => t.code && t.code.indexOf(`RMN-${k}-`) === 0).length + 1;
  return `RMN-${k}-${pad(n)}`;
}
function createTubeRecord(active, f, problems) {
  const t = window._tube || {};
  const expEl = document.getElementById('tube-nmr-exp');
  const phEl = document.getElementById('tube-ph');
  const noteEl = document.getElementById('tube-note');
  const expId = (expEl && expEl.value) || db.params.nmrExp || 'noesy';
  const phRaw = phEl ? phEl.value.trim() : '';
  const note = noteEl ? noteEl.value.trim() : '';
  const rec = {
    id: uid('t_'), code: nextTubeCode(), ts: Date.now(),
    sampleId: active ? active.id : null, sampleName: active ? active.name : '—',
    meta: active ? pickMeta(active) : {},
    factor: f, buffer: (t.sys || getBufSys()).shortName,
    finPhos: db.params.finPhos, finDss: db.params.finDss, finNan3: db.params.finNan3,
    refStd: refName(), tubeVolUl: t.V || db.params.tubeVolUl || 600,
    bufLot: db.stocks.b5x.lot || '', bufExpiresAt: db.stocks.b5x.expiresAt || null,
    vMust: +(t.vMust || 0).toFixed(1), vBuf: +(t.vBuf || 0).toFixed(1), vD2o: +(t.vD2o || 0).toFixed(1),
    d2oPct: +(t.finalD2oPct || 0).toFixed(1),
    exp: expId, ph: phRaw ? num(phRaw, null) : null, note, position: '', status: 'prep',
    operator: db.settings.operator || '', spectro: db.settings.spectro || '', tempK: db.settings.tempK || ''
  };
  db.tubes.unshift(rec);
  logEvent('tube',
    `${rec.code} préparé — ${rec.sampleName} · ${expName(expId)}\n${rec.vMust} µL échantillon + ${rec.vBuf} µL tampon ${rec.buffer} ${f}X${rec.bufLot ? ` (lot ${rec.bufLot})` : ''} + ${rec.vD2o} µL D₂O → ${rec.d2oPct}% D₂O, ${rec.finPhos} mM${rec.ph != null ? ` · pH ${rec.ph}` : ''}${note ? `\n${note}` : ''}${problems || ''}`,
    rec.sampleId, { ref: rec.id, v: { s: 'tube', n: rec.code, ph: contentOf('b5x').ph } });
  if (phEl) phEl.value = '';
  if (noteEl) noteEl.value = '';
  return rec;
}

function renderAnalyses() {
  const box = document.getElementById('tubes-list');
  if (!box) return;
  const f = window._tubeFilter || 'ALL';
  document.getElementById('tube-total').textContent = db.tubes.length;
  renderRack();
  document.getElementById('tube-kpis').innerHTML = TUBE_STATUS.map(s => {
    const n = db.tubes.filter(t => t.status === s.id).length;
    return `<button class="kpi ${f === s.id ? 'active' : ''}" style="--sc:${s.c}" onclick="haptic();window._tubeFilter=(window._tubeFilter==='${s.id}'?'ALL':'${s.id}');renderAnalyses()"><b>${n}</b><span>${s.lbl}</span></button>`;
  }).join('');
  const q = (window._tubeQuery || '').toLowerCase().trim();
  const list = db.tubes.filter(t => (f === 'ALL' || t.status === f) &&
    (!q || `${t.code} ${t.sampleName} ${expName(t.exp)} ${t.note || ''} ${metaLine(t.meta)}`.toLowerCase().includes(q)));
  if (!list.length) {
    box.innerHTML = `<div class="empty-state">${db.tubes.length ? 'Aucun tube pour ce filtre.' : 'Aucun tube enregistré.<br>Validez un tube depuis l’onglet <strong>Tube</strong>.'}</div>`;
    return;
  }
  box.innerHTML = list.slice(0, 300).map(t => {
    const st = statusOf(t.status);
    const idx = TUBE_STATUS.indexOf(st);
    const nxt = TUBE_STATUS[(idx + 1) % TUBE_STATUS.length];
    const meta = metaLine(t.meta);
    return `
      <div class="rec" style="--sc:${st.c}" onclick="openTubeModal('${t.id}')">
        <div class="rec-head">
          <div style="min-width:0;">
            <div class="rec-code">${esc(t.code)}${t.position ? `<span class="rec-pos">#${esc(t.position)}</span>` : ''}</div>
            <div class="rec-title">${esc(t.sampleName)}</div>
          </div>
          <button class="status-pill" onclick="event.stopPropagation();advanceTube('${t.id}')">${st.lbl}<span>→ ${nxt.lbl}</span></button>
        </div>
        <div class="rec-meta">${esc(expName(t.exp))} · ${fmtStamp(t.ts)}${t.ph != null ? ` · pH ${t.ph}` : ''} · ${t.d2oPct}% D₂O</div>
        ${meta ? `<div class="rec-vine">${esc(meta)}</div>` : ''}
        ${t.note ? `<div class="rec-note">${esc(t.note)}</div>` : ''}
        <div class="status-track">${TUBE_STATUS.map((s, i) => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('')}</div>
      </div>`;
  }).join('');
}

function advanceTube(id) {
  const t = db.tubes.find(x => x.id === id);
  if (!t) return;
  const prev = t.status;
  const i = TUBE_STATUS.findIndex(s => s.id === t.status);
  t.status = TUBE_STATUS[(i + 1) % TUBE_STATUS.length].id;
  logEvent('status', `${t.code} : ${statusOf(prev).lbl} → ${statusOf(t.status).lbl}`, t.sampleId, { ref: t.id });
  haptic(12); save(); renderAnalyses();
}

function openTubeModal(id) {
  const t = db.tubes.find(x => x.id === id);
  if (!t) return;
  document.getElementById('tm-id').value = t.id;
  document.getElementById('tm-title').textContent = t.code;
  document.getElementById('tm-status').value = t.status;
  document.getElementById('tm-exp').value = t.exp;
  document.getElementById('tm-ph').value = t.ph != null ? t.ph : '';
  document.getElementById('tm-pos').value = t.position || '';
  document.getElementById('tm-note').value = t.note || '';
  document.getElementById('tm-info').innerHTML =
    `${esc(t.sampleName)}${metaLine(t.meta) ? `<br>${esc(metaLine(t.meta))}` : ''}<br>` +
    `${t.vMust} µL éch. + ${t.vBuf} µL ${esc(t.buffer)} ${t.factor}X + ${t.vD2o} µL D₂O${t.tubeVolUl ? ` (${t.tubeVolUl} µL)` : ''}<br>` +
    `${t.finPhos} mM · ${esc(t.refStd || 'DSS')} ${t.finDss} mM · NaN₃ ${t.finNan3} mM · ${t.d2oPct}% D₂O<br>` +
    (t.bufLot ? `Lot tampon ${esc(t.bufLot)}${t.bufExpiresAt ? ` · périme ${fmtDate(t.bufExpiresAt)}${t.bufExpiresAt < t.ts ? ' ⚠ périmé à la préparation' : ''}` : ''}<br>` : '') +
    `${fmtStamp(t.ts)}${t.operator ? ` · ${esc(t.operator)}` : ''}${t.spectro ? ` · ${esc(t.spectro)}` : ''}${t.tempK ? ` · ${esc(t.tempK)} K` : ''}`;
  document.getElementById('tubeModal').classList.add('open');
}

function saveTubeEdit() {
  const t = db.tubes.find(x => x.id === document.getElementById('tm-id').value);
  if (!t) return;
  const prev = t.status;
  t.status = document.getElementById('tm-status').value;
  t.exp = document.getElementById('tm-exp').value;
  const ph = document.getElementById('tm-ph').value.trim();
  t.ph = ph ? num(ph, null) : null;
  t.position = document.getElementById('tm-pos').value.trim();
  t.note = document.getElementById('tm-note').value.trim();
  logEvent('status', `${t.code} mis à jour${prev !== t.status ? ` : ${statusOf(prev).lbl} → ${statusOf(t.status).lbl}` : ''}${t.position ? ` · position ${t.position}` : ''}${t.note ? ` · ${t.note}` : ''}`, t.sampleId, { ref: t.id });
  save(); closeModal('tubeModal'); renderAnalyses(); haptic(12);
}

function deleteTube() {
  const id = document.getElementById('tm-id').value;
  const t = db.tubes.find(x => x.id === id);
  if (!t) return;
  const snap = JSON.stringify(db);
  db.tubes = db.tubes.filter(x => x.id !== id);
  logEvent('delete', `Enregistrement ${t.code} supprimé (volumes non restaurés)`, t.sampleId);
  save(); closeModal('tubeModal'); renderAnalyses();
  toast(`${t.code} supprimé`, () => restoreSnapshot(snap, 'Enregistrement restauré'));
}

// ---------- Cahier de laboratoire ----------
function renderSampleHistory(id) {
  const el = document.getElementById('edit-smp-history');
  if (!el) return;
  const tubes = db.tubes.filter(t => t.sampleId === id);
  const entries = db.journal.filter(e => e.sampleId === id).slice(0, 15);
  el.innerHTML = `<span class="eyebrow">Traçabilité</span>` +
    (tubes.length
      ? tubes.map(t => `<div class="hist-line"><span class="mono">${esc(t.code)}</span><span>${esc(expName(t.exp).split(' (')[0])}</span><span class="hist-st" style="color:${statusOf(t.status).c}">${statusOf(t.status).lbl}</span></div>`).join('')
      : `<div class="hist-empty">Aucun tube RMN pour cet échantillon.</div>`) +
    (entries.length ? `<div class="hist-j">${entries.map(e => `<div><b>${fmtStamp(e.ts)}</b>${esc(e.text.split('\n')[0])}</div>`).join('')}</div>` : '');
}

// ---------- Paramètres & exports ----------
function updateSetting(k, v) {
  db.settings[k] = k === 'tempK' ? num(v, '') : (k === 'warnDays' ? Math.max(0, num(v, 7)) : v);
  save();
  if (k === 'project') updateBrand();
  if (k === 'metaProfile') { renderMetaForm('new-smp'); renderSamplesPage(); }
  if (k === 'warnDays') { renderMothers(); renderProducts(); }
}
function updateBrand() {
  const el = document.getElementById('brand-sub');
  if (el) el.textContent = (db.settings.project || 'Paillasse').toUpperCase();
}
function renderBackupInfo() {
  const el = document.getElementById('backup-info');
  if (!el) return;
  const last = db.settings.lastExport;
  const old = !last || (Date.now() - last) > 7 * 864e5;
  el.className = 'backup-info' + (old ? ' warn' : '');
  el.textContent = last ? `Dernière sauvegarde : ${fmtStamp(last)}${old ? ' — à renouveler' : ''}` : '⚠ Aucune sauvegarde exportée. Les données ne vivent que dans ce navigateur.';
}
function downloadFile(name, content, mime) {
  // Page intégrée dans une autre (aperçu) : les téléchargements y sont bloqués, on propose la copie.
  if (window.self !== window.top) { showExport(name, content); return; }
  // Application installée sur téléphone : feuille de partage (Fichiers, Drive, mail…).
  try {
    const file = new File([content], name, { type: mime.split(';')[0] });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(e => { if (e.name !== 'AbortError') saveBlob(name, content, mime); });
      return;
    }
  } catch (e) {}
  saveBlob(name, content, mime);
}
function showExport(name, content) {
  document.getElementById('exportTitle').textContent = name;
  document.getElementById('export-text').value = content;
  document.getElementById('exportModal').classList.add('open');
}
function copyExport() {
  const ta = document.getElementById('export-text');
  navigator.clipboard.writeText(ta.value).then(() => toast('Copié'), () => { ta.focus(); ta.select(); toast('Sélectionné : copiez avec le menu du téléphone'); });
}
function saveBlob(name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
function toCsv(rows) {
  return '﻿' + rows.map(r => r.map(v => {
    const s = v == null ? '' : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n');
}
function exportSamplesCsv() {
  const rows = [['id', 'parent', 'nom', 'experience', ...META_ALL, 'stockage', 'traitement', 'volume_mL', 'initial_mL', 'tubes_RMN']];
  db.samples.forEach(s => {
    const parent = s.parentId ? (db.samples.find(p => p.id === s.parentId) || {}).name || s.parentId : '';
    rows.push([s.id, parent, s.name, s.experiment, ...META_ALL.map(f => s[f]), s.location, s.treatment, s.vol_mL, s.init_mL, s.tubesMade || 0]);
  });
  downloadFile(`buffermaker-echantillons-${fileStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  toast('CSV échantillons exporté');
}
function exportTubesCsv() {
  const rows = [['code', 'date', 'heure', 'echantillon', ...META_ALL, 'experience', 'statut', 'position', 'pH', 'V_tube_uL', 'facteur', 'tampon', 'lot_tampon', 'peremption_tampon', 'tampon_mM', 'reference', 'reference_mM', 'NaN3_mM', 'V_echantillon_uL', 'V_tampon_uL', 'V_D2O_uL', 'D2O_pct', 'operateur', 'spectrometre', 'T_K', 'remarque']];
  [...db.tubes].reverse().forEach(t => {
    const m = t.meta || {};
    rows.push([t.code, dayKey(t.ts), fmtTime(t.ts), t.sampleName, ...META_ALL.map(f => m[f]), expName(t.exp), statusOf(t.status).lbl, t.position, t.ph, t.tubeVolUl || 600, t.factor, t.buffer, t.bufLot, t.bufExpiresAt ? dayKey(t.bufExpiresAt) : '', t.finPhos, t.refStd || 'DSS', t.finDss, t.finNan3, t.vMust, t.vBuf, t.vD2o, t.d2oPct, t.operator, t.spectro, t.tempK, t.note]);
  });
  downloadFile(`buffermaker-tubes-${fileStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  toast('Feuille des tubes exportée');
}
function exportSolutionsCsv() {
  const rows = [['lot', 'nom', 'produit', 'CAS', 'concentration', 'unite', 'C_M', 'volume_mL', 'quantite', 'purete_pct', 'conservation', 'prepare_le', 'perime_le', 'statut', 'operateur']];
  [['b5x'], ['phos'], ['dss'], ['nan3'], ['d2o']].forEach(([k]) => {
    const s = db.stocks[k];
    rows.push([s.lot, stockName(k), '', '', '', '', '', s.vol, '', '', storageLbl(s.storage), s.preparedAt ? dayKey(s.preparedAt) : '', s.expiresAt ? dayKey(s.expiresAt) : '', stockStatus(k).state, '']);
  });
  db.solutions.forEach(x => {
    const p = productById(x.productId) || {};
    rows.push([x.lot, x.name, x.recipeId ? x.composition : (p.name || x.productId), p.cas || '', x.conc, x.unit, x.C_M, x.vol_mL, x.amount, x.purity, storageLbl(x.storage), dayKey(x.preparedAt), x.expiresAt ? dayKey(x.expiresAt) : '', BMChem.expiryStatus(x.expiresAt, now(), db.settings.warnDays).state, x.operator]);
  });
  downloadFile(`buffermaker-solutions-${fileStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  toast('Inventaire des solutions exporté');
}

// ==================== PRODUITS : pesée, inventaire, base, stabilité ====================
const CONC_UNITS = ['M', 'mM', 'µM', 'g/L', 'mg/mL', '%w/v'];
const UNIT_LBL = { 'M': 'M', 'mM': 'mM', 'µM': 'µM', 'g/L': 'g/L', 'mg/mL': 'mg/mL', '%w/v': '% m/v' };

function ensureWeigh() {
  db.weigh = { productId: 'nacl', conc: 1, unit: 'M', vol: 50, purity: 100, storage: 'c4', ...(db.weigh || {}) };
  if (!productById(db.weigh.productId)) db.weigh.productId = 'nacl';
}
function productOptions(sel) {
  const groups = {};
  allProducts().forEach(p => { (groups[p.group || 'Autres'] = groups[p.group || 'Autres'] || []).push(p); });
  return Object.entries(groups).map(([g, list]) =>
    `<optgroup label="${esc(g)}">${list.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
}
function productInfoHtml(p) {
  const prof = stabProfile(p.stab);
  return `<div class="prod-info">
      <div><b>${esc(p.formula || '')}</b>${p.cas ? ` · CAS ${esc(p.cas)}` : ''} ${p.mix ? ' · à peser en g/L' : ` · MW ${p.mw} g/mol`}${p.kind === 'liquid' ? ` · ρ ${p.density} g/mL${p.assay < 100 ? ` · titre ${p.assay} %` : ''}` : ''}</div>
      ${p.ghs ? `<div class="ghs">⚠ ${esc(p.ghs)}</div>` : ''}
      ${p.note ? `<div class="prod-note">${esc(p.note)}</div>` : ''}
      <div class="prod-note">Stabilité en solution : ${esc(prof.lbl)}</div>
    </div>`;
}
function renderProducts() {
  if (!document.getElementById('v-products')) return;
  ensureWeigh(); renderWeigh(); renderSolutions(); renderProductList(); renderStabTable(); renderNewProductForm();
}
function renderWeigh() {
  const w = db.weigh;
  const p = productById(w.productId);
  document.getElementById('w-product').innerHTML = productOptions(w.productId);
  document.getElementById('w-info').innerHTML = productInfoHtml(p);
  document.getElementById('w-conc').value = w.conc;
  document.getElementById('w-unit').innerHTML = CONC_UNITS.map(u => `<option value="${u}" ${u === w.unit ? 'selected' : ''}>${UNIT_LBL[u]}</option>`).join('');
  document.getElementById('w-vol').value = w.vol;
  document.getElementById('w-purity').value = w.purity;
  document.getElementById('w-purity-lbl').textContent = p.kind === 'liquid' ? 'Pureté (%) — titre en base' : 'Pureté (%)';
  document.getElementById('w-storage').innerHTML = storageOpts(w.storage);
  calcWeigh();
}
function setWeigh(k, v) {
  ensureWeigh();
  if (k === 'conc' || k === 'vol' || k === 'purity') {
    const n = num(v, NaN);
    if (isNaN(n) || n < 0 || (k === 'purity' && (n <= 0 || n > 100))) return;
    db.weigh[k] = n;
    save(); calcWeigh(); return;
  }
  db.weigh[k] = v;
  if (k === 'productId') db.weigh.purity = 100;
  save(); renderWeigh();
}
function calcWeigh() {
  const w = db.weigh, p = productById(w.productId);
  const res = document.getElementById('w-result');
  if (p.mix && /M$/.test(w.unit)) { w.unit = 'g/L'; document.getElementById('w-unit').value = 'g/L'; }
  const C_M = BMChem.toMolar(w.conc, w.unit, p.mw);
  const a = BMChem.amountFor(p, C_M, w.vol, w.purity);
  const prof = stabProfile(p.stab);
  const days = BMChem.shelfLifeDays(prof, w.storage);
  const xp = BMChem.expiryFrom(now(), days);
  const qtyTxt = a.kind === 'liquid' ? fmtVol(a.volumeUl / 1000) : fmtMg(a.massMg);
  const concTxt = p.mix ? `${w.conc} ${w.unit}` : C_M >= 0.1 ? `${+C_M.toFixed(4)} M` : (C_M >= 1e-4 ? `${+(C_M * 1e3).toFixed(3)} mM` : `${+(C_M * 1e6).toFixed(2)} µM`);
  let html = staticStep(`${a.kind === 'liquid' ? 'Prélever' : 'Peser'} ${esc(p.name)}`, `${concTxt} · q.s.p. ${w.vol} mL${w.purity < 100 ? ` · corrigé ${w.purity} %` : ''}`, qtyTxt, 'var(--phos)');
  html += staticStep('Durée de vie', `${esc(storageLbl(w.storage))}${xp ? ` · périme le ${fmtDate(xp)}` : ''}`, days ? `${days} j` : '—', days ? 'var(--accent)' : 'var(--danger)');
  if (a.kind === 'solid' && a.massMg > 0 && a.massMg < 10) html += `<div class="hz">Masse &lt; 10 mg : l'incertitude de pesée devient importante. Préparer une solution plus concentrée puis diluer.</div>`;
  if (!days) html += `<div class="hz">Conservation déconseillée dans cette condition pour ce produit.</div>`;
  if (prof.note) html += `<div class="lot-note">${esc(prof.note)}</div>`;
  res.innerHTML = html;
  window._weigh = { p, C_M, a, qtyTxt, days, xp };
  drawWeighHero();
}
function saveWeighedSolution() {
  const k = window._weigh, w = db.weigh;
  if (!k || !(w.vol > 0) || !(w.conc > 0)) { toast('Concentration et volume requis'); return; }
  if (!k.days) { toast('Choisir une conservation compatible'); return; }
  const lbl = document.getElementById('w-label');
  const lot = nextLot('S');
  const sol = {
    id: uid('sol_'), lot, productId: k.p.id,
    name: (lbl && lbl.value.trim()) || `${k.p.name} ${w.conc} ${w.unit === 'M' ? 'M' : UNIT_LBL[w.unit]}`,
    conc: w.conc, unit: w.unit, C_M: +k.C_M.toPrecision(6), vol_mL: w.vol, init_mL: w.vol, amount: k.qtyTxt, purity: w.purity,
    storage: w.storage, preparedAt: now(), expiresAt: k.xp, operator: db.settings.operator || ''
  };
  db.solutions.unshift(sol);
  logEvent('solution', `Solution ${sol.name} (lot ${lot}) : ${sol.amount} de ${k.p.name}${k.p.cas ? ` [CAS ${k.p.cas}]` : ''} q.s.p. ${w.vol} mL${w.purity < 100 ? `, pureté ${w.purity} %` : ''}\nConservation ${storageLbl(w.storage)} · péremption ${fmtDate(k.xp)}`, null, { ref: sol.id, v: { s: 'bottle', n: solShort(sol), ph: null } });
  if (lbl) lbl.value = '';
  save(); renderSolutions(); haptic([12, 40, 18]);
  toast(`${sol.name} · lot ${lot}`);
  shelve(sol.id);
}
function renderSolutions() {
  const box = document.getElementById('sol-list');
  if (!box) return;
  document.getElementById('sol-count').textContent = db.solutions.length;
  if (!db.solutions.length) {
    box.innerHTML = `<div class="more-note">Aucune solution enregistrée. Enregistrez une pesée ci-dessus ou une recette.</div>`;
    return;
  }
  const list = [...db.solutions].sort((a, b) => (a.expiresAt || Infinity) - (b.expiresAt || Infinity));
  box.innerHTML = list.map(x => `
    <div class="sol-row">
      <div style="min-width:0;flex:1;">
        <div class="sol-name">${esc(x.name)}</div>
        <div class="sol-meta">${esc(x.lot)}${x.ph ? ` · pH ${esc(x.ph)}` : ''} · ${esc(storageLbl(x.storage, true))} · préparé ${fmtDate(x.preparedAt)} · périme ${fmtDate(x.expiresAt)}</div>
      </div>
      <div class="sol-right">
        ${expiryBadge(x.expiresAt)}
        <input class="sol-vol" type="text" inputmode="decimal" value="${x.vol_mL}" aria-label="Volume restant (mL)" onchange="setSolutionVol('${x.id}', this.value)"><small>mL</small>
        <button class="btn-ghost" onclick="openUseSolution('${x.id}')">Utiliser</button>
        <button class="btn-ghost icon del" aria-label="Éliminer" onclick="discardSolution('${x.id}')"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
      </div>
    </div>`).join('');
}
function setSolutionVol(id, v) {
  const x = db.solutions.find(s => s.id === id), n = num(v, NaN);
  if (!x || isNaN(n) || n < 0) return;
  logEvent('edit', `Stock corrigé : ${x.name} (lot ${x.lot}) ${fmtMl(x.vol_mL)} → ${fmtMl(n)}`);
  x.vol_mL = n; save(); renderSolutions();
}
function discardSolution(id) {
  const x = db.solutions.find(s => s.id === id);
  if (!x) return;
  const snap = JSON.stringify(db);
  const st = BMChem.expiryStatus(x.expiresAt, now(), db.settings.warnDays).state;
  db.solutions = db.solutions.filter(s => s.id !== id);
  logEvent('delete', `Solution éliminée : ${x.name} (lot ${x.lot})${st === 'expired' ? ' — périmée' : ''}`);
  save(); renderSolutions();
  toast(`${x.name} éliminée`, () => restoreSnapshot(snap, 'Solution restaurée'));
}
function renderProductList() {
  const box = document.getElementById('prod-list');
  if (!box) return;
  const q = (window._prodQuery || '').toLowerCase().trim();
  const all = allProducts();
  document.getElementById('prod-count').textContent = all.length;
  const list = all.filter(p => !q || `${p.name} ${p.formula} ${p.cas} ${p.group}`.toLowerCase().includes(q));
  box.innerHTML = list.length ? list.map(p => `
    <div class="prod-row" onclick="haptic();setWeigh('productId','${p.id}');window.scrollTo({top:0,behavior:'smooth'})">
      <div style="min-width:0;flex:1;">
        <div class="prod-name">${esc(p.name)}${p.custom ? ' <span class="tag">perso.</span>' : ''}</div>
        <div class="prod-sub">${esc(p.formula || '')}${p.cas ? ` · ${esc(p.cas)}` : ''} · ${esc(p.group || '')}${p.ghs ? ` · <span class="ghs-inline">⚠ ${esc(p.ghs)}</span>` : ''}</div>
      </div>
      <div class="prod-mw">${p.mix ? '' : `${p.mw}<small>g/mol</small>`}</div>
      ${p.custom ? `<button class="btn-ghost icon del" aria-label="Supprimer" onclick="event.stopPropagation();deleteCustomProduct('${p.id}')"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>` : ''}
    </div>`).join('') : `<div class="more-note">Aucun produit ne correspond.</div>`;
}
function renderNewProductForm() {
  const sel = document.getElementById('np-stab');
  if (sel && !sel.options.length) sel.innerHTML = Object.entries(STABILITY).map(([id, s]) => `<option value="${id}">${esc(s.lbl)}</option>`).join('');
}
function addCustomProduct() {
  const v = id => document.getElementById(id).value.trim();
  const name = v('np-name'), mw = num(v('np-mw'), NaN), kind = v('np-kind');
  const density = num(v('np-density'), NaN), assay = num(v('np-assay'), 100);
  if (!name) { toast('Nom requis'); return; }
  if (!(mw > 0)) { toast('Masse molaire invalide'); return; }
  if (kind === 'liquid' && !(density > 0)) { toast('Masse volumique requise pour un liquide'); return; }
  const id = uid('u_');
  const p = { id, family: id, custom: true, group: v('np-group') || 'Personnalisés', name, formula: v('np-formula'), cas: v('np-cas'), mw, kind,
    density: kind === 'liquid' ? density : undefined, assay: assay > 0 && assay <= 100 ? assay : 100, stab: v('np-stab') || 'generic', ghs: v('np-ghs'), note: '' };
  db.customProducts.push(p);
  logEvent('product', `Produit ajouté : ${name}${p.cas ? ` (CAS ${p.cas})` : ''} · MW ${mw} g/mol`);
  ['np-name', 'np-formula', 'np-cas', 'np-mw', 'np-density', 'np-ghs'].forEach(i => { document.getElementById(i).value = ''; });
  db.weigh.productId = id;
  save(); renderProducts(); toast(`${name} ajouté`);
}
function deleteCustomProduct(id) {
  const p = db.customProducts.find(x => x.id === id);
  if (!p) return;
  const snap = JSON.stringify(db);
  db.customProducts = db.customProducts.filter(x => x.id !== id);
  logEvent('delete', `Produit supprimé : ${p.name}`);
  ensureWeigh(); save(); renderProducts();
  toast(`${p.name} supprimé`, () => restoreSnapshot(snap, 'Produit restauré'));
}
function renderStabTable() {
  const box = document.getElementById('stab-table');
  if (!box) return;
  const keys = ['rt', 'c4', 'm20', 'm80'];
  box.innerHTML = `<div class="stab-grid stab-head"><span>Profil</span>${keys.map(k => `<span>${esc(storageLbl(k, true))}</span>`).join('')}</div>` +
    Object.keys(STABILITY).map(id => {
      const p = stabProfile(id), ov = db.stabilityOverrides[id];
      return `<div class="stab-grid">
        <span class="stab-lbl">${esc(p.lbl)}${ov ? ` <button class="stab-reset" onclick="resetStab('${id}')">défaut</button>` : ''}</span>
        ${keys.map(k => `<input type="text" inputmode="numeric" class="${ov && k in ov ? 'ov' : ''}" value="${typeof p[k] === 'number' ? p[k] : ''}" placeholder="—" aria-label="${esc(p.lbl)} ${esc(storageLbl(k))} (jours)" onchange="setStab('${id}','${k}',this.value)">`).join('')}
      </div>`;
    }).join('');
}
function setStab(id, k, raw) {
  const v = raw.trim() === '' ? null : Math.round(num(raw, NaN));
  if (v !== null && !(v > 0)) { renderStabTable(); return; }
  db.stabilityOverrides[id] = { ...(db.stabilityOverrides[id] || {}), [k]: v };
  logEvent('edit', `Stabilité « ${STABILITY[id].lbl} » · ${storageLbl(k)} : ${v == null ? 'déconseillé' : `${v} j`}`);
  save(); renderStabTable(); calcWeigh(); calc5X();
}
function resetStab(id) {
  delete db.stabilityOverrides[id];
  logEvent('edit', `Stabilité « ${STABILITY[id].lbl} » : valeurs par défaut restaurées`);
  save(); renderStabTable(); calcWeigh(); calc5X();
}
function importJson(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const p = JSON.parse(r.result);
      if (!p || !Array.isArray(p.samples) || !p.stocks) throw new Error('format');
      askConfirm('Remplacer les données actuelles ?', [`Fichier : ${file.name}`, `${p.samples.length} échantillons · ${(p.tubes || []).length} tubes · ${(p.journal || []).length} entrées de cahier`], 'Remplacer', () => {
      try {
      const snap = JSON.stringify(db);
      const d = defaultDb();
      const stocks = {};
      for (const k of Object.keys(d.stocks)) stocks[k] = { ...d.stocks[k], ...((p.stocks || {})[k] || {}), color: d.stocks[k].color };
      db = { ...d, ...p, stocks, collapsedParents: p.collapsedParents || {}, params: { ...d.params, ...(p.params || {}) }, motherCalc: { ...d.motherCalc, ...(p.motherCalc || {}) } };
      db.samples = p.samples.map(s => ({ experiment: '', ...s }));
      if (p.photos && typeof p.photos === 'object') Photos.restore(p.photos);
      delete db.photos;
      ensureDb();
      logEvent('edit', `Données restaurées depuis ${file.name}`);
      save(); refreshAll();
      toast('Sauvegarde restaurée', () => restoreSnapshot(snap, 'Restauration annulée'));
      } catch (e) { toast('Fichier de sauvegarde invalide'); }
      });
    } catch (e) { toast('Fichier de sauvegarde invalide'); }
    input.value = '';
  };
  r.readAsText(file);
}

function initExtras() {
  const opts = sel => NMR_EXPS.map(e => `<option value="${e.id}" ${sel === e.id ? 'selected' : ''}>${e.name}</option>`).join('');
  const te = document.getElementById('tube-nmr-exp');
  if (te) te.innerHTML = opts(db.params.nmrExp);
  const tme = document.getElementById('tm-exp');
  if (tme) tme.innerHTML = opts('');
  const tms = document.getElementById('tm-status');
  if (tms) tms.innerHTML = TUBE_STATUS.map(s => `<option value="${s.id}">${s.lbl}</option>`).join('');
  const sn = document.getElementById('note-snips');
  if (sn) sn.innerHTML = NOTE_SNIPPETS.map((s, i) => `<button onclick="insertSnippet(${i})">${esc(s)}</button>`).join('');
  const mp = document.getElementById('set-meta-profile');
  if (mp) mp.innerHTML = Object.entries(META_PROFILES).map(([id, p]) => `<option value="${id}" ${id === db.settings.metaProfile ? 'selected' : ''}>${esc(p.lbl)}</option>`).join('');
  renderMetaForm('new-smp');
  [['set-operator', 'operator'], ['set-project', 'project'], ['set-spectro', 'spectro'], ['set-temp', 'tempK'], ['set-warn', 'warnDays']].forEach(([id, k]) => {
    const el = document.getElementById(id);
    if (el) el.value = db.settings[k] == null ? '' : db.settings[k];
  });
  updateBrand(); renderBackupInfo();
}

// Init
document.getElementById('finPhos').value = db.params.finPhos;
document.getElementById('finDss').value = db.params.finDss;
document.getElementById('finNan3').value = db.params.finNan3;
document.getElementById('bufFactor').value = db.params.factor;
document.getElementById('tubeD2oPctIn').value = db.params.tubeD2oPct != null ? db.params.tubeD2oPct : 10;
document.getElementById('bufD2oPctIn').value = db.params.bufD2oPct || 0;
syncInputsFromDb();
updateLabels();
renderSampleSelector();
calcTube();
initExtras();
keepAwake(true);
document.addEventListener('visibilitychange', () => { const v = document.querySelector('.view.active'); if (v && document.visibilityState === 'visible') keepAwake(['v-tube', 'v-5x', 'v-recipes', 'v-products'].includes(v.id)); });
if (_loadError) askConfirm('Données illisibles', ['Les données enregistrées étaient abîmées. Une copie a été mise de côté, rien n’a été écrasé.', 'Restaurez votre dernière sauvegarde dans Réglages.'], 'Compris', () => {});
// ---------- Application installée : hors ligne + stockage persistant ----------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }).catch(() => {});
}
