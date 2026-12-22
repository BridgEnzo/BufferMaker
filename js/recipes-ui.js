/*
 * BufferMaker — onglet Recettes et prélèvements sur les solutions en stock.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Dépend de js/app.js (db, save, logEvent, toast…) et de js/recipes.js (BMRecipes).
 */
const RCP_UNITS = ['mM', 'M', 'µM', 'g/L', 'mg/mL', '%w/v', '%v/v'];
const RCP_UNIT_LBL = { '%w/v': '% m/v', '%v/v': '% v/v' };
const fmtNum = v => String(+(+v).toPrecision(4));

function allRecipes() { return BMRecipes.RECIPES.concat(db.customRecipes || []); }
function recipeById(id) { return allRecipes().find(r => r.id === id); }
/** Empreinte de composition : un concentré n'est réutilisable que si la recette n'a pas changé depuis. */
function recipeSig(r) { return JSON.stringify([r.items.map(it => [it.p, it.c, it.u]), r.ph, r.ph != null ? r.adjust : '']); }
function rcpState() {
  db.recipe = { id: 'pbs', factor: 1, vol: 500, storage: 'c4', src: {}, from: '', ph: null, conc: null, ...(db.recipe || {}) };
  if (!recipeById(db.recipe.id)) Object.assign(db.recipe, { id: 'pbs', factor: 1, src: {}, from: '' });
  return db.recipe;
}
function rcpUsable(x) { return x.vol_mL > 0; }

/** Sources possibles : formes à peser de la même famille, puis solutions en stock. */
function itemSources(it) {
  const p = productById(it.p);
  if (!p) return [];
  const forms = [p, ...productsOfFamily(p.family).filter(x => x.id !== p.id)].map(x => ({ id: `p:${x.id}`, lbl: `${x.kind === 'liquid' ? 'Prélever' : 'Peser'} ${x.name}`, p: x }));
  const target = BMChem.ingredientMolar(p, it.c, it.u) * db.recipe.factor;
  const stock = db.solutions.filter(s => s.productId && s.C_M > target && rcpUsable(s) && (productById(s.productId) || {}).family === p.family)
    .map(s => ({ id: `s:${s.id}`, lbl: `${s.name} · ${s.lot} · reste ${fmtMl(s.vol_mL)}${solState(s) === 'expired' ? ' · PÉRIMÉ' : ''}`, s }));
  return forms.concat(stock);
}
function solState(s) { return BMChem.expiryStatus(s.expiresAt, now(), db.settings.warnDays).state; }

/** Recette effective : pour un tampon « à la carte », proportions calculées au pH et à la concentration choisis. */
function effRecipe(r) {
  if (!r || !r.sys) return r;
  const st = db.recipe, S = BUFFER_SYSTEMS[r.sys], ph = st.ph != null ? st.ph : r.ph, C = st.conc || r.c0, sp = BMChem.bufferSplit(S, C / 1000, ph, 25);
  const it = (f, M) => ({ p: productsOfFamily(f)[0].id, c: +(M * 1000).toPrecision(5), u: 'mM' });
  const items = S.comp2 ? [it(S.comp1, sp.acidM), it(S.comp2, sp.baseM)] : [it(S.comp1, C / 1000)];
  return { ...r, short: r.name, name: `${r.name} ${C} mM pH ${ph}`, ph, items, adjust: S.comp2 ? 'HCl ou NaOH' : S.titrant, titrM: S.comp2 ? 0 : S.mode === 'base_hcl' ? sp.acidM : sp.baseM };
}
function rcpTitle(r, f) { return r.maxX === 1 ? r.name : `${r.name} ${fmtNum(f)}X`; }
const unitTxt = (c, u) => `${fmtNum(c)} ${RCP_UNIT_LBL[u] || u}`;
/** Le calcul d'un ingrédient, écrit avec ses nombres. */
function calcText(src, it, c, V, val) {
  const L = `${fmtNum(V / 1000)} L`, q = productById(it.p);
  if (src.s) return `C₂ × V₂ ÷ C₁ = ${unitTxt(c, it.u)} × ${fmtMl(V)} ÷ ${unitTxt(src.s.conc != null && src.s.productId && !src.s.recipeId ? src.s.conc : src.s.C_M, src.s.recipeId ? 'M' : src.s.unit)} = ${val}`;
  if (it.u === '%v/v') return `${fmtNum(c)} mL pour 100 mL × ${fmtMl(V)} = ${val}`;
  if (it.u === '%w/v') return `${fmtNum(c)} g pour 100 mL × ${fmtMl(V)} = ${val}`;
  if (it.u === 'g/L' || it.u === 'mg/mL') return `${unitTxt(c, it.u)} × ${L} = ${val}`;
  return `${unitTxt(c, it.u)} × ${L} × ${src.p.mw} g/mol${src.p.kind === 'liquid' ? `${src.p.assay < 100 ? ` ÷ ${src.p.assay} %` : ''} ÷ ${src.p.density} g/mL` : ''} = ${val}`;
}

/** Calcule la préparation : étapes à cocher, solutions consommées, problèmes. */
function computeRecipe() {
  const st = rcpState(), r = effRecipe(recipeById(st.id)), V = st.vol, f = st.factor, sig = recipeSig(r), water = r.solvent || 'Eau Milli-Q';
  const out = { st, r, V, f, sig, rows: [], uses: [], block: '', warn: [], products: [], sources: [], calcs: [], fams: [] };
  const concentrates = db.solutions.filter(s => s.recipeId === r.id && s.sig === sig && s.factor > f && rcpUsable(s));
  out.concentrates = concentrates;
  const base = concentrates.find(s => s.id === st.from);
  if (base) {
    const v = V * f / base.factor;
    out.uses.push({ s: base, mL: v });
    out.rows.push({ k: 'r_conc', name: esc(base.name), sub: `${esc(base.lot)} · reste ${fmtMl(base.vol_mL)}`, val: fmtVol(v), color: 'var(--buf)', fx: 'pour', mL: v });
    out.rows.push({ k: 'r_qsp', name: water, sub: `jusqu’à ${fmtMl(V)}`, val: fmtVol(V - v), color: 'var(--water)', fx: 'pour', to: 1 });
    if (r.ph != null) out.rows.push({ k: 'r_ph', name: 'Vérifier le pH', sub: 'Il peut bouger à la dilution', val: `pH ${fmtNum(r.ph)}`, color: 'var(--accent)', fx: 'stir' });
    out.calcs.push({ n: base.name, t: `C₂ × V₂ ÷ C₁ = ${f}X × ${fmtMl(V)} ÷ ${base.factor}X = ${fmtVol(v)}` });
  } else {
    let liquid = 0;
    const main = [], late = [], post = [];
    r.items.forEach((it, i) => {
      const sources = itemSources(it);
      if (!sources.length) { out.block = `Produit introuvable dans la base (ingrédient ${i + 1}) : modifiez la recette`; return; }
      const src = sources.find(x => x.id === st.src[i]) || sources[0], q = productById(it.p);
      if (!it.post) out.fams.push(q.family);
      out.sources.push({ i, sources, cur: src.id, name: q.name });
      const c = it.c * f, when = it.post ? 'stérile, sous 60 °C' : it.late ? 'en dernier' : '', sub = `${unitTxt(c, it.u)} final${when ? ` · ${when}` : ''}`, box = it.post ? post : it.late ? late : main;
      let row;
      if (src.s) {
        const v = BMChem.dilutionVolume(src.s.C_M, BMChem.ingredientMolar(q, c, it.u), V);
        liquid += v; out.uses.push({ s: src.s, mL: v });
        if (v < 0.001) out.warn.push(`${src.s.name} : moins de 1 µL à prélever, diluez d’abord.`);
        row = { k: `r_${i}`, name: esc(src.s.name), sub: `${sub} · ${esc(src.s.lot)}`, val: fmtVol(v), color: 'var(--dss)', fx: 'pour', mL: v };
      } else {
        const a = BMChem.ingredientAmount(src.p, c, it.u, V, 100), liq = a.kind === 'liquid';
        out.products.push(src.p);
        if (liq) { liquid += a.volumeUl / 1000; if (a.volumeUl < 1) out.warn.push(`${src.p.name} : moins de 1 µL à prélever, préparez une solution mère.`); }
        else if (a.massMg < 10) out.warn.push(`${src.p.name} : moins de 10 mg à peser, une solution mère serait plus juste.`);
        row = { k: `r_${i}`, name: esc(src.p.name), sub, val: liq ? fmtVol(a.volumeUl / 1000) : fmtMg(a.massMg), color: 'var(--phos)', fx: liq ? 'pour' : 'powder', mL: liq ? a.volumeUl / 1000 : 0 };
      }
      box.push(row);
      out.calcs.push({ n: src.s ? src.s.name : src.p.name, t: calcText(src, it, c, V, row.val), role: BMKnow.ROLES[q.family] || q.note || '' });
    });
    if (liquid > V * 1.0001) out.block = out.block || `Les liquides prennent ${fmtMl(liquid)}, plus que le volume final. Prenez des solutions mères plus concentrées ou pesez.`;
    const start = 0.8 * V - liquid;
    if (start > 0.05 * V) out.rows.push({ k: 'r_h2o', name: water, sub: 'Pour dissoudre', val: fmtVol(start), color: 'var(--water)', fx: 'pour', mL: start });
    out.rows.push(...main);
    if (r.ph != null) { const t = r.titrM ? BMChem.dilutionVolume(1, r.titrM, V) : 0; out.rows.push({ k: 'r_ph', name: `Ajuster avec ${esc(r.adjust || 'HCl ou NaOH')}`, sub: t ? `environ ${fmtVol(t)} à 1 M, au pH-mètre` : 'Au pH-mètre, avant de compléter', val: `pH ${fmtNum(r.ph)}`, color: 'var(--accent)', fx: 'stir' }); if (t) out.calcs.push({ n: `${r.adjust} 1 M, estimation`, t: `${fmtNum(r.titrM * 1000)} mM à neutraliser × ${fmtNum(V / 1000)} L ÷ 1 M = ${fmtVol(t)}` }); }
    out.rows.push(...late);
    out.rows.push({ k: 'r_qsp', name: r.solvent ? `Compléter (${r.solvent})` : 'Compléter à l’eau', sub: 'Volume final', val: fmtVol(V), color: 'var(--water)', fx: 'pour', to: 1 });
    (r.then || []).forEach((t, k) => out.rows.push({ k: `r_t${k}`, name: t.n, sub: t.s, val: t.v, color: 'var(--water)', fx: 'do' }));
    out.rows.push(...post);
    if (r.maxX && f > r.maxX) out.warn.push(`Au-delà de ${r.maxX}X, tout risque de ne pas se dissoudre.`);
    out.clash = BMKnow.conflicts(out.fams, r.ph);
    const bad = out.clash.find(c => c.lvl === 3); if (bad) out.azide = `<div class="hz strong"><b>Danger : ${bad.t}.</b> ${bad.d}</div>`;
    out.clash.filter(c => c.lvl < 3).forEach(c => out.warn.push(`${c.t} : ${c.d}`));
  }
  const days = BMChem.shelfLifeDays(stabProfile(r.stab), st.storage);
  out.days = days;
  out.xp = days ? BMChem.earliest(BMChem.expiryFrom(now(), days), out.uses.map(u => u.s.expiresAt)) : null;
  // Une même solution peut servir à plusieurs ingrédients : on additionne avant de comparer au stock.
  const tot = new Map();
  out.uses.forEach(u => tot.set(u.s, (tot.get(u.s) || 0) + u.mL));
  out.problems = [...tot].flatMap(([s, mL]) => [
    mL > s.vol_mL * 1.005 ? `${s.name} : il faut ${fmtMl(mL)}, reste ${fmtMl(s.vol_mL)}` : '',
    solState(s) === 'expired' ? `${s.name} (${s.lot}) périmé depuis le ${fmtDate(s.expiresAt)}` : ''
  ].filter(Boolean));
  return out;
}

function renderRecipes() {
  const box = document.getElementById('rcp-card');
  if (!box) return;
  const st = rcpState(), raw = recipeById(st.id), r = effRecipe(raw), groups = {};
  allRecipes().forEach(x => { const b = bookOf(x).t; (groups[b] = groups[b] || []).push(x); });
  const pills = [1, 2, 5, 10, 20, 50, 100].filter(x => x <= (r.maxX || 10));
  const factors = pills.length > 4 ? [1, 5, 10, pills[pills.length - 1] === 100 ? 100 : pills[pills.length - 1]] .filter((x, i, a) => a.indexOf(x) === i) : pills;
  document.getElementById('rcp-select').innerHTML = Object.entries(groups).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(x => `<option value="${x.id}" ${x.id === r.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
  document.getElementById('rcp-name').textContent = r.short || r.name;
  drawRcpPh(r);
  const tab = window._rcpTab || 'do', S = r.sys && BUFFER_SYSTEMS[r.sys];
  box.innerHTML = `
    <p class="lead">${esc(raw.use || raw.note || '')}</p>
    ${S ? `<div class="ph-slide"><input type="range" id="rcp-phs" min="${S.rangeMin}" max="${S.rangeMax}" step="0.1" value="${r.ph}" aria-label="pH" style="--g:${PhColor.range(S.rangeMin, S.rangeMax)}" oninput="setPh(this.value)"><div><span>${S.rangeMin}</span><span>glissez pour choisir le pH</span><span>${S.rangeMax}</span></div></div>` : ''}
    <div class="amount"><label class="big-vol"><input type="text" inputmode="decimal" id="rcp-vol" aria-label="Volume final en mL" value="${st.vol}" oninput="setRecipe('vol', this.value)"><span>mL</span></label>
      <div class="vol-steps">${[50, 100, 500, 1000].map(v => `<button class="${v === st.vol ? 'active' : ''}" onclick="document.getElementById('rcp-vol').value=${v};setRecipe('vol', ${v});renderRecipes()">${v < 1000 ? v : '1 L'}</button>`).join('')}</div></div>
    ${S ? `<div class="seg" style="grid-template-columns:repeat(5,1fr)">${[10, 20, 50, 100, 200].map(c => `<button class="${c === (st.conc || r.c0) ? 'active' : ''}" onclick="setRecipe('conc', ${c})">${c}<small> mM</small></button>`).join('')}</div>` : factors.length > 1 ? `<div class="seg" style="grid-template-columns:repeat(${factors.length},1fr);">${factors.map(x => `<button class="${x === st.factor ? 'active' : ''}" onclick="setRecipe('factor', ${x})">${x}X</button>`).join('')}</div>` : ''}
    <button class="btn-main go" onclick="guideRecipe()">Commencer la préparation</button>
    <div class="folio" role="tablist">${[['do', 'Étapes'], ['calc', 'Calculs'], ['why', 'Comprendre']].map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'active' : ''}" onclick="setRcpTab('${k}')">${l}</button>`).join('')}</div>
    <div id="rcp-body"></div>
    <div class="row-btns"><button class="btn-ghost" onclick="openRecipeEditor('${r.id}')">${r.custom ? 'Modifier' : 'Copier et adapter'}</button><button class="btn-ghost" onclick="openRecipeEditor()">Nouvelle recette</button></div>`;
  calcRecipe();
}
function setRcpTab(t) { window._rcpTab = t; haptic(6); document.querySelectorAll('.folio button').forEach((b, i) => { const on = ['do', 'calc', 'why'][i] === t; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); }); calcRecipe(); }
function drawRcpPh(r) { document.getElementById('rcp-ph').innerHTML = r.ph != null ? `<b>${(+r.ph).toFixed(1)}</b><span>pH visé</span>` : r.approx ? `<b>${fmtNum(r.approx)}</b><span>pH naturel</span>` : ''; }
/** Curseur de pH d'un tampon à la carte : l'écran suit le doigt. */
function setPh(v) { const st = rcpState(); st.ph = +(+v).toFixed(1); st.from = ''; db.checked = {}; save(); drawRcpPh(effRecipe(recipeById(st.id))); calcRecipe(); }
/** Ce que le pH de cette recette a de particulier. */
function phNotes(r, fams) {
  const n = [], has = f => fams.includes(f), row = (name, d) => `<table class="tt"><tr><th>${name}</th><td>4 °C</td><td>25 °C</td><td>37 °C</td></tr><tr><th>pH réel</th>${[4, 25, 37].map(T => `<td>${(r.ph + d * (T - 25)).toFixed(2)}</td>`).join('')}</tr></table>`;
  if (r.ph != null) { if (has('tris')) n.push(`<p>Réglé à 25 °C, ce tampon bouge avec la température. S’il sert à 4 °C, réglez-le à <b>${(r.ph - 0.028 * 21).toFixed(2)}</b> à 25 °C.</p>${row('Tris', -0.028)}`); else if (has('hepes')) n.push(row('HEPES', -0.014)); }
  const b = r.ph != null && BMKnow.BUFFERS.find(x => (r.sys && x.sys === r.sys) || (!r.sys && ((x.n === 'Tris' && has('tris')) || (x.n === 'HEPES' && has('hepes')) || (x.n === 'Phosphate' && (has('nah2po4') || has('na2hpo4'))))));
  if (b) { const pw = Math.round(BMChem.bufferPower(r.ph, b.pka) * 100); n.push(`<div class="power"><span>Pouvoir tampon à pH ${fmtNum(r.ph)}</span><b>${b.pk ? '3 pKa' : pw + ' %'}</b><i><u style="width:${b.pk ? 100 : pw}%"></u></i></div>${!b.pk && pw < 40 ? `<p>À ${Math.abs(r.ph - b.pka).toFixed(1)} unité de son pKa (${b.pka}), le ${b.n} résiste mal : augmentez sa concentration ou changez de tampon.</p>` : ''}`); }
  if (r.ph == null) n.push(`<p>${r.approx ? `Le mélange se place seul vers pH ${fmtNum(r.approx)}. ` : ''}Pas de réglage de pH pour cette recette.</p>`);
  return n.join('');
}
function calcRecipe() {
  const o = computeRecipe(), st = o.st, tab = window._rcpTab || 'do', r = o.r;
  window._rcp = o;
  const opt = (id, lbl, cur) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(lbl)}</option>`;
  const alerts = [o.block, ...o.problems].filter(Boolean).map(t => `<div class="alert" style="display:block">${esc(t)}</div>`).join('') + (o.azide || '');
  const open = document.getElementById('rcp-src') && document.getElementById('rcp-src').open;
  let html;
  if (tab === 'do') {
    const conc = o.concentrates.length ? `<div class="field" style="margin-bottom:10px;"><label>Point de départ</label><select class="txt" id="rcp-from" onchange="setRecipe('from', this.value)">${opt('', 'Préparer depuis zéro', st.from)}${o.concentrates.map(s => opt(s.id, `Diluer ${s.name} · ${s.lot} · reste ${fmtMl(s.vol_mL)}`, st.from)).join('')}</select></div>` : '';
    const ch = o.sources.filter(x => x.sources.length > 1);
    const src = ch.length ? `<details class="rcp-src" id="rcp-src" ${open ? 'open' : ''}><summary>Mes flacons et mes formes (${ch.length})</summary>${ch.map(x => `<div class="field"><label>${esc(x.name)}</label><select class="txt" onchange="setRecipeSource(${x.i}, this.value)">${x.sources.map(s => opt(s.id, s.lbl, x.cur)).join('')}</select></div>`).join('')}</details>` : '';
    html = conc + src + alerts + stepsHtml(o.rows, 'calcRecipe', 'btn-rcp-done') + (o.warn.length ? `<div class="hz">${o.warn.map(esc).join('<br>')}</div>` : '') + hazardHtml(o.products) +
      `<div class="field" style="margin-top:14px"><label>Conservation</label><select class="txt" id="rcp-storage" onchange="setRecipe('storage', this.value)">${storageOpts(st.storage)}</select></div><button class="btn-text" id="btn-rcp-done" onclick="finishRecipe()">Enregistrer sans le mode guidé</button>`;
  } else if (tab === 'calc') {
    html = alerts + o.calcs.map(c => `<div class="calc"><b>${esc(c.n)}</b><p>${esc(c.t)}</p></div>`).join('') + (r.sys ? `<div class="calc"><b>Répartition acide / base</b><p>${BUFFER_SYSTEMS[r.sys].pkas ? 'Bilan de charge sur les 3 pKa apparents : 2,97 · 4,39 · 5,73' : `[base] ÷ [acide] = 10^(pH − pKa) = 10^(${r.ph} − ${BUFFER_SYSTEMS[r.sys].pka}) = ${fmtNum(Math.pow(10, r.ph - BUFFER_SYSTEMS[r.sys].pka))}`}</p></div>` : '');
  } else {
    const p = stabProfile(r.stab), d = v => (v ? `${v} j` : 'non');
    html = `<h3>Le pH</h3><div class="ph-notes">${phNotes(r, o.fams)}</div>
      ${(r.tips || []).length ? `<h3>À savoir</h3><ul class="tips">${r.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${o.calcs.some(c => c.role) ? `<h3>Pourquoi ces ingrédients</h3>${o.calcs.filter(c => c.role).map(c => `<div class="calc"><b>${esc(c.n)}</b><p>${esc(c.role)}</p></div>`).join('')}` : ''}
      <h3>Conservation</h3><table class="tt"><tr><td>Ambiante</td><td>2–8 °C</td><td>−20 °C</td><td>−80 °C</td></tr><tr>${['rt', 'c4', 'm20', 'm80'].map(k => `<td><b>${d(p[k])}</b></td>`).join('')}</tr></table><p class="fine">Durées indicatives, à adapter à votre labo.${p.note ? ` ${esc(p.note)}` : ''}</p>`;
  }
  document.getElementById('rcp-body').innerHTML = html;
  document.getElementById('rcp-xp').innerHTML = o.days ? `jusqu’au ${fmtDate(o.xp)}` : 'conservation déconseillée';
  drawRecipeHero(o); paintStamp(r);
}
function setRecipe(k, v) {
  const st = rcpState();
  if (k === 'vol') { const n = num(v, NaN); if (!(n > 0)) return; st.vol = n; db.checked = {}; save(); calcRecipe(); return; }
  haptic(6);
  st[k] = v;
  if (k === 'id') { const n = recipeById(v); Object.assign(st, { src: {}, from: '', factor: n.x || 1, ph: null, conc: null, storage: stabProfile(n.stab).c4 && !stabProfile(n.stab).rt ? 'm20' : n.stab === 'salt' || n.stab === 'detergent' || n.stab === 'base' || n.stab === 'acid' ? 'rt' : 'c4' }); }
  if (k !== 'storage') db.checked = {};
  save(); renderRecipes();
}
function setRecipeSource(i, v) { rcpState().src[i] = v; db.checked = {}; save(); calcRecipe(); }

function finishRecipe() {
  const v = num(document.getElementById('rcp-vol').value, 0);
  if (!(v > 0)) { toast('Volume requis'); return; }
  calcRecipe();
  const o = window._rcp;
  if (o.block) { toast('Préparation impossible : voir l’alerte'); return; }
  if (!o.days) { toast('Choisir une conservation compatible'); return; }
  const pb = o.problems.concat(o.azide ? [azideText(o.r.ph)] : []);
  if (pb.length) askConfirm('Enregistrer malgré tout ?', pb, 'Enregistrer', () => commitRecipe(o, pb));
  else commitRecipe(o, pb);
}
function commitRecipe(o, pb) {
  const snap = JSON.stringify(db), lot = nextLot('R');
  o.uses.forEach(u => { u.s.vol_mL = Math.max(0, +(u.s.vol_mL - u.mL).toFixed(4)); });
  const comp = o.r.items.map(it => `${(productById(it.p) || {}).name} ${fmtNum(it.c * o.f)} ${RCP_UNIT_LBL[it.u] || it.u}`).join(', ');
  // Une recette à un seul produit dissous devient une solution mère utilisable ailleurs.
  const one = o.r.items.length === 1 && !o.r.solvent ? o.r.items[0] : null, op = one && productById(one.p), single = op && !op.mix ? { productId: one.p, C_M: +BMChem.ingredientMolar(op, one.c * o.f, one.u).toPrecision(6) } : {};
  const sol = { id: uid('sol_'), lot, recipeId: o.r.id, sig: o.sig, factor: o.f, name: rcpTitle(o.r, o.f), conc: o.f, unit: 'X', ...single, composition: comp, ph: o.r.ph != null ? o.r.ph : o.r.approx || null,
    vol_mL: o.V, init_mL: o.V, purity: '', amount: '', storage: o.st.storage, preparedAt: now(), expiresAt: o.xp, operator: db.settings.operator || '' };
  db.solutions.unshift(sol);
  const done = o.rows.filter(r => !/^r_(h2o|qsp|ph|t\d)/.test(r.k)).map(r => `${r.name.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')} : ${r.val}`).join(' · ');
  const lots = [...new Set(o.uses.map(u => `${u.s.name} ${u.s.lot}`))];
  logEvent('solution', `${sol.name} préparé (lot ${lot}) : ${fmtMl(o.V)}${o.r.ph != null ? `, pH visé ${fmtNum(o.r.ph)}` : ''}\n${done}\nq.s.p. ${fmtMl(o.V)} ${o.r.solvent || 'H₂O'} · ${storageLbl(o.st.storage)} · péremption ${fmtDate(o.xp)}${lots.length ? `\nLots utilisés : ${lots.join(' · ')}` : ''}${problemNote(pb)}`, null, { ref: sol.id, v: { s: 'bottle', n: solShort(sol), ph: sol.ph } });
  db.checked = {};
  save(); renderRecipes(); haptic([12, 40, 18]);
  toast(`${sol.name} · lot ${lot}`, () => restoreSnapshot(snap, 'Préparation annulée, stocks restaurés'));
  stampRecipe(o.r, () => shelve(sol.id));
}

// ---------- Éditeur de recette ----------
function openRecipeEditor(id) {
  const r = id && effRecipe(recipeById(id));
  const set = (i, v) => { document.getElementById(i).value = v; };
  window._re = { id: r && r.custom ? r.id : null, maxX: r ? r.maxX : 10, solvent: r && r.solvent, then: r && r.then, items: r ? r.items.map(it => ({ ...it })) : [{ p: 'tris', c: 50, u: 'mM' }, { p: 'nacl', c: 150, u: 'mM' }] };
  document.getElementById('re-title').textContent = window._re.id ? 'Modifier la recette' : 'Nouvelle recette';
  document.getElementById('re-stab').innerHTML = Object.entries(STABILITY).map(([k, s]) => `<option value="${k}">${esc(s.lbl)}</option>`).join('');
  set('re-name', r ? (r.custom ? r.name : `${r.name} (perso.)`) : ''); set('re-ph', r && r.ph != null ? r.ph : '');
  set('re-adjust', (r && r.adjust) || 'HCl'); set('re-stab', r ? r.stab : 'recipe'); set('re-note', r ? r.note || '' : '');
  document.getElementById('re-del').style.display = window._re.id ? '' : 'none';
  reRender();
  document.getElementById('recipeModal').classList.add('open');
}
function reRender() {
  document.getElementById('re-items').innerHTML = window._re.items.map((it, i) => `
    <div class="re-item">
      <div class="field"><select class="txt" aria-label="Produit" onchange="window._re.items[${i}].p=this.value">${productOptions(it.p)}</select></div>
      <div class="field"><input type="text" inputmode="decimal" aria-label="Concentration" value="${esc(it.c)}" onchange="window._re.items[${i}].c=num(this.value, 0)"></div>
      <div class="field"><select class="txt" aria-label="Unité" onchange="window._re.items[${i}].u=this.value">${RCP_UNITS.map(u => `<option value="${u}" ${u === it.u ? 'selected' : ''}>${RCP_UNIT_LBL[u] || u}</option>`).join('')}</select></div>
      <button class="btn-ghost icon del" aria-label="Retirer" onclick="window._re.items.splice(${i},1);reRender()">✕</button>
    </div>`).join('');
}
function reAdd() { window._re.items.push({ p: 'nacl', c: 100, u: 'mM' }); reRender(); }
function saveRecipe() {
  const v = i => document.getElementById(i).value.trim(), e = window._re, name = v('re-name');
  const phRaw = v('re-ph'), ph = phRaw ? num(phRaw, NaN) : null;
  const bad = e.items.find(it => !(it.c > 0)), badU = e.items.find(it => it.u === '%v/v' && (productById(it.p) || {}).kind !== 'liquid');
  const err = !name ? 'Nom requis' : !e.items.length ? 'Au moins un ingrédient' : bad ? 'Une concentration est vide' : badU ? '% v/v est réservé aux liquides' : ph !== null && !(ph > 0 && ph < 14) ? 'pH invalide' : '';
  if (err) { toast(err); return; }
  const r = { id: e.id || uid('rcp_'), custom: true, group: 'Mes recettes', book: 'mine', use: v('re-note') || 'Recette de votre labo.', name, ph, adjust: ph != null ? v('re-adjust') : '', stab: v('re-stab'), maxX: e.maxX || 10, note: v('re-note'), solvent: e.solvent, then: e.then, items: e.items.map(it => ({ p: it.p, c: it.c, u: it.u, late: it.late, post: it.post })) };
  if (e.id) db.customRecipes = db.customRecipes.map(x => (x.id === e.id ? r : x)); else db.customRecipes.push(r);
  logEvent('protocol', `Recette ${e.id ? 'modifiée' : 'créée'} : ${name}${ph != null ? `, pH ${fmtNum(ph)}` : ''}\n${r.items.map(it => `${productById(it.p).name} ${fmtNum(it.c)} ${RCP_UNIT_LBL[it.u] || it.u}`).join(' · ')}`);
  Object.assign(rcpState(), { id: r.id, src: {}, from: '', factor: 1 });
  db.checked = {}; save(); closeModal('recipeModal'); if (activeView() === 'recipes') renderRecipes(); else go('recipes'); toast('Recette enregistrée');
}
function deleteRecipe() {
  const e = window._re, r = e.id && recipeById(e.id);
  if (!r) return;
  const snap = JSON.stringify(db);
  db.customRecipes = db.customRecipes.filter(x => x.id !== e.id);
  logEvent('delete', `Recette supprimée : ${r.name}`);
  rcpState(); save(); closeModal('recipeModal'); go('book', 'mine');
  toast('Recette supprimée', () => restoreSnapshot(snap, 'Recette restaurée'));
}

// ---------- Prélever dans une solution en stock ----------
function openUseSolution(id) {
  const x = db.solutions.find(s => s.id === id);
  if (!x) return;
  window._useId = id;
  document.getElementById('use-title').textContent = x.name;
  document.getElementById('use-info').innerHTML = `Lot ${esc(x.lot)} · reste ${fmtMl(x.vol_mL)}<br>${x.composition ? `${esc(x.composition)}<br>` : ''}Périme le ${fmtDate(x.expiresAt)}${solState(x) === 'expired' ? ' · <b>PÉRIMÉ</b>' : ''}`;
  document.getElementById('use-vol').value = ''; document.getElementById('use-for').value = '';
  document.getElementById('use-smp').innerHTML = '<option value="">Aucun</option>' + db.samples.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  document.getElementById('useModal').classList.add('open');
}
function confirmUse() {
  const x = db.solutions.find(s => s.id === window._useId), v = num(document.getElementById('use-vol').value, 0);
  if (!x) return;
  if (!(v > 0)) { toast('Volume requis'); return; }
  if (v > x.vol_mL * 1.005) { toast(`Il ne reste que ${fmtMl(x.vol_mL)}`); return; }
  const why = document.getElementById('use-for').value.trim(), smp = document.getElementById('use-smp').value, name = (db.samples.find(s => s.id === smp) || {}).name;
  const commit = pb => {
    const snap = JSON.stringify(db);
    x.vol_mL = Math.max(0, +(x.vol_mL - v).toFixed(4));
    logEvent('solution', `${fmtMl(v)} de ${x.name} (lot ${x.lot}) utilisés${why ? ` : ${why}` : ''}${name ? ` → ${name}` : ''} (reste ${fmtMl(x.vol_mL)})${problemNote(pb)}`, smp || null, { ref: x.id, v: { s: 'falcon', n: x.name, ph: solPh(x) } });
    save(); closeModal('useModal'); renderSolutions();
    toast(`${fmtMl(v)} prélevés`, () => restoreSnapshot(snap, 'Prélèvement annulé'));
  };
  if (solState(x) === 'expired') askConfirm('Solution périmée', [`${x.name} (lot ${x.lot}) a expiré le ${fmtDate(x.expiresAt)}`], 'Utiliser quand même', () => commit([`${x.name} périmé`])); else commit([]);
}
