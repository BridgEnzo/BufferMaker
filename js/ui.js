/*
 * BufferMaker — accueil, verrerie des écrans et mode guidé.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Présentation seulement : lit `db` (js/app.js) et appelle ses fonctions de validation.
 * Principe : la couleur d'un écran est celle de l'indicateur universel au pH préparé.
 */
const $id = i => document.getElementById(i);
const darkMode = () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
const CAP = { ok: '#1553a8', soon: '#e08a12', expired: '#c8372d', none: '#44575a' };
const WATER = '#cfeaf5', D2O = '#5cc9e4', SAMPLE = '#a92350';
let _glass = null, _ph = null, _landed = null;

function setField(ph) {
  _ph = ph;
  const c = PhColor.field(ph, darkMode());
  document.documentElement.style.setProperty('--field', c);
  document.documentElement.style.setProperty('--fill', PhColor.field(ph == null ? 8.6 : ph, false));
}
function setChrome(color) { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = color; }
function activeView() { const v = document.querySelector('.view.active'); return v ? v.id.slice(2) : ''; }

/** Un seul canvas vivant, déplacé d'un écran à l'autre. */
function stage(view, shape, opt) {
  if (activeView() !== view) return null;
  const slot = document.querySelector(`[data-stage="${view}"]`);
  if (!_glass) { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); slot.appendChild(c); _glass = new Glass(c, shape); }
  if (_glass.canvas.parentNode !== slot) { slot.appendChild(_glass.canvas); _glass.cur = 0; _glass.colorNow = null; }
  if (_glass.shape !== shape) { _glass.shape = shape; _glass.S = Glass.SHAPES[shape]; _glass.o.mark = shape === 'flask' ? _glass.S.fill : 0; _glass.cur = 0; _glass.colorNow = null; }
  _glass.onframe = null; Object.assign(_glass.o, { decal: null, wide: 1, cap: [.09, .19, .18] }, opt);
  return _glass;
}
/** Dessine tous les <canvas data-glass> d'un bloc. */
function paintGlass(root) {
  if (!root) return;
  root.querySelectorAll('canvas[data-glass]').forEach(c => {
    if (!c.offsetParent) return;
    const d = c.dataset;
    if (d.stock) { const b = bottleOf(d.stock); Glass.still(c, b); return; }
    if (d.sol) { const s = db.solutions.find(x => x.id === d.sol); if (s) Glass.still(c, bottleOfSolution(s)); return; }
    const m = /var\((--[\w-]+)\)/.exec(d.c || ''), col = m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : d.c;
    Glass.still(c, { shape: d.glass, layers: [{ v: +d.v, c: col }], cap: d.cap });
  });
}
function solPh(x) { if (x.ph != null && x.ph !== '') return Number(x.ph); const r = x.recipeId && recipeById(x.recipeId); return r && r.approx ? r.approx : null; }
function solShort(x) {
  if (x.recipeId) return x.name;
  const p = productById(x.productId) || {}, unit = { '%w/v': '%' }[x.unit] || x.unit;
  return `${p.formula && p.formula.length < 9 ? prettyFormula(p.formula) : (p.name || x.name).split(' (')[0]} ${x.conc} ${unit}`;
}
function prettyFormula(f) { return f.replace(/([A-Za-z)])(\d+)/g, (_, a, n) => a + [...n].map(d => '₀₁₂₃₄₅₆₇₈₉'[d]).join('')); }
function labelFor(name, ph) { return Glass.label(ph == null ? [name] : [name, `pH ${+(+ph).toFixed(2)}`], { from: .15, to: .47, span: .66, band: PhColor.field(ph == null ? null : ph, false) }); }
function bottleOfSolution(x) {
  const ph = solPh(x), cap = Math.max(x.init_mL || 0, x.vol_mL, .001);
  return { shape: 'bottle', layers: [{ v: x.vol_mL / cap, c: PhColor.liquid(ph) }], cap: CAP[BMChem.expiryStatus(x.expiresAt, now(), db.settings.warnDays).state], label: labelFor(solShort(x), ph) };
}
function bottleOf(k) {
  const s = db.stocks[k], c = contentOf(k), full = (s.vol || 0) > 0, ph = k === 'phos' || k === 'b5x' ? c.ph : null;
  const name = k === 'phos' ? BUFFER_SYSTEMS[c.systemId].shortName : k === 'b5x' ? `RMN ${c.factor}X` : k === 'dss' ? c.name : k === 'nan3' ? 'NaN₃' : 'D₂O';
  return { shape: 'bottle', layers: full ? [{ v: Math.min(1, s.vol / (s.maxVol || s.vol)), c: k === 'd2o' ? D2O : PhColor.liquid(ph) }] : [], cap: full ? CAP[stockStatus(k).state] : '#b9c6c6', label: labelFor(name, ph) };
}

// ---------- Écrans ----------
function onView(id) {
  const ph = { recipes: () => { const r = effRecipe(recipeById(rcpState().id)); return r.ph != null ? r.ph : r.approx || null; }, '5x': () => contentOf('phos').ph, tube: () => contentOf('b5x').ph, mothers: () => db.motherCalc.ph }[id];
  if (!['calc', 'lab', 'atlas'].includes(id)) setField(ph ? ph() : null);
  const prev = _stack[_stack.length - 1]; document.querySelectorAll(`#v-${id} .back span`).forEach(e => { e.textContent = VIEW_NAME(prev); });
  if (id === 'recipes') calcRecipe();
  if (id === 'mothers') paintGlass($id('flacon-grid'));
  if (id === 'products') calcWeigh();
  setChrome(document.querySelector(`#v-${id}.has-hero`) ? getComputedStyle(document.documentElement).getPropertyValue('--field').trim() : getComputedStyle(document.body).backgroundColor);
}
function drawRecipeHero(o) {
  if (activeView() !== 'recipes') return;
  const ph = o.r.ph != null ? o.r.ph : o.r.approx || null; setField(ph);
  const g = stage('recipes', 'flask', { x: .67, pad: { t: .15, b: .065 } }); if (!g) return;
  const done = o.rows.filter(r => db.checked[r.k]).length;
  g.set([{ v: done ? Math.max(.06, done / o.rows.length) : 1, c: PhColor.liquid(ph) }], true);
}
function draw5xHero(c, conc, V, f) {
  if (activeView() !== '5x') return;
  setField(c.ph);
  $id('x5-ph').innerHTML = `<b>${(+c.ph).toFixed(1)}</b><span>pH de la mère</span>`;
  const g = stage('5x', 'bottle', { x: .73, pad: { t: .25, b: .065 }, wide: .64, cap: [.08, .33, .66] });
  if (g) { g.o.decal = labelFor(`RMN ${f}X`, c.ph); g.set([{ v: 1, c: PhColor.liquid(c.ph) }], true); }
}
function drawWeighHero() {
  const w = window._weigh; if (!w) return;
  $id('w-hero-name').textContent = `${w.a.kind === 'liquid' ? 'Prélever' : 'Peser'} ${w.p.name}`;
  $id('w-hero-mass').innerHTML = unitHtml(w.qtyTxt);
  $id('w-hero-sub').textContent = `pour ${fmtMl(db.weigh.vol)} à ${db.weigh.conc} ${UNIT_LBL[db.weigh.unit].split(' (')[0]}`;
  const g = stage('products', 'flask', { x: .74, pad: { t: .22, b: .08 } }); if (g) g.set([{ v: 1, c: WATER }], true);
}
function drawTubeHero(comp, V) {
  if (activeView() !== 'tube') return;
  const ph = contentOf('b5x').ph, act = getActiveSample(); setField(ph);
  $id('tube-sample-name').textContent = act ? act.name : 'Aucun échantillon';
  const g = stage('tube', 'tube', { x: .25, pad: { t: .27, b: .06 }, wide: 1.5 }); if (!g) return;
  const parts = [{ v: comp.vD2o / V, uL: comp.vD2o, c: D2O, n: 'D₂O' }, { v: comp.vBuf / V, uL: comp.vBuf, c: PhColor.liquid(ph), n: `Tampon ${db.params.factor}X` }, { v: comp.vSample / V, uL: comp.vSample, c: SAMPLE, n: 'Échantillon' }].filter(p => p.uL > .05);
  g.set(parts, true);
  // Légendes accrochées au milieu de chaque couche.
  g.onframe = q => {
    const S = q.S, k = q.cur; let acc = 0, prev = 1e9;
    $id('tube-callouts').innerHTML = parts.map(p => { const a = S.level(acc * k), b = S.level((acc + p.v) * k); acc += p.v; const y = q.geom.base - (a + b) / 2 * q.geom.scale, ty = Math.min(y, prev - 64); prev = ty; const x = q.geom.x + S.r[128] * q.geom.scale; return `<div class="co" style="top:${ty.toFixed(1)}px;left:${(x + 6).toFixed(1)}px"><i style="transform:rotate(${(Math.atan2(y - ty, -34) * 180 / Math.PI).toFixed(1)}deg)"></i><span>${p.n}</span><b>${unitHtml(`${p.uL.toFixed(p.uL < 100 ? 1 : 0)} µL`)}</b></div>`; }).join('');
    $id('top-counter').textContent = `Tube de ${V} µL`;
  };
}
function renderRack() {
  const box = $id('tube-rack'); if (!box) return;
  const list = db.tubes.slice(0, 32).reverse(), n = Math.max(24, Math.ceil(list.length / 8) * 8);
  box.innerHTML = Array.from({ length: n }, (_, i) => { const t = list[i]; return t ? `<button class="hole full" style="--sc:${statusOf(t.status).c}" aria-label="${esc(t.code)}, ${statusOf(t.status).lbl}" onclick="openTubeModal('${t.id}')">${esc(t.position || String(i + 1))}</button>` : '<i class="hole"></i>'; }).join('');
}

// ---------- Accueil : la paillasse ----------
function shelfItems() {
  const st = ['b5x', 'phos', 'dss', 'nan3', 'd2o'].filter(k => (db.stocks[k].vol || 0) > 0).map(k => ({ id: k, stock: true, name: k === 'b5x' || k === 'phos' ? stockName(k) : contentLabel(k), vol: db.stocks[k].vol, xp: db.stocks[k].expiresAt, at: db.stocks[k].preparedAt || 0 }));
  const so = db.solutions.filter(s => s.vol_mL > 0).map(s => ({ id: s.id, name: solShort(s), vol: s.vol_mL, xp: s.expiresAt, at: s.preparedAt || 0 }));
  return so.concat(st).map(x => ({ ...x, st: BMChem.expiryStatus(x.xp, now(), db.settings.warnDays) })).sort((a, b) => b.at - a.at).slice(0, 60);
}
function renderHome() {
  const box = $id('v-home'); if (!box || activeView() !== 'home') return;
  const it = shelfItems(), bad = it.filter(x => x.st.state === 'expired'), soon = it.filter(x => x.st.state === 'soon').sort((a, b) => a.xp - b.xp), good = it.length - bad.length;
  const pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  const sub = [bad.length ? `${pl(bad.length, 'périmée', 'périmées')} à éliminer` : '', soon.length ? `${soon[0].name} périme dans ${soon[0].st.daysLeft} j` : ''].filter(Boolean).join(', ') || (it.length ? 'Tout est en date.' : 'Vos flacons s’y rangeront avec leur lot et leur péremption.');
  const when = x => x.st.state === 'expired' ? '<em class="bad">périmé</em>' : x.st.state === 'none' ? 'sans date' : `<em class="${x.st.state}">${x.st.daysLeft} j</em>`;
  const vis = window._shelfAll ? it : it.slice(0, 6), rows = []; for (let i = 0; i < vis.length; i += 3) rows.push(vis.slice(i, i + 3));
  const old = db.journal.length > 10 && (!db.settings.lastExport || Date.now() - db.settings.lastExport > 7 * 864e5);
  box.innerHTML = `<div class="tiles home-top">
      <header class="brand"><b>BufferMaker</b><span id="brand-sub">${esc(db.settings.project || '')}</span><button class="gear" aria-label="Réglages" onclick="go('settings')"><svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.300"/><circle cx="9" cy="17" r="2.300"/></svg></button></header>
      <button class="search-btn" onclick="openFind()"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg>Tampon, produit, calcul, geste…</button>
      <h1>${it.length ? pl(good, 'solution prête', 'solutions prêtes') : 'Votre paillasse est vide'}</h1><p>${esc(sub)}</p>
      ${it.length ? rows.map(r => `<div class="shelf">${r.map(x => `<button class="on-shelf ${_landed === x.id ? 'landed' : ''}" onclick="haptic();${x.stock ? `openStock('${x.id}')` : `openUseSolution('${x.id}')`}"><canvas width="104" height="150" data-glass="bottle" data-${x.stock ? 'stock' : 'sol'}="${x.id}"></canvas><span class="os-n">${esc(x.name)}</span><span class="os-v">${fmtMl(x.vol)}, ${when(x)}</span></button>`).join('')}</div>`).join('') + (it.length > 6 ? `<button class="btn-ghost wide" style="margin-top:18px" onclick="window._shelfAll=!window._shelfAll;renderHome()">${window._shelfAll ? 'Réduire' : `Voir les ${it.length} flacons`}</button>` : '')
      : `<div class="shelf empty"><canvas width="150" height="190" data-glass="flask" data-v=".0" data-c="${WATER}"></canvas></div><div class="row-btns"><button class="btn-main" onclick="go('books')">Ouvrir les livres</button><button class="btn-ghost" onclick="loadExample()">Voir un exemple</button></div>`}
    </div>
    ${db.example ? `<div class="strip"><span>Données d’exemple.</span><button class="btn-ghost" onclick="clearExample()">Vider et commencer</button></div>` : ''}
    ${old ? `<div class="strip"><span>Aucune sauvegarde depuis plus de 7 jours.</span><button class="btn-ghost" onclick="exportJson();renderHome()">Sauvegarder</button></div>` : ''}
    ${homeExp()}
    ${homeExtras()}
    `;
  paintGlass(box); _landed = null;
}
function openStock(k) { db.selectedMother = k; save(); go('mothers'); }
/** Après une préparation : retour à la paillasse, le nouveau flacon se pose sur l'étagère. */
function shelve(id) { _landed = id; go('home'); }
function clearExample() {
  askConfirm('Vider les données d’exemple ?', ['Flacons, échantillons, tubes et cahier de l’exemple seront effacés.'], 'Vider', () => { const s = db.settings; Photos.clear(); db = defaultDb(); db.settings = { ...s, operator: '', project: '' }; ensureDb(); save(); refreshAll(); go('home'); });
}

// ---------- Mode guidé : une étape, un chiffre, un bouton ----------
const Guide = {
  g: null, i: 0, speak: false,
  open(o) {
    if (!o.rows.length) return;
    Object.assign(this, o); this.i = Math.max(0, o.rows.findIndex(r => !db.checked[r.k])); if (o.rows.every(r => db.checked[r.k])) this.i = o.rows.length;
    $id('guide').classList.add('open'); document.body.classList.add('locked');
    if (!this.g) this.g = new Glass($id('g-glass'), o.shape);
    const g = this.g; g.S = Glass.SHAPES[o.shape]; g.shape = o.shape;
    Object.assign(g.o, { x: .5, pad: { t: .13, b: .07 }, wide: o.shape === 'tube' ? 1.9 : 1, mark: o.shape === 'flask' ? g.S.fill : 0, cap: [.08, .33, .66], decal: null });
    g.cur = 0; g.colorNow = null; $id('g-voice').style.display = 'speechSynthesis' in window ? '' : 'none';
    keepAwake(true); this.show(false); $id('guide').focus({ preventScroll: true });
  },
  close() { clearTimeout(this.tm); this.g.effect(null); this.g.stop(); $id('guide').classList.remove('open'); document.body.classList.remove('locked'); try { speechSynthesis.cancel(); } catch (e) {} save(); this.refresh(); },
  show(animate) {
    const n = this.rows.length, i = this.i, r = this.rows[i], end = i >= n;
    clearTimeout(this.tm);
    $id('g-bar').innerHTML = this.rows.map((_, k) => `<i class="${k < i ? 'on' : k === i ? 'now' : ''}"></i>`).join('');
    $id('g-txt').innerHTML = end
      ? `<div class="g-verb">Terminé</div><div class="g-val">${esc(this.title)}</div><div class="g-name">${esc(this.sub || '')}</div>`
      : `<div class="g-verb">${r.fx === 'powder' ? 'Peser' : r.fx === 'stir' ? 'Régler' : r.fx === 'do' ? 'Ensuite' : r.to ? 'Compléter' : 'Prélever'}</div><div class="g-val">${unitHtml(r.val)}</div><div class="g-name">${r.name}</div><div class="g-sub">${r.sub}</div>`;
    $id('g-txt').classList.remove('in'); void $id('g-txt').offsetWidth; $id('g-txt').classList.add('in');
    $id('g-next').textContent = end ? 'Enregistrer' : 'Fait'; $id('g-back').disabled = i === 0;
    const ph = this.phAt(i), f = PhColor.field(ph, darkMode()), g = $id('guide'); g.style.setProperty('--gf', f); setChrome(f);
    this.g.set(this.layers(i), true); this.g.effect(!end && r.fx === 'stir' ? 'stir' : null);
    this.say(end ? `${this.title} terminé` : `${$id('g-txt').querySelector('.g-verb').textContent} ${r.val.replace('mL', 'millilitres').replace('µL', 'microlitres').replace('mg', 'milligrammes').replace(/ g$/, ' grammes').replace('.', ',')}, ${$id('g-txt').querySelector('.g-name').textContent}`);
  },
  next() {
    if (this.i >= this.rows.length) { this.close(); this.done(); return; }
    const r = this.rows[this.i]; db.checked[r.k] = true; save(); haptic(18); this.i++; this.show(true);
    if (r.fx !== 'stir' && r.fx !== 'do') { const kind = r.fx === 'powder' ? 'powder' : 'pour', nx = this.rows[this.i]; this.g.effect(kind, r.tint || WATER); this.tm = setTimeout(() => this.g.effect(nx && nx.fx === 'stir' ? 'stir' : null), 1100); }
  },
  prev() { if (!this.i) return; this.i--; db.checked[this.rows[this.i].k] = false; save(); haptic(8); this.show(true); },
  voice() { this.speak = !this.speak; $id('g-voice').setAttribute('aria-pressed', this.speak); if (this.speak) this.show(false); else try { speechSynthesis.cancel(); } catch (e) {} },
  say(t) { if (!this.speak) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; speechSynthesis.speak(u); } catch (e) {} }
};
/** Niveau et couleur d'un mélange : incolore jusqu'au réglage du pH, puis couleur de l'indicateur. */
function mixGuide(rows, V, ph) {
  const s = rows.findIndex(r => r.fx === 'stir'), turn = s >= 0 ? s : rows.findIndex(r => r.to);
  return { phAt: i => (i > turn ? ph : null), layers: i => { let mL = 0, full = false; rows.slice(0, i).forEach(r => { mL += r.mL || 0; if (r.to) full = true; }); return [{ v: full ? 1 : Math.max(i ? .03 : 0, mL / V), c: i > turn ? PhColor.liquid(ph) : WATER }]; } };
}
function guideRecipe() {
  calcRecipe(); const o = window._rcp; if (o.block) { toast('Préparation impossible : voir l’alerte'); return; }
  const ph = o.r.ph != null ? o.r.ph : o.r.approx || null;
  Guide.open({ shape: 'flask', rows: o.rows, title: rcpTitle(o.r, o.f), sub: `${fmtMl(o.V)}, jusqu’au ${fmtDate(o.xp)}`, ...mixGuide(o.rows, o.V, ph), done: finishRecipe, refresh: renderRecipes });
}
function guide5X() {
  calc5X(); const b = window._5x; if (b.block || b.vH2o < -0.001) { toast('Préparation impossible : voir l’alerte'); return; }
  const mL = { m_phos: b.vPhos, m_dss: b.vDss, m_nan3: b.vNan3, m_d2o: b.vD2o, m_h2o: b.vH2o }, rows = window._5xRows.map((r, i, a) => ({ ...r, fx: 'pour', mL: mL[r.k], to: i === a.length - 1 ? 1 : 0 }));
  Guide.open({ shape: 'bottle', rows, title: `${b.sys.shortName} ${b.f}X`, sub: `${fmtMl(b.V_mL)}, jusqu’au ${fmtDate(b.xpPlanned)}`, ...mixGuide(rows, b.V_mL, b.ph), done: finish5X, refresh: calc5X });
}
function guideTube() {
  calcTube(); const t = window._tube; if (bottleMismatch() || t.vMust <= 0 || !getActiveSample()) { toast(!getActiveSample() ? 'Créez d’abord un échantillon' : 'Pipetage impossible : voir l’alerte'); return; }
  const ph = contentOf('b5x').ph, meta = { t5x: [t.vBuf, PhColor.liquid(ph)], tsmp: [t.vMust, SAMPLE], td2o: [t.vD2o, D2O] };
  const rows = window._tubeRows.map(r => ({ ...r, fx: 'pour', tint: meta[r.k][1] }));
  Guide.open({ shape: 'tube', rows, title: 'Tube prêt', sub: getActiveSample().name, phAt: () => ph, layers: i => rows.slice(0, i).map(r => ({ v: meta[r.k][0] / t.V, c: meta[r.k][1] })), done: finishTube, refresh: calcTube });
}

function bootUi() {
  const first = (location.hash || '').slice(1);
  document.querySelectorAll('.view').forEach(v => { if (v.id !== 'v-home') v.classList.remove('active'); });
  go($id('v-' + first) && !['calc', 'book', 'fiche', 'exp'].includes(first) ? first : 'home');
  Timers.boot();
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('600 20px "BM Cond"', 'pH₂ 7'), document.fonts.load('600 20px "BM Sans"')]).then(() => show(window._view.id, window._view.p)).catch(() => {});
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => show(window._view.id, window._view.p));
  document.addEventListener('keydown', e => { if (!$id('guide').classList.contains('open')) return; if (e.key === 'Escape') Guide.close(); if (e.key === 'ArrowRight') Guide.next(); if (e.key === 'ArrowLeft') Guide.prev(); });
}
