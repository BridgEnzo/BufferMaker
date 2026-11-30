/*
 * BufferMaker — interface de paillasse (préparation de tampons, tubes RMN, échantillons,
 * inventaire des solutions, cahier de laboratoire).
 * Copyright (C) 2026 BridgEnzo — GPL-3.0-or-later (voir LICENSE).
 *
 * Dépend de js/products.js (BMData) et js/chem.js (BMChem), chargés avant ce fichier.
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
    samples: [
      { id: 's_test_500', parentId: null, name: 'Échantillon-Test', experiment: 'Stock mère', vol_mL: 400.0, init_mL: 500.0, location: 'Congélateur -80°C', treatment: 'Brut', tubesMade: 0 },
      { id: 's_test_4c', parentId: 's_test_500', name: 'Échantillon-Test · Aliq 4°C', experiment: 'RMN à 24h', vol_mL: 50.0, init_mL: 50.0, location: 'Chambre froide 4°C', treatment: 'Brut', tubesMade: 0 },
      { id: 's_test_80c', parentId: 's_test_500', name: 'Échantillon-Test · Aliq -80°C', experiment: 'RMN T0', vol_mL: 50.0, init_mL: 50.0, location: 'Congélateur -80°C', treatment: 'Brut', tubesMade: 0 }
    ],
    collapsedParents: {},
    activeSampleId: 's_test_4c',
    expFilter: 'ALL',
    bufferSystemId: 'phosphate',
    motherCalc: {
      vol_mL: 10, conc_M: 1.5, ph: 7.0, d2o_pct: 0,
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
try {
  const raw = localStorage.getItem(STORE_KEY) || LEGACY_KEYS.map(k => localStorage.getItem(k)).find(Boolean);
  if (raw) {
    const p = JSON.parse(raw);
    db = {
      ...defaultDb(),
      ...p,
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
} catch(e) {}

if (!BUFFER_SYSTEMS[db.bufferSystemId]) db.bufferSystemId = 'phosphate';
ensureDb();

function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch(e) {} }
function num(v, fb = 0) { const n = parseFloat(String(v).replace(',', '.').trim()); return isNaN(n) ? fb : n; }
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

function go(id, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('active', (b.dataset.views || '').split(' ').includes(id)));
  document.getElementById('v-' + id).classList.add('active');
  if (id === '5x' || id === 'mothers' || id === 'products') window._lastSol = id;
  window.scrollTo(0, 0);
  if (id === 'tube') { renderSampleSelector(); calcTube(); }
  if (id === 'samples') renderSamplesPage();
  if (id === '5x') { updateLabels(); calc5X(); }
  if (id === 'mothers') renderMothers();
  if (id === 'products') renderProducts();
  if (id === 'analyses') renderAnalyses();
  if (id === 'journal') renderJournal();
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
    document.getElementById('asb-tags').innerHTML = `<span class="tag">Créer un échantillon</span>`;
    updateTopCounter();
    return;
  }
  sel.innerHTML = db.samples.map(s => {
    const expLabel = s.experiment ? ` [${s.experiment}]` : '';
    return `<option value="${s.id}" ${active && s.id === active.id ? 'selected' : ''}>${s.name}${expLabel}</option>`;
  }).join('');
  if (active) {
    document.getElementById('asb-vol-ml').textContent = `${active.vol_mL.toFixed(1)} mL`;
    const loc = active.location || 'Non précisé';
    const cls = loc.includes('-80') || loc.includes('-20') ? 'frozen' : (loc.includes('4°') ? 'cold' : '');
    const expTag = active.experiment ? `<span class="tag exp">${active.experiment}</span> ` : '';
    document.getElementById('asb-tags').innerHTML = `${expTag}<span class="tag ${cls}">${loc}</span> <span class="tag">${active.treatment || 'Brut'}</span>${metaLine(active) ? ` <span class="tag vine">${esc(metaLine(active))}</span>` : ''}`;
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

  const totalH = 72;
  const hD2o = (vD2o / V) * totalH;
  const hBuf = Math.min(totalH - hD2o, (vBuf / V) * totalH);
  const hMust = Math.max(0, totalH - hD2o - hBuf);
  document.getElementById('tube-svg-d2o').setAttribute('y', 86 - hD2o);
  document.getElementById('tube-svg-d2o').setAttribute('height', hD2o);
  document.getElementById('tube-svg-buf').setAttribute('y', 86 - hD2o - hBuf);
  document.getElementById('tube-svg-buf').setAttribute('height', hBuf);
  document.getElementById('tube-svg-must').setAttribute('y', 14);
  document.getElementById('tube-svg-must').setAttribute('height', hMust);
  const bottomEl = document.getElementById('tube-svg-bottom');
  if (bottomEl) bottomEl.setAttribute('fill', hD2o > 0.05 ? 'url(#gD2o)' : (hBuf > 0.05 ? 'url(#gBuf)' : 'url(#gMust)'));

  document.getElementById('hero-must').textContent = `${vMust.toFixed(0)} µL (${((vMust/V)*100).toFixed(0)}%)`;
  document.getElementById('hero-buf-lbl').textContent = sys.shortName;
  document.getElementById('hero-buf').textContent = `${db.params.finPhos} mM`;
  document.getElementById('hero-add').textContent = `${db.params.finDss} · ${db.params.finNan3} mM`;
  document.getElementById('hero-add-lbl').textContent = `${refName()} · NaN₃`;
  document.getElementById('hero-vol').textContent = `${V} µL`;
  [['tube-grad-1', V], ['tube-grad-2', V * 2 / 3], ['tube-grad-3', V / 3]].forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.textContent = Math.round(v); });

  let warn = '';
  if (vMust <= 0) warn = `Facteur ${f}X trop faible.`;
  else if (active && vMust > active.vol_mL * 1000) warn = `Volume insuffisant (${active.vol_mL.toFixed(2)} mL restants).`;
  else if (stockStatus('b5x').state === 'expired') warn = `Tampon ${f}X périmé (${fmtDate(stockExpiry('b5x'))}) — préparer un nouveau lot.`;
  else if (vD2o > 0.05 && stockStatus('d2o').state === 'expired') warn = `D₂O périmé (${fmtDate(stockExpiry('d2o'))}) — ouvrir un nouveau flacon.`;
  const wEl = document.getElementById('tube-warn');
  wEl.style.display = warn ? 'block' : 'none';
  wEl.textContent = warn;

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

  document.getElementById('tube-steps').innerHTML = stepsHtml(rows, 'calcTube', 'btn-tube-done');

  window._tube = { V, f, sys, vBuf, vMust, vD2o, vD2oFromBuf, bufD2oPct, finalD2oPct };
}

function finishTube() {
  const snap = JSON.stringify(db);
  const f = db.params.factor || 5;
  const vBuf_mL = ((db.params.tubeVolUl || 600) / f) / 1000;
  const vMust_mL = window._tube ? window._tube.vMust / 1000 : 0.42;
  const vD2o_mL = window._tube ? window._tube.vD2o / 1000 : 0.06;
  const active = getActiveSample();
  if (active) {
    active.vol_mL = Math.max(0, +(active.vol_mL - vMust_mL).toFixed(3));
    active.tubesMade = (active.tubesMade || 0) + 1;
  }
  db.stocks.b5x.vol = Math.max(0, +((db.stocks.b5x.vol || 0) - vBuf_mL).toFixed(3));
  if (vD2o_mL > 0) {
    db.stocks.d2o.vol = Math.max(0, +((db.stocks.d2o.vol || 0) - vD2o_mL).toFixed(3));
  }
  const rec = createTubeRecord(active, f);
  db.checked = {};
  save(); renderSampleSelector(); calcTube();
  const btn = document.getElementById('btn-tube-done');
  btn.textContent = `✓ Tube #${active ? active.tubesMade : ''} enregistré`;
  flashBtn(btn);
  toast(`${rec.code} enregistré`, () => restoreSnapshot(snap, 'Tube annulé, volumes restaurés'));
  setTimeout(() => btn.textContent = "Valider ce tube RMN", 1200);
}

// ==================== 2. ÉCHANTILLONS ====================
function toggleParentStack(parentId, ev) {
  if (ev) ev.stopPropagation();
  db.collapsedParents[parentId] = !db.collapsedParents[parentId];
  save();
  renderSamplesPage();
}

function renderSampleCardHtml(s, active, isChild, childrenCount) {
  const isAct = active && s.id === active.id;
  const cap = Math.max(s.init_mL || 0, s.vol_mL, 0.01);
  const pct = Math.max(0, Math.min(100, Math.round((s.vol_mL / cap) * 100)));
  const isCollapsed = !!db.collapsedParents[s.id];

  const expTag = s.experiment ? `<span class="tag exp">${s.experiment}</span>` : '';
  const stackBtn = childrenCount > 0
    ? `<button class="stack-btn" onclick="toggleParentStack('${s.id}', event)">${isCollapsed ? `▸ ${childrenCount} aliquote${childrenCount > 1 ? 's' : ''}` : `▾ Masquer (${childrenCount})`}</button>`
    : '';
  const line2 = (expTag || stackBtn) ? `<div class="smp-exp-line">${expTag}${stackBtn}</div>` : '';

  // Tube Falcon : intérieur de y=6 à y=42 (36 unités)
  const cid = 'fc_' + String(s.id).replace(/[^a-zA-Z0-9_-]/g, '');
  const lh = pct * 0.36;
  const ly = 42 - lh;
  return `
    <div class="smp-card ${isAct ? 'active' : ''} ${isChild ? 'child' : ''}">
      <div class="smp-left" onclick="haptic();db.activeSampleId='${s.id}';save();renderSamplesPage();">
        <svg width="26" height="48" viewBox="0 0 24 44" style="flex-shrink:0;overflow:visible;">
          <defs><clipPath id="${cid}"><path d="M5 6 L19 6 L19 32 L13.2 41.6 Q12 43 10.8 41.6 L5 32 Z"/></clipPath></defs>
          <rect x="3.5" y="0.5" width="17" height="5.5" rx="1.4" fill="${isChild ? '#1c64d6' : '#3a3d44'}"/>
          <path d="M5 6 L19 6 L19 32 L13.2 41.6 Q12 43 10.8 41.6 L5 32 Z" fill="#f6f7f8"/>
          <g clip-path="url(#${cid})">
            <rect x="4" y="${ly}" width="16" height="${lh + 2}" style="fill:var(--must);opacity:.78"/>
            ${pct > 2 ? `<path d="M4 ${ly - 0.6} Q12 ${ly + 1.2} 20 ${ly - 0.6} L20 ${ly + 0.4} L4 ${ly + 0.4} Z" style="fill:var(--must);opacity:.78"/>` : ''}
          </g>
          <g stroke="#a9adb4" stroke-width=".4"><line x1="15" y1="12" x2="18" y2="12"/><line x1="16.5" y1="17" x2="18" y2="17"/><line x1="15" y1="22" x2="18" y2="22"/><line x1="16.5" y1="27" x2="18" y2="27"/></g>
          <path d="M5 6 L19 6 L19 32 L13.2 41.6 Q12 43 10.8 41.6 L5 32 Z" fill="none" stroke="#8f949c" stroke-width=".9"/>
          <rect x="6.6" y="8" width="1.4" height="22" rx=".7" fill="#fff" opacity=".65"/>
        </svg>
        <div style="min-width:0;">
          <div class="smp-title">${s.name}</div>
          ${line2}
          ${metaLine(s) ? `<div class="smp-vine">${esc(metaLine(s))}</div>` : ''}
          <div class="smp-meta">${s.location || '—'} · ${s.treatment || 'Brut'} · ${s.tubesMade} tube${s.tubesMade > 1 ? 's' : ''}</div>
        </div>
      </div>
      <div class="smp-right">
        <span class="vol-badge">${s.vol_mL.toFixed(1)}<small>mL</small></span>
        <div class="smp-btns">
          <button class="btn-ghost" onclick="openAliquotModal('${s.id}')">Aliquoter</button>
          <button class="btn-ghost icon" aria-label="Modifier" onclick="openEditSampleModal('${s.id}')"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5l3 3L6 13H3v-3z"/></svg></button>
          <button class="btn-ghost icon del" aria-label="Supprimer" onclick="openDeleteSampleModal('${s.id}')"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
        </div>
      </div>
    </div>
  `;
}

function renderSamplesPage() {
  const totalVol = db.samples.reduce((a, s) => a + s.vol_mL, 0);
  document.getElementById('stat-smp-count').textContent = db.samples.length;
  document.getElementById('stat-smp-vol').textContent = `${totalVol.toFixed(0)} mL`;
  updateTopCounter();

  const exps = [...new Set(db.samples.map(s => (s.experiment || '').trim()).filter(Boolean))];
  if (db.expFilter !== 'ALL' && !exps.includes(db.expFilter)) db.expFilter = 'ALL';
  const filterBar = document.getElementById('exp-filter-bar');
  if (exps.length) {
    filterBar.style.display = 'flex';
    filterBar.innerHTML = [
      `<button class="exp-chip ${db.expFilter === 'ALL' ? 'active' : ''}" onclick="db.expFilter='ALL';renderSamplesPage()">Tous (${db.samples.length})</button>`,
      ...exps.map(e => {
        const cnt = db.samples.filter(s => (s.experiment || '').trim() === e).length;
        const safeE = e.replace(/'/g, "\\'");
        return `<button class="exp-chip ${db.expFilter === e ? 'active' : ''}" onclick="db.expFilter='${safeE}';renderSamplesPage()">${e} (${cnt})</button>`;
      })
    ].join('');
  } else {
    filterBar.style.display = 'none';
  }

  const active = getActiveSample();
  if (!db.samples.length) {
    document.getElementById('samples-list').innerHTML = `<div class="empty-state">Aucun échantillon. Appuyez sur <strong>+ Nouveau</strong> pour en créer un.</div>`;
    return;
  }

  const q = (window._smpQuery || '').toLowerCase().trim();
  if (db.expFilter !== 'ALL' || q) {
    const filtered = db.samples.filter(s => (db.expFilter === 'ALL' || (s.experiment || '').trim() === db.expFilter) && (!q || sampleHaystack(s).includes(q)));
    document.getElementById('samples-list').innerHTML = filtered.length
      ? filtered.map(s => renderSampleCardHtml(s, active, false, 0)).join('')
      : `<div class="empty-state">Aucun échantillon ne correspond.</div>`;
    return;
  }

  const roots = db.samples.filter(s => !s.parentId || !db.samples.some(p => p.id === s.parentId));
  document.getElementById('samples-list').innerHTML = roots.map(root => {
    const children = db.samples.filter(c => c.parentId === root.id);
    const isCollapsed = !!db.collapsedParents[root.id];
    const hasStack = children.length > 0 && isCollapsed;
    const rootHtml = renderSampleCardHtml(root, active, false, children.length);
    const childrenHtml = (!isCollapsed && children.length > 0)
      ? children.map(c => renderSampleCardHtml(c, active, true, 0)).join('')
      : '';
    return `<div class="smp-group ${hasStack ? 'has-stack' : ''}">${rootHtml}${childrenHtml}</div>`;
  }).join('');
}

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
  document.getElementById('new-smp-box').classList.remove('open');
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
  document.getElementById('aliq-preview').textContent = `Prélèvement : ${tot.toFixed(1)} mL / ${p.vol_mL.toFixed(1)} mL`;
  const w = document.getElementById('aliq-warn');
  if (tot > p.vol_mL + 0.001) { w.style.display = 'block'; w.textContent = 'Volume insuffisant.'; }
  else w.style.display = 'none';
}

function confirmAliquot() {
  const p = db.samples.find(x => x.id === window._aliqParentId);
  if (!p) return;
  const vol = Math.max(0.01, num(document.getElementById('aliq-vol').value, 0));
  const qty = Math.max(1, parseInt(document.getElementById('aliq-qty').value, 10) || 1);
  if (vol * qty > p.vol_mL + 0.001) return;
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
  logEvent('aliquot', `${qty} aliquote${qty > 1 ? 's' : ''} de ${vol} mL prélevée${qty > 1 ? 's' : ''} sur ${p.name} → ${loc}${exp ? ` [${exp}]` : ''} (reste ${p.vol_mL.toFixed(1)} mL)`, p.id);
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
  save(); closeModal('editSampleModal'); renderSamplesPage();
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
  document.getElementById('buf-card-title').textContent = `Préparation Tampon ${sys.shortName} ${f}X${d2oTxt}`;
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
  const mother_mM = (db.motherCalc.conc_M || 1.5) * 1000;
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
  const vDss = (sDss / (db.motherCalc.dss_mM || 100)) * V_mL;
  const vNan3 = (sNan3 / (db.motherCalc.nan3_mM || 100)) * V_mL;
  const vD2o = (bufD2oPct / 100) * V_mL;
  const vH2o = V_mL - (vPhos + vDss + vNan3 + vD2o);

  const svgD2o = document.getElementById('b5x-svg-d2o');
  if (svgD2o) {
    const hD2o = Math.min(44, (bufD2oPct / 100) * 44);
    svgD2o.setAttribute('y', 82 - hD2o);
    svgD2o.setAttribute('height', hD2o);
  }

  const wEl = document.getElementById('buf-warn');
  if (vH2o < -0.001) {
    wEl.style.display = 'block';
    const maxD2oPct = Math.max(0, ((V_mL - (vPhos + vDss + vNan3)) / V_mL) * 100);
    wEl.textContent = `Volume (${(vPhos+vDss+vNan3+vD2o).toFixed(2)} mL) > ${V_mL} mL (max ${maxD2oPct.toFixed(0)}% D₂O avec ces solutions mères).`;
  } else wEl.style.display = 'none';

  // Péremption du futur lot : durée de vie propre du tampon, plafonnée par celles des mères utilisées.
  const ingr = ['phos', 'dss', 'nan3'].concat(vD2o > 0.0001 ? ['d2o'] : []);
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

  const fmt = mL => mL < 1 ? `${(mL * 1000).toFixed(0)} µL` : `${mL.toFixed(2)} mL`;
  const rows = [
    { k: 'm_phos', name: `${sys.shortName} ${db.motherCalc.conc_M} M`, sub: `Stock ${(db.stocks.phos.vol || 0).toFixed(1)} mL${stockXpSub('phos')}`, val: fmt(vPhos), color: 'var(--phos)' },
    { k: 'm_dss',  name: `${refName()} ${db.motherCalc.dss_mM} mM`, sub: `Stock ${(db.stocks.dss.vol || 0).toFixed(1)} mL${stockXpSub('dss')}`, val: fmt(vDss), color: 'var(--dss)' },
    { k: 'm_nan3', name: `NaN₃ ${db.motherCalc.nan3_mM} mM`, sub: `Stock ${(db.stocks.nan3.vol || 0).toFixed(1)} mL${stockXpSub('nan3')}`, val: fmt(vNan3), color: 'var(--nan3)' }
  ];
  if (vD2o > 0.0001) {
    rows.push({ k: 'm_d2o', name: `D₂O 99.9% (${bufD2oPct}%)`, sub: `Stock ${(db.stocks.d2o.vol || 0).toFixed(1)} mL${stockXpSub('d2o')}`, val: fmt(vD2o), color: 'var(--d2o)' });
  }
  if (vH2o > 0.001 || vD2o === 0) {
    rows.push({ k: 'm_h2o', name: 'H₂O Milli-Q', sub: 'Complément q.s.p.', val: fmt(Math.max(0, vH2o)), color: 'var(--water)' });
  }

  document.getElementById('steps-5x').innerHTML = stepsHtml(rows, 'calc5X', 'btn-5x-done');

  window._5x = { f, sys, mother_mM, V_mL, sPhos, sDss, sNan3, bufD2oPct, vPhos, vDss, vNan3, vD2o, vH2o, ingr, xpPlanned, ownXp };
}

function finish5X() {
  if (!window._5x) return;
  const snap = JSON.stringify(db);
  const { V_mL, vPhos, vDss, vNan3, vD2o } = window._5x;
  db.stocks.phos.vol = Math.max(0, +((db.stocks.phos.vol || 0) - vPhos).toFixed(2));
  db.stocks.dss.vol = Math.max(0, +((db.stocks.dss.vol || 0) - vDss).toFixed(2));
  db.stocks.nan3.vol = Math.max(0, +((db.stocks.nan3.vol || 0) - vNan3).toFixed(2));
  if (vD2o > 0) {
    db.stocks.d2o.vol = Math.max(0, +((db.stocks.d2o.vol || 0) - vD2o).toFixed(2));
  }
  const b5 = window._5x;
  const lot = nextLot(`T${b5.f}X`);
  db.stocks.b5x.storage = db.params.bufStorage;
  const mLots = b5.ingr.map(k => db.stocks[k].lot ? `${stockName(k)} ${db.stocks[k].lot}` : null).filter(Boolean);
  const mixed = refillStock('b5x', V_mL, b5.ownXp == null ? now() : b5.xpPlanned, lot);
  logEvent('buffer', `Tampon ${b5.sys.shortName} ${b5.f}X préparé (lot ${lot}) : ${V_mL} mL — ${b5.sPhos} mM, ${refName()} ${b5.sDss} mM, NaN₃ ${b5.sNan3} mM${b5.bufD2oPct ? `, ${b5.bufD2oPct}% D₂O` : ''} (mère ${db.motherCalc.conc_M} M, pH ${db.motherCalc.ph})` +
    `\nConservation ${storageLbl(db.params.bufStorage)} · ${b5.xpPlanned != null ? `péremption ${fmtDate(b5.xpPlanned)}` : 'péremption inconnue'}` +
    (mLots.length ? `\nMères : ${mLots.join(' · ')}` : '') +
    (mixed ? '\n⚠ Ajouté à un reste : péremption la plus proche conservée' : ''));
  db.checked = {};
  save(); calc5X();
  const btn = document.getElementById('btn-5x-done');
  btn.textContent = `✓ +${V_mL} mL enregistrés`;
  flashBtn(btn);
  toast(`Tampon +${V_mL} mL enregistré`, () => restoreSnapshot(snap, 'Préparation annulée'));
  setTimeout(() => btn.textContent = "Valider & déduire des mères", 1200);
}

// ==================== 4. RÉACTIFS ====================
function setStockDirect(k, valStr) {
  const v = num(valStr, NaN);
  if (!isNaN(v) && v >= 0 && db.stocks[k]) {
    db.stocks[k].vol = v;
    if (v > db.stocks[k].maxVol) db.stocks[k].maxVol = v;
    save();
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
    { k: 'phos', name: sys.shortName, conc: `${db.motherCalc.conc_M} M` },
    { k: 'dss',  name: refName(), conc: `${db.motherCalc.dss_mM} mM` },
    { k: 'nan3', name: 'NaN₃', conc: `${db.motherCalc.nan3_mM} mM` },
    { k: 'b5x',  name: `Tampon ${db.params.factor}X`, conc: `${db.params.finPhos * db.params.factor} mM` },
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
    // Fiole : intérieur y=11..46.5 (35.5 unités)
    const lh = pct * 0.355;
    const ly = 46.5 - lh;
    const cid = 'vc_' + it.k;
    return `
      <div class="vial-card ${sel} ${low} ${xpCls}" onclick="haptic();db.selectedMother='${it.k}';save();renderMothers()">
        <svg width="34" height="57" viewBox="0 0 30 50">
          <defs>
            <clipPath id="${cid}"><rect x="5.7" y="10.7" width="18.6" height="36.6" rx="3.3"/></clipPath>
            <linearGradient id="${cid}g" x1="0" x2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".85"/><stop offset=".4" stop-color="${s.color}" stop-opacity=".5"/><stop offset="1" stop-color="${s.color}" stop-opacity=".9"/></linearGradient>
          </defs>
          <rect x="8" y="1" width="14" height="6.5" rx="1.6" fill="${s.color}"/>
          <rect x="8" y="5.8" width="14" height="1.1" fill="#000" opacity=".22"/>
          <rect x="9.2" y="1.8" width="1.2" height="4" rx=".6" fill="#fff" opacity=".35"/>
          <rect x="10" y="7.5" width="10" height="3" fill="#eef0f2" stroke="#9aa0a8" stroke-width=".6"/>
          <rect x="5" y="10" width="20" height="38" rx="4" fill="#f6f7f8"/>
          <g clip-path="url(#${cid})">
            <rect x="5" y="${ly}" width="20" height="${lh + 2}" fill="url(#${cid}g)"/>
            ${pct > 2 && pct < 99 ? `<path d="M5 ${ly - 0.7} Q15 ${ly + 1.3} 25 ${ly - 0.7} L25 ${ly + 0.5} L5 ${ly + 0.5} Z" fill="url(#${cid}g)"/><path d="M5.7 ${ly - 0.5} Q15 ${ly + 1.2} 24.3 ${ly - 0.5}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".5"/>` : ''}
          </g>
          <g stroke="#a9adb4" stroke-width=".4"><line x1="19" y1="18" x2="23" y2="18"/><line x1="21" y1="25" x2="23" y2="25"/><line x1="19" y1="32" x2="23" y2="32"/><line x1="21" y1="39" x2="23" y2="39"/></g>
          <rect x="5" y="10" width="20" height="38" rx="4" fill="none" stroke="#8f949c" stroke-width=".9"/>
          <rect x="7.4" y="13" width="1.8" height="31" rx=".9" fill="#fff" opacity=".6"/>
        </svg>
        <div class="vial-name">${it.name}</div>
        <div class="vial-vol" style="color:${s.color}">${vol.toFixed(1)} mL</div>
        <div class="vial-conc">${it.conc}</div>
        <div class="vial-meter"><i style="width:${pct}%;background:${s.color}"></i></div>
        ${vol > 0 ? expiryBadge(s.expiresAt) : `<span class="xp none">vide</span>`}
      </div>
    `;
  }).join('');

  renderPrepCard();
}

function changeBufferSystem(id) {
  if (!BUFFER_SYSTEMS[id]) return;
  db.bufferSystemId = id;
  const sys = BUFFER_SYSTEMS[id];
  db.motherCalc.ph = sys.defaultPh;
  const f1 = productsOfFamily(sys.comp1)[0];
  db.motherCalc.comp1FormId = f1.id; db.motherCalc.comp1Mw = f1.mw;
  const f2 = sys.comp2 ? productsOfFamily(sys.comp2)[0] : null;
  if (f2) { db.motherCalc.comp2FormId = f2.id; db.motherCalc.comp2Mw = f2.mw; }
  logEvent('edit', `Système tampon : ${sys.shortName} (pKa ${sys.pka})${(db.stocks.phos.vol || 0) > 0 ? ` — attention, le flacon contient encore ${db.stocks.phos.vol} mL de l'ancienne solution` : ''}`);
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
    const st = db.motherCalc.storage[k] || 'c4';
    const xp = computeExpiry(stockStabId(k), st, now(), []);
    if (xp == null) { toast(`Conservation déconseillée : ${storageLbl(st)}`); return; }
    const lot = nextLot(k === 'phos' ? 'M' : (k === 'dss' ? 'REF' : 'AZ'));
    db.stocks[k].storage = st;
    const label = k === 'phos'
      ? `${getBufSys().shortName} ${db.motherCalc.conc_M} M pH ${db.motherCalc.ph} (${[compProduct(1), compProduct(2)].filter(Boolean).map(p => p.name).join(' + ')})`
      : (k === 'dss' ? `${refName()} ${db.motherCalc.dss_mM} mM` : `NaN₃ ${db.motherCalc.nan3_mM} mM`);
    const mixed = refillStock(k, add, xp, lot);
    haptic([12, 40, 18]);
    logEvent('stock', `Solution mère ${label} (lot ${lot}) : +${add} mL (stock ${db.stocks[k].vol} mL)\nConservation ${storageLbl(st)} · péremption ${fmtDate(xp)}${mixed ? '\n⚠ Ajouté à un reste : péremption la plus proche conservée' : ''}`);
    save(); renderMothers();
    toast(mixed ? `+${add} mL · lots mélangés` : `+${add} mL · lot ${lot}`);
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
      <div class="field"><label>Stock actuel (mL)</label><input type="text" inputmode="decimal" value="${s.vol}" oninput="setStockDirect('${k}', this.value)" onblur="renderMothers()"></div>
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
      <div class="lot-note">${esc(stabSummary(stockStabId(k)))}</div>
    </div>
  `;

  if (k === 'phos') {
    const sys = getBufSys();
    title.textContent = `Flacon ${sys.shortName}`;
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
      <div class="grid-2" style="margin-bottom:10px;">
        <div class="field"><label>D₂O dans mère (%)</label><input type="text" inputmode="decimal" value="${db.motherCalc.d2o_pct || 0}" oninput="updateMotherInput('d2o_pct', this.value)"></div>
        <div style="display:flex;align-items:center;justify-content:center;"><button class="toggle-link" onclick="toggleBlock('hyd-box', this)">Hydratation & MW ▾</button></div>
      </div>
      <div id="hyd-box" class="collapsible" style="margin-bottom:10px;">${hydHtml}</div>
      ${prepStorage}
      <span class="eyebrow" style="margin-top:4px;">Pesées</span>
      <div id="prep-result"></div>
      <button class="btn-main" id="btn-add-mother" onclick="addPreparedMotherToStock()">+ Ajouter au stock</button>
    `;
  } else if (k === 'dss' || k === 'nan3') {
    const isDss = k === 'dss';
    title.textContent = isDss ? `Flacon ${refName()}` : 'Flacon NaN₃';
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
    title.textContent = isD2o ? 'Flacon D₂O 99.9%' : `Flacon Tampon ${db.params.factor}X`;
    const Vt = db.params.tubeVolUl || 600;
    const perTube = isD2o ? (window._tube && window._tube.vD2o > 0 ? window._tube.vD2o : Vt * 0.1) : (Vt / db.params.factor);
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
            <span>pKa ${sys.pka} · ${sys.rangeMin}–${sys.rangeMax}</span>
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

    const { acidM: acid_M, baseM: base_M } = BMChem.hhSplit(C_M, pH, sys.pka);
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
      const vTit = (sys.mode === 'zwitterion_naoh' ? base_M : acid_M) * V_L * 1000; // mmol ≡ mL de titrant 1 M
      html += staticStep(sys.titrant, 'Ajuster au pH-mètre (estimation)', `~${fmtVol(vTit)}`, 'var(--accent)');
    }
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
    body.innerHTML = `<div class="calc-line">pH = pKa + log₁₀([Base] / [Acide])<br>[Acide] = C ÷ (1 + 10^(pH − pKa))<br>m (mg) = C (mol/L) × V (L) × MW (g/mol) × 1000 ÷ (pureté/100)</div>`;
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
  ['notes', 'Notes', ['note', 'obs', 'issue', 'protocol']],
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

function ensureDb() {
  const d = defaultDb();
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
  ensureWeigh();
}

// ---------- Durée de vie des flacons ----------
function now() { return Date.now(); }
function stockExpiry(k) { const s = db.stocks[k]; return s ? s.expiresAt : null; }
function stockStatus(k) { return BMChem.expiryStatus(stockExpiry(k), now(), db.settings.warnDays); }
function fmtDate(ts) { return ts == null ? '—' : new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
function dateInput(ts) { if (ts == null) return ''; const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseDateInput(v) { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); }
function storageOpts(sel) { return STORAGE.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${s.lbl}</option>`).join(''); }
function stockName(k) {
  return { phos: `${getBufSys().shortName} ${db.motherCalc.conc_M} M`, dss: refName(), nan3: 'NaN₃', b5x: `Tampon ${db.params.factor}X`, d2o: 'D₂O' }[k] || k;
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
  s.vol = +((s.vol || 0) + addMl).toFixed(3);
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
    ref: (extra && extra.ref) || null
  });
  if (db.journal.length > 5000) db.journal.length = 5000;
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
  document.getElementById('toast-msg').textContent = msg;
  const u = document.getElementById('toast-undo');
  u.style.display = undoFn ? '' : 'none';
  u.onclick = () => { el.classList.remove('show'); if (undoFn) undoFn(); };
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), undoFn ? 6500 : 2400);
}
function restoreSnapshot(snap, label) {
  try {
    db = JSON.parse(snap);
    ensureDb(); save(); refreshAll(); haptic(20);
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
  renderSamplesPage(); renderMothers(); renderProducts(); renderAnalyses(); renderJournal();
}

// ---------- Registre des tubes RMN ----------
function nextTubeCode() {
  const d = new Date();
  const k = `${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const n = db.tubes.filter(t => t.code && t.code.indexOf(`RMN-${k}-`) === 0).length + 1;
  return `RMN-${k}-${pad(n)}`;
}
function createTubeRecord(active, f) {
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
    `${rec.code} préparé — ${rec.sampleName} · ${expName(expId)}\n${rec.vMust} µL échantillon + ${rec.vBuf} µL tampon ${rec.buffer} ${f}X${rec.bufLot ? ` (lot ${rec.bufLot})` : ''} + ${rec.vD2o} µL D₂O → ${rec.d2oPct}% D₂O, ${rec.finPhos} mM${rec.ph != null ? ` · pH ${rec.ph}` : ''}${note ? `\n${note}` : ''}`,
    rec.sampleId, { ref: rec.id });
  if (phEl) phEl.value = '';
  if (noteEl) noteEl.value = '';
  return rec;
}

function renderAnalyses() {
  const box = document.getElementById('tubes-list');
  if (!box) return;
  const f = window._tubeFilter || 'ALL';
  document.getElementById('tube-total').textContent = db.tubes.length;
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
function setNoteType(t, btn) {
  window._noteType = t;
  document.querySelectorAll('#note-types button').forEach(b => b.classList.toggle('active', b === btn));
  haptic(6);
}
function insertSnippet(i) {
  const ta = document.getElementById('note-text');
  const s = NOTE_SNIPPETS[i];
  ta.value = ta.value ? ta.value.replace(/\s*$/, '') + '\n' + s : s;
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
function addNote() {
  const ta = document.getElementById('note-text');
  const txt = ta.value.trim();
  if (!txt) { ta.focus(); return; }
  const a = getActiveSample();
  const link = document.getElementById('note-link').checked;
  logEvent(window._noteType || 'note', txt, link && a ? a.id : null, { manual: true });
  ta.value = '';
  save(); haptic(14); renderJournal();
  toast('Ajouté au cahier');
}
function deleteEntry(id) {
  const snap = JSON.stringify(db);
  db.journal = db.journal.filter(e => e.id !== id);
  save(); renderJournal();
  toast('Entrée supprimée', () => restoreSnapshot(snap, 'Entrée restaurée'));
}

function renderJournal() {
  const box = document.getElementById('journal-list');
  if (!box) return;
  const a = getActiveSample();
  const lbl = document.getElementById('note-link-lbl');
  if (lbl) lbl.textContent = a ? `Lier à : ${a.name}` : 'Aucun échantillon actif';

  const today = dayKey(Date.now());
  const tToday = db.journal.filter(e => dayKey(e.ts) === today);
  document.getElementById('journal-today').textContent =
    `Auj. : ${tToday.filter(e => e.type === 'tube').length} tube · ${tToday.filter(e => e.manual).length} note`;

  const f = window._jFilter || 'ALL';
  document.getElementById('journal-filters').innerHTML = JGROUPS.map(([k, l]) =>
    `<button class="exp-chip ${f === k ? 'active' : ''}" onclick="window._jFilter='${k}';renderJournal()">${l}</button>`).join('');

  const types = (JGROUPS.find(g => g[0] === f) || JGROUPS[0])[2];
  const q = (window._jQuery || '').toLowerCase().trim();
  const list = db.journal.filter(e => (!types || types.includes(e.type)) && (!q || `${e.text} ${e.operator}`.toLowerCase().includes(q)));
  if (!list.length) {
    box.innerHTML = `<div class="more-note" style="padding:22px 0;">${db.journal.length ? 'Aucune entrée pour ce filtre.' : 'Le cahier est vide. Les préparations, tubes et aliquotes s’y inscrivent automatiquement.'}</div>`;
    return;
  }
  let html = '', lastDay = null;
  const shown = list.slice(0, 250);
  shown.forEach(e => {
    const dk = dayKey(e.ts);
    if (dk !== lastDay) { html += `<div class="day-label">${fmtDay(e.ts)}</div>`; lastDay = dk; }
    const jt = JTYPES[e.type] || JTYPES.note;
    const smp = e.manual && e.sampleId ? db.samples.find(s => s.id === e.sampleId) : null;
    html += `
      <div class="entry ${e.manual ? 'manual' : ''}" style="--ec:${jt.c}">
        <div class="entry-ic">${jt.ic}</div>
        <div class="entry-body">
          <div class="entry-top"><span class="entry-type">${jt.lbl}</span><span class="entry-time">${fmtTime(e.ts)}${e.operator ? ` · ${esc(e.operator)}` : ''}</span></div>
          <div class="entry-text">${esc(e.text)}</div>
          ${smp ? `<div class="entry-smp">↳ ${esc(smp.name)}</div>` : ''}
        </div>
        ${e.manual ? `<button class="entry-del" aria-label="Supprimer" onclick="deleteEntry('${e.id}')">✕</button>` : ''}
      </div>`;
  });
  if (list.length > shown.length) html += `<div class="more-note">${list.length - shown.length} entrées plus anciennes — affinez la recherche ou exportez le cahier.</div>`;
  box.innerHTML = html;
}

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
function exportJson() {
  db.settings.lastExport = Date.now();
  save();
  downloadFile(`buffermaker-sauvegarde-${fileStamp()}.json`, JSON.stringify({ app: 'BufferMaker', schema: 1, ...db }, null, 1), 'application/json');
  renderBackupInfo(); toast('Sauvegarde exportée');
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
function exportJournalMd() {
  const s = db.settings;
  let md = `# Cahier de laboratoire — ${s.project || 'BufferMaker'}\n\n`;
  md += `- Exporté le ${new Date().toLocaleString('fr-FR')}\n- Opérateur·rice : ${s.operator || '—'}\n- Spectromètre : ${s.spectro || '—'} · ${s.tempK || '—'} K\n- ${db.samples.length} échantillons · ${db.tubes.length} tubes RMN · ${db.journal.length} entrées\n`;
  let last = null;
  [...db.journal].reverse().forEach(e => {
    const dk = dayKey(e.ts);
    if (dk !== last) { md += `\n## ${new Date(e.ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n\n`; last = dk; }
    const jt = JTYPES[e.type] || JTYPES.note;
    const smp = e.manual && e.sampleId ? (db.samples.find(x => x.id === e.sampleId) || {}).name : '';
    md += `- **${fmtTime(e.ts)}** · *${jt.lbl}*${e.operator ? ` (${e.operator})` : ''} — ${e.text.replace(/\n/g, '\n  ')}${smp ? ` _[${smp}]_` : ''}\n`;
  });
  downloadFile(`cahier-labo-${fileStamp()}.md`, md, 'text/markdown;charset=utf-8');
  toast('Cahier exporté');
}
function exportSolutionsCsv() {
  const rows = [['lot', 'nom', 'produit', 'CAS', 'concentration', 'unite', 'C_M', 'volume_mL', 'quantite', 'purete_pct', 'conservation', 'prepare_le', 'perime_le', 'statut', 'operateur']];
  [['b5x'], ['phos'], ['dss'], ['nan3'], ['d2o']].forEach(([k]) => {
    const s = db.stocks[k];
    rows.push([s.lot, stockName(k), '', '', '', '', '', s.vol, '', '', storageLbl(s.storage), s.preparedAt ? dayKey(s.preparedAt) : '', s.expiresAt ? dayKey(s.expiresAt) : '', stockStatus(k).state, '']);
  });
  db.solutions.forEach(x => {
    const p = productById(x.productId) || {};
    rows.push([x.lot, x.name, p.name || x.productId, p.cas || '', x.conc, x.unit, x.C_M, x.vol_mL, x.amount, x.purity, storageLbl(x.storage), dayKey(x.preparedAt), x.expiresAt ? dayKey(x.expiresAt) : '', BMChem.expiryStatus(x.expiresAt, now(), db.settings.warnDays).state, x.operator]);
  });
  downloadFile(`buffermaker-solutions-${fileStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  toast('Inventaire des solutions exporté');
}

// ==================== PRODUITS : pesée, inventaire, base, stabilité ====================
const CONC_UNITS = ['M', 'mM', 'µM', 'g/L', 'mg/mL', '%w/v'];
const UNIT_LBL = { 'M': 'M (mol/L)', 'mM': 'mM', 'µM': 'µM', 'g/L': 'g/L', 'mg/mL': 'mg/mL', '%w/v': '% m/v' };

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
      <div><b>${esc(p.formula || '')}</b>${p.cas ? ` · CAS ${esc(p.cas)}` : ''} · MW ${p.mw} g/mol${p.kind === 'liquid' ? ` · ρ ${p.density} g/mL${p.assay < 100 ? ` · titre ${p.assay} %` : ''}` : ''}</div>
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
  const C_M = BMChem.toMolar(w.conc, w.unit, p.mw);
  const a = BMChem.amountFor(p, C_M, w.vol, w.purity);
  const prof = stabProfile(p.stab);
  const days = BMChem.shelfLifeDays(prof, w.storage);
  const xp = BMChem.expiryFrom(now(), days);
  const qtyTxt = a.kind === 'liquid' ? fmtVol(a.volumeUl / 1000) : fmtMg(a.massMg);
  const concTxt = C_M >= 0.1 ? `${+C_M.toFixed(4)} M` : (C_M >= 1e-4 ? `${+(C_M * 1e3).toFixed(3)} mM` : `${+(C_M * 1e6).toFixed(2)} µM`);
  let html = staticStep(`${a.kind === 'liquid' ? 'Prélever' : 'Peser'} ${esc(p.name)}`, `${concTxt} · q.s.p. ${w.vol} mL${w.purity < 100 ? ` · corrigé ${w.purity} %` : ''}`, qtyTxt, 'var(--phos)');
  html += staticStep('Durée de vie', `${esc(storageLbl(w.storage))}${xp ? ` · périme le ${fmtDate(xp)}` : ''}`, days ? `${days} j` : '—', days ? 'var(--accent)' : 'var(--danger)');
  if (a.kind === 'solid' && a.massMg > 0 && a.massMg < 10) html += `<div class="hz">Masse &lt; 10 mg : l'incertitude de pesée devient importante. Préparer une solution plus concentrée puis diluer.</div>`;
  if (!days) html += `<div class="hz">Conservation déconseillée dans cette condition pour ce produit.</div>`;
  if (prof.note) html += `<div class="lot-note">${esc(prof.note)}</div>`;
  res.innerHTML = html;
  window._weigh = { p, C_M, a, qtyTxt, days, xp };
}
function saveWeighedSolution() {
  const k = window._weigh, w = db.weigh;
  if (!k || !(w.vol > 0) || !(w.conc > 0)) { toast('Concentration et volume requis'); return; }
  if (!k.days) { toast('Choisir une conservation compatible'); return; }
  const lbl = document.getElementById('w-label');
  const lot = nextLot('S');
  const sol = {
    id: uid('sol_'), lot, productId: k.p.id,
    name: (lbl && lbl.value.trim()) || `${k.p.name} ${w.conc} ${UNIT_LBL[w.unit]}`,
    conc: w.conc, unit: w.unit, C_M: +k.C_M.toPrecision(6), vol_mL: w.vol, init_mL: w.vol, amount: k.qtyTxt, purity: w.purity,
    storage: w.storage, preparedAt: now(), expiresAt: k.xp, operator: db.settings.operator || ''
  };
  db.solutions.unshift(sol);
  logEvent('solution', `Solution ${sol.name} (lot ${lot}) : ${sol.amount} de ${k.p.name}${k.p.cas ? ` [CAS ${k.p.cas}]` : ''} q.s.p. ${w.vol} mL${w.purity < 100 ? `, pureté ${w.purity} %` : ''}\nConservation ${storageLbl(w.storage)} · péremption ${fmtDate(k.xp)}`);
  if (lbl) lbl.value = '';
  save(); renderSolutions(); haptic([12, 40, 18]);
  toast(`${sol.name} · lot ${lot}`);
}
function renderSolutions() {
  const box = document.getElementById('sol-list');
  if (!box) return;
  document.getElementById('sol-count').textContent = db.solutions.length;
  if (!db.solutions.length) {
    box.innerHTML = `<div class="more-note">Aucune solution enregistrée. Utilisez la pesée ci-dessus puis « Enregistrer ».</div>`;
    return;
  }
  const list = [...db.solutions].sort((a, b) => (a.expiresAt || Infinity) - (b.expiresAt || Infinity));
  box.innerHTML = list.map(x => `
    <div class="sol-row">
      <div style="min-width:0;flex:1;">
        <div class="sol-name">${esc(x.name)}</div>
        <div class="sol-meta">${esc(x.lot)} · ${esc(storageLbl(x.storage, true))} · préparé ${fmtDate(x.preparedAt)} · périme ${fmtDate(x.expiresAt)}</div>
      </div>
      <div class="sol-right">
        ${expiryBadge(x.expiresAt)}
        <input class="sol-vol" type="text" inputmode="decimal" value="${x.vol_mL}" aria-label="Volume restant (mL)" onchange="setSolutionVol('${x.id}', this.value)"><small>mL</small>
        <button class="btn-ghost icon del" aria-label="Éliminer" onclick="discardSolution('${x.id}')"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
      </div>
    </div>`).join('');
}
function setSolutionVol(id, v) {
  const x = db.solutions.find(s => s.id === id), n = num(v, NaN);
  if (!x || isNaN(n) || n < 0) return;
  x.vol_mL = n; save();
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
      <div class="prod-mw">${p.mw}<small>g/mol</small></div>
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
      if (!confirm(`Remplacer les données actuelles par « ${file.name} » ?\n${p.samples.length} échantillons · ${(p.tubes || []).length} tubes · ${(p.journal || []).length} entrées`)) { input.value = ''; return; }
      const snap = JSON.stringify(db);
      const d = defaultDb();
      const stocks = {};
      for (const k of Object.keys(d.stocks)) stocks[k] = { ...d.stocks[k], ...((p.stocks || {})[k] || {}), color: d.stocks[k].color };
      db = { ...d, ...p, stocks, collapsedParents: p.collapsedParents || {}, params: { ...d.params, ...(p.params || {}) }, motherCalc: { ...d.motherCalc, ...(p.motherCalc || {}) } };
      db.samples = p.samples.map(s => ({ experiment: '', ...s }));
      ensureDb();
      logEvent('edit', `Données restaurées depuis ${file.name}`);
      save(); refreshAll();
      toast('Sauvegarde restaurée', () => restoreSnapshot(snap, 'Restauration annulée'));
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
updateLabels();
renderSampleSelector();
calcTube();
initExtras();
// ---------- Application installée : hors ligne + stockage persistant ----------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }).catch(() => {});
}
