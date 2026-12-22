/*
 * BufferMaker — livres, calculs, fiches, labo pH, quiz, minuteurs, recherche.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 */
const VIEW_LBL = { home: 'Paillasse', books: 'Livres', tools: 'Calculs', know: 'Fiches', journal: 'Cahier', samples: 'Échantillons', analyses: 'Tubes', atlas: 'Quel tampon ?', recipes: 'Recette', mix: 'Mélanges', quiz: 'Quiz', lab: 'Labo pH', products: 'Pesée', tube: 'Tube', mothers: 'Mères', '5x': 'Tampon RMN', fiche: 'Fiche', calc: 'Calcul', exp: 'Manip', settings: 'Réglages' };
const VIEW_NAME = v => !v ? 'Paillasse' : v.id === 'book' ? bookById(v.p).t : VIEW_LBL[v.id] || 'Retour';
const bookById = id => BMRecipes.BOOKS.find(b => b.id === id) || BMRecipes.BOOKS[0];
const bookOf = r => bookById(r.custom ? 'mine' : r.book || 'mine');
const recipesOf = id => allRecipes().filter(r => bookOf(r).id === id);
const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
function renderPage(id, p) { const f = { books: renderBooks, book: renderBook, tools: renderTools, calc: renderCalc, know: renderKnow, fiche: renderFiche, atlas: renderAtlas, lab: renderLab, mix: renderMix, quiz: renderQuiz }[id]; if (f) f(p); }

// ==================== COUVERTURES ====================
const rnd = s => { let x = s; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
const COVER = {
  ph: { bg: '#f4efe2', ink: '#0f2322', art: () => [3, 4, 5, 6, 7, 7.5, 8, 8.5, 9, 10].map((p, i) => `<path d="M60 178 L${60 + 150 * Math.cos(Math.PI * (1.06 + i * .088))} ${178 + 150 * Math.sin(Math.PI * (1.06 + i * .088))} L${60 + 150 * Math.cos(Math.PI * (1.06 + (i + 1) * .088))} ${178 + 150 * Math.sin(Math.PI * (1.06 + (i + 1) * .088))}Z" fill="${PhColor.field(p, false)}"/>`).join('') + '<circle cx="60" cy="178" r="34" fill="#f4efe2"/>' },
  stock: { bg: '#f2b632', ink: '#2a1c00', art: () => [[4, 96, '#d8452f', 40], [46, 78, '#1f5fb4', 58], [84, 108, '#0f2322', 26]].map(([x, y, c, l]) => `<path d="M${x + 9} ${y}h14v10c8 3 11 7 11 14V162H${x - 2}v-${138 - y}c0-7 3-11 11-14z" fill="#fff8e4"/><path d="M${x - 2} ${162 - l}h36V162h-36z" fill="${c}"/><rect x="${x + 6}" y="${y - 12}" width="20" height="13" fill="#2a1c00"/>`).join('') },
  salts: { bg: '#2468b8', ink: '#fff', art: () => [[60, 92], [34, 107], [86, 107], [60, 122], [8, 122], [112, 122], [34, 137], [86, 137], [60, 152]].map(([x, y], i) => `<path d="M${x} ${y - 15}l26 15-26 15-26-15z" fill="${i % 3 ? '#a9d2f5' : '#fff'}"/><path d="M${x - 26} ${y}l26 15v30l-26-15z" fill="#5a9bdc"/><path d="M${x + 26} ${y}l-26 15v30l26-15z" fill="#143f78"/>`).join('') },
  dna: { bg: '#d8452f', ink: '#fff', art: () => { let s = ''; for (let i = 0; i <= 16; i++) { const y = 66 + i * 6.4, a = i * .5, x1 = 60 + 34 * Math.sin(a), x2 = 60 - 34 * Math.sin(a); s += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${i % 2 ? '#ffd166' : '#5b120a'}" stroke-width="3.2"/>`; } const c = k => Array.from({ length: 53 }, (_, i) => `${i ? 'L' : 'M'}${60 + k * 34 * Math.sin(i * .1538)} ${66 + i * 1.969}`).join(''); return s + `<path d="${c(1)}" fill="none" stroke="#fff" stroke-width="6"/><path d="${c(-1)}" fill="none" stroke="#ffd9d1" stroke-width="6"/>`; } },
  prot: { bg: '#4a2a7c', ink: '#fff', art: () => { const r = rnd(11); let s = '<rect x="12" y="70" width="96" height="98" fill="#d9cdf0"/>'; for (let l = 0; l < 6; l++) { s += `<rect x="${17 + l * 15}" y="70" width="11" height="6" fill="#4a2a7c"/>`; for (let b = 0; b < (l ? 5 : 8); b++) s += `<rect x="${17 + l * 15}" y="${84 + (l ? r() * 78 : b * 10)}" width="11" height="${l ? 2 + r() * 4 : 2}" fill="#2b2fa8" opacity="${l ? .35 + r() * .6 : .8}"/>`; s += l > 2 ? `<rect x="${17 + l * 15}" y="121" width="11" height="7" fill="#1a1d80"/>` : ''; } return s; } },
  micro: { bg: '#1d7a55', ink: '#fff', art: () => { const r = rnd(7); let s = '<circle cx="66" cy="124" r="56" fill="#0f5439"/><circle cx="66" cy="121" r="56" fill="#f3dfa2"/><circle cx="66" cy="121" r="50" fill="#ecd183"/>'; for (let i = 0; i < 34; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 43, z = 1.8 + r() * 3.6; s += `<circle cx="${66 + d * Math.cos(a)}" cy="${121 + d * Math.sin(a)}" r="${z}" fill="${i % 5 ? '#fffdf0' : '#2468b8'}"/>`; } return s; } },
  cell: { bg: '#f08fae', ink: '#3b0718', art: () => [[32, 96, 30, 26], [90, 88, 32, 29], [58, 142, 36, 28], [108, 144, 24, 27], [6, 148, 24, 25]].map(([x, y, a, b], i) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#ffe3ea" stroke="#c43f69" stroke-width="3" transform="rotate(${i * 23} ${x} ${y})"/><ellipse cx="${x - 7}" cy="${y + 5}" rx="${a * .36}" ry="${a * .27}" fill="#d65a83" transform="rotate(${i * 40} ${x - 7} ${y + 5})"/>${[[.4, -.5], [.62, -.1], [.3, .55], [-.2, -.6], [.58, .32]].map(([u, v], k) => `<ellipse cx="${x + u * a}" cy="${y + v * b}" rx="${k % 2 ? 4.5 : 2.4}" ry="${k % 2 ? 2 : 2.4}" fill="${k % 2 ? '#4a2a7c' : '#e98aa8'}" transform="rotate(${k * 50} ${x + u * a} ${y + v * b})"/>`).join('')}`).join('') },
  nmr: { bg: '#0f2322', ink: '#fff', art: () => { const pk = [[14, 22], [20, 40], [24, 34], [40, 76], [44, 58], [52, 18], [66, 30], [70, 54], [74, 30], [88, 92], [98, 26], [108, 16]]; let d = 'M0 162'; for (let x = 0; x <= 120; x += .5) { let y = 0; pk.forEach(([p, h]) => { y += h / (1 + Math.pow((x - p) / .75, 2)); }); d += `L${x} ${(162 - y).toFixed(1)}`; } return `<path d="${d}" fill="none" stroke="#56c78c" stroke-width="2"/><path d="M0 170h120M10 170v4M35 170v4M60 170v4M85 170v4M110 170v4" stroke="#fff" stroke-width="1.5"/>`; } },
  mine: { bg: '#c99b62', ink: '#2c1a05', art: () => '<rect x="18" y="82" width="84" height="66" fill="#fffaf0" transform="rotate(-4 60 115)"/><path d="M28 98l58-4M28 110l64-5M29 122l50-4M30 134l40-3" stroke="#2468b8" stroke-width="2.5" stroke-linecap="round"/><path d="M46 74l28-2 1 13-28 2z" fill="#f2e2a0" opacity=".9"/><circle cx="92" cy="140" r="17" fill="none" stroke="#6b3d10" stroke-width="3" opacity=".45"/>' }
};
function coverHtml(b) {
  const c = COVER[b.id], l = recipesOf(b.id), n = l.filter(r => db.stamps[r.id]).length;
  return `<span class="cover" style="background:${c.bg};color:${c.ink}"><svg viewBox="0 0 120 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${c.art()}</svg><b>${b.t}</b><small>${l.length ? `${l.length} recettes${n ? `, ${n} faite${n > 1 ? 's' : ''}` : ''}` : 'à écrire'}</small></span>`;
}
function renderBooks() {
  const tot = allRecipes().length, done = Object.keys(db.stamps).filter(k => recipeById(k)).length;
  $id('v-books').innerHTML = `<div class="tiles lib"><div class="page-top"><h1>Livres</h1><button class="round" aria-label="Rechercher" onclick="openFind()"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg></button></div>
    <p>${done ? `${done} recette${done > 1 ? 's' : ''} tamponnée${done > 1 ? 's' : ''} sur ${tot}.` : `${tot} recettes. Chaque préparation réussie y laisse un tampon.`}</p>
    <div class="bookshelf">${BMRecipes.BOOKS.map(b => `<button class="book" onclick="openBook('${b.id}', this)">${coverHtml(b)}</button>`).join('')}</div></div>`;
}
/** Le livre s'ouvre : sa couverture grandit et pivote sur sa tranche. */
function openBook(id, el) {
  haptic(10);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { go('book', id); return; }
  const r = el.querySelector('.cover').getBoundingClientRect(), f = document.createElement('div');
  f.className = 'opening'; f.innerHTML = coverHtml(bookById(id));
  Object.assign(f.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.appendChild(f);
  const w = Math.min(innerWidth, 1080), s = Math.max(w / r.width, innerHeight / r.height), an = f.animate([{ transform: 'none' }, { transform: `translate(${(innerWidth - w) / 2 - r.left}px,${-r.top}px) scale(${s})`, offset: .55 }, { transform: `translate(${(innerWidth - w) / 2 - r.left}px,${-r.top}px) scale(${s}) perspective(${r.width * 5}px) rotateY(-100deg)` }], { duration: 760, easing: 'cubic-bezier(.5,0,.2,1)' });
  setTimeout(() => go('book', id), 420); an.onfinish = () => f.remove(); setTimeout(() => f.remove(), 1200);
}
function renderBook(id) {
  const b = bookById(id), c = COVER[b.id], l = recipesOf(b.id);
  $id('v-book').innerHTML = `<header class="book-head" style="background:${c.bg};color:${c.ink}"><svg viewBox="0 0 120 170" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">${c.art()}</svg><button class="back" onclick="back()"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg><span></span></button><h1>${b.t}</h1><p>${b.s}</p></header>
    <div class="toc">${l.map(r => { const ph = r.ph != null ? r.ph : r.approx || null; return `<button onclick="haptic();openRecipe('${r.id}')"><i style="background:${r.sys ? PhColor.range(BUFFER_SYSTEMS[r.sys].rangeMin, BUFFER_SYSTEMS[r.sys].rangeMax) : PhColor.field(ph, false)}"></i><span><b>${esc(r.name)}</b><small>${esc(r.use || r.note || '')}</small></span>${db.stamps[r.id] ? `<em>${stampSvg(r, 46)}</em>` : r.sys ? `<u>${BUFFER_SYSTEMS[r.sys].rangeMin}–${BUFFER_SYSTEMS[r.sys].rangeMax}</u>` : ph != null ? `<u>pH ${fmtNum(ph)}</u>` : ''}</button>`; }).join('')}
    ${b.id === 'mine' ? `<div class="card flat" style="padding-top:20px"><p class="fine">Écrivez vos recettes, ou ouvrez une recette existante et choisissez « Copier et adapter ».</p><button class="btn-main" onclick="openRecipeEditor()">Écrire une recette</button></div>` : ''}
    ${b.id === 'nmr' ? `<h2 class="card-title sub">Outils RMN</h2>${[['tube', 'Préparer un tube', 'Volumes d’échantillon, de tampon et de D₂O'], ['5x', 'Tampon concentré nX', 'Tampon, référence et azoture en un flacon'], ['mothers', 'Solutions mères RMN', 'Phosphate, DSS, azoture, D₂O'], ['analyses', 'Portoir et suivi', 'Du tube préparé au spectre traité']].map(([v, t, d]) => `<button onclick="haptic();go('${v}')"><i style="background:#0f2322"></i><span><b>${t}</b><small>${d}</small></span>${chev}</button>`).join('')}` : ''}</div>`;
}
function openRecipe(id) { if (rcpState().id !== id) { setRecipe('id', id); } window._rcpTab = 'do'; go('recipes'); }

// ==================== TAMPONS ENCREURS ====================
function stampSvg(r, size, paper) {
  const s = db.stamps[r.id]; if (!s) return '';
  const id = 'st' + r.id.replace(/\W/g, '') + size, ink = paper ? PhColor.ink(r.ph != null ? r.ph : r.approx || 9) : darkInk(r), n = (r.short || r.name).split(/[,(]/)[0].trim(), k = Math.min(23, 128 / Math.max(3, n.length) * 1.25), rot = (r.id.length * 37 % 25) - 12;
  return `<svg class="stamp" width="${size}" height="${size}" viewBox="0 0 120 120" style="color:${ink};transform:rotate(${rot}deg)" role="img" aria-label="Préparé ${s.n} fois"><defs><path id="${id}" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1 -88 0"/></defs><g fill="none" stroke="currentColor"><circle cx="60" cy="60" r="56" stroke-width="4"/><circle cx="60" cy="60" r="36" stroke-width="2"/></g><g fill="currentColor" font-family="BM Cond" font-weight="600"><text font-size="14" letter-spacing="1.5"><textPath href="#${id}" startOffset="3%">PRÉPARÉ ${s.n} FOIS</textPath></text><text font-size="13" letter-spacing="1"><textPath href="#${id}" startOffset="56%">${new Date(s.last).toLocaleDateString('fr-FR')}</textPath></text><text x="60" y="${60 + k * .35}" text-anchor="middle" font-size="${k}">${esc(n)}</text></g></svg>`;
}
function darkInk(r) { const ph = r.ph != null ? r.ph : r.approx || null; return darkMode() ? PhColor.field(ph == null ? 8.6 : ph, false) : PhColor.ink(ph == null ? 9 : ph); }
function paintStamp(r) { let e = $id('rcp-stamp'); if (!e) { e = document.createElement('div'); e.id = 'rcp-stamp'; $id('rcp-card').appendChild(e); } if (e.parentNode !== $id('rcp-card')) $id('rcp-card').appendChild(e); e.innerHTML = stampSvg(r, 132); }
function stampRecipe(r, next) {
  const s = db.stamps[r.id] || { n: 0 }; db.stamps[r.id] = { n: s.n + 1, last: now() }; save();
  const box = $id('stamp-show'), b = bookOf(r), l = recipesOf(b.id), n = l.filter(x => db.stamps[x.id]).length;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { next(); return; }
  box.innerHTML = `<div class="page">${stampSvg(r, 230, true)}<p>${s.n ? `${s.n + 1}ᵉ préparation` : `Nouveau tampon : ${n} sur ${l.length} dans « ${b.t} »`}</p></div>`;
  box.classList.add('open'); setTimeout(() => haptic([30, 20, 10]), 260);
  setTimeout(() => { box.classList.remove('open'); next(); }, s.n ? 1000 : 1500);
}

// ==================== CALCULS ====================
const CU = { M: 1, mM: 1e-3, 'µM': 1e-6, nM: 1e-9 }, MU = { 'g/L': 1, 'mg/mL': 1, 'µg/mL': 1e-3, 'ng/µL': 1e-3 }, XU = { X: 1, '%': 1 }, VU = { L: 1000, mL: 1, 'µL': 1e-3 };
const unitGroup = u => (u in CU ? CU : u in MU ? MU : XU);
const f3 = v => { if (!isFinite(v)) return '—'; const a = Math.abs(v); return a >= 1000 ? Math.round(v).toLocaleString('fr-FR') : String(+v.toPrecision(3)); };
const niceC = (v, u) => { const g = unitGroup(u); if (g !== CU) return `${f3(v)} ${u}`; const m = v * CU[u], k = m >= 1 ? 'M' : m >= 1e-3 ? 'mM' : m >= 1e-6 ? 'µM' : 'nM'; return `${f3(m / CU[k])} ${k}`; };
const niceG = g => (g >= 1 ? `${f3(g)} g` : g >= 1e-3 ? `${f3(g * 1e3)} mg` : `${f3(g * 1e6)} µg`);
const TOOLS = [
  { id: 'dil', t: 'Diluer', d: 'C₁V₁ = C₂V₂', ph: 8.6, f: [['c1', 'Stock', 10, 'M', [...Object.keys(CU), ...Object.keys(MU), 'X', '%']], ['c2', 'Je veux', 100, 'mM', [...Object.keys(CU), ...Object.keys(MU), 'X', '%']], ['v', 'Volume final', 50, 'mL', ['L', 'mL', 'µL']]],
    run: v => { const a = unitGroup(v.c1u), b = unitGroup(v.c2u); if (a !== b || (a === XU && v.c1u !== v.c2u)) return { e: 'Ces deux unités ne se comparent pas sans masse molaire. Passez par « Convertir ».' }; const c1 = v.c1 * a[v.c1u], c2 = v.c2 * b[v.c2u], V = v.v * VU[v.vu]; if (c2 > c1) return { e: 'Le stock est moins concentré que ce que vous voulez.' }; const x = c2 / c1 * V; return { big: fmtVol(x), sub: `de stock, puis ${fmtVol(V - x)} d’eau`, frac: x / V, steps: [`V₁ = C₂ × V₂ ÷ C₁`, `V₁ = ${v.c2} ${v.c2u} × ${v.v} ${v.vu} ÷ ${v.c1} ${v.c1u} = ${fmtVol(x)}`, `Facteur de dilution : ${f3(c1 / c2)}, soit 1 volume dans ${f3(c1 / c2)}`], warn: x < .001 ? 'Moins de 1 µL : faites une dilution intermédiaire.' : '' }; } },
  { id: 'serie', t: 'Dilution en série', d: 'Gamme et standards', ph: 9.2, f: [['c', 'Départ', 1, 'mM', [...Object.keys(CU), ...Object.keys(MU), 'X']], ['k', 'Facteur', 2, '', null], ['n', 'Tubes', 6, '', null], ['v', 'Volume par tube', 500, 'µL', ['mL', 'µL']]],
    run: v => { const n = Math.min(12, Math.max(1, Math.round(v.n))); if (!(v.k > 1)) return { e: 'Le facteur doit dépasser 1.' }; const V = v.v * VU[v.vu], s = BMChem.serialDilution(v.c, v.k, n, V); return { big: fmtVol(s.transfer), sub: `à transférer dans ${fmtVol(V)} de diluant`, tubes: [v.c, ...s.conc].map((c, i) => ({ c, l: niceC(c, v.cu), i })), steps: [`Transfert = volume ÷ (facteur − 1) = ${v.v} ${v.vu} ÷ ${v.k - 1} = ${fmtVol(s.transfer)}`, `Mettre ${fmtVol(V)} de diluant dans chaque tube, transférer, mélanger, changer de cône, recommencer.`, `Il reste ${fmtVol(V)} par tube, et ${fmtVol(V + s.transfer)} dans le dernier.`] }; } },
  { id: 'weigh', t: 'Peser', d: 'Masse et péremption', ph: 6, go: () => go('products') },
  { id: 'buffer', t: 'Tampon au pH voulu', d: 'Masses d’acide et de base', ph: 7.4, go: () => go('book', 'ph') },
  { id: 'conv', t: 'Convertir', d: 'M, g/L et %', ph: 5, f: [['p', 'Produit', 'nacl', '', 'product'], ['c', 'Concentration', 0.9, '%', ['M', 'mM', 'µM', 'g/L', 'mg/mL', '%']]],
    run: v => { const p = productById(v.p) || productById('nacl'); if (p.mix) return { e: 'Ce produit est un mélange : il n’a pas de masse molaire.' }; const M = BMChem.toMolar(v.c, v.cu === '%' ? '%w/v' : v.cu, p.mw), g = M * p.mw; return { big: niceC(M, 'M'), sub: `${p.name}, ${p.mw} g/mol`, table: [['mol/L', niceC(M, 'M')], ['g/L ou mg/mL', f3(g)], ['% m/v', f3(g / 10)]], steps: [`C (mol/L) = C (g/L) ÷ masse molaire = ${f3(g)} ÷ ${p.mw} = ${f3(M)}`, '1 % m/v = 1 g pour 100 mL = 10 g/L'] }; } },
  { id: 'mix', t: 'Mix de réactions', d: 'PCR, digestion, ligature', ph: 7, f: [['n', 'Réactions', 12, '', null], ['x', 'Marge', 10, '%', null], ['v', 'Volume total', 25, 'µL', null], ['e', 'dont ADN', 1, 'µL', null], ['b', 'Tampon', 10, 'X', null], ['z', 'Enzyme', 0.25, 'µL', null], ['o', 'Autres (amorces, dNTP…)', 2.5, 'µL', null]],
    run: v => { const N = Math.ceil(v.n * (1 + v.x / 100) * 10) / 10, b = v.v / v.b, w = v.v - v.e - b - v.z - v.o; if (w < 0) return { e: 'Les composants dépassent le volume total.' }; const T = [['Eau', w], [`Tampon ${v.b}X`, b], ['Autres', v.o], ['Enzyme', v.z]]; return { big: `${f3((v.v - v.e) * N)} µL`, sub: `de mix pour ${v.n} réactions`, table: [['', '1 réaction', `× ${f3(N)}`], ...T.map(([n, q]) => [n, `${f3(q)} µL`, `${f3(q * N)} µL`]), ['Par tube', `${f3(v.v - v.e)} µL`, `+ ${f3(v.e)} µL d’ADN`]], steps: [`Nombre à préparer = ${v.n} × (1 + ${v.x} %) = ${f3(N)}`, `Eau = ${v.v} − ${v.e} − ${f3(b)} − ${v.z} − ${v.o} = ${f3(w)} µL`, 'L’enzyme en dernier, sur glace.'] }; } },
  { id: 'rcf', t: 'Centrifuger', d: 'rpm et × g', ph: 9.8, f: [['r', 'Rayon du rotor', 8.4, 'cm', null], ['w', 'Vitesse', 13000, 'rpm', ['rpm', '× g']]],
    run: v => { const toG = v.wu === 'rpm', y = toG ? BMChem.rcf(v.w, v.r) : BMChem.rpmFor(v.w, v.r); return { big: toG ? `${f3(Math.round(y / 10) * 10)} g` : `${f3(Math.round(y / 10) * 10)} rpm`, sub: toG ? 'force centrifuge relative' : 'vitesse à régler', rotor: 1, steps: ['RCF = 1,118 × 10⁻⁵ × rayon (cm) × rpm²', toG ? `RCF = 1,118 × 10⁻⁵ × ${v.r} × ${v.w}² = ${f3(y)} × g` : `rpm = √(${v.w} ÷ (1,118 × 10⁻⁵ × ${v.r})) = ${f3(y)}`, 'Le rayon se mesure de l’axe au fond du tube. Équilibrer à 0,1 g près.'] }; } },
  { id: 'abs', t: 'Doser à l’UV', d: 'ADN, ARN, protéines', ph: 10.6, f: [['k', 'Échantillon', 'dna', '', { dna: 'ADN double brin (A260)', ss: 'ADN simple brin (A260)', rna: 'ARN (A260)', prot: 'Protéine (A280)' }], ['a', 'Absorbance', 0.42, '', null], ['d', 'Dilution', 1, '×', null], ['l', 'Trajet', 1, 'cm', null], ['e', 'ε (M⁻¹cm⁻¹)', 43824, '', null, v => v.k === 'prot'], ['m', 'Masse (kDa)', 66.4, '', null, v => v.k === 'prot']],
    run: v => { const A = v.a * v.d / v.l, K = { dna: 50, ss: 33, rna: 40 }[v.k]; const warn = v.a > 1.5 ? 'Absorbance trop forte : diluez pour rester sous 1.' : v.a < .05 ? 'Absorbance très faible : la mesure est peu fiable.' : ''; if (K) return { big: `${f3(A * K)} ng/µL`, sub: `soit ${niceC(A * K / 1000 / ({ dna: 650, ss: 330, rna: 340 }[v.k] * 1000), 'M')} pour 1 000 bases`, warn, steps: [`C = A × dilution ÷ trajet × ${K} µg/mL`, `C = ${v.a} × ${v.d} ÷ ${v.l} × ${K} = ${f3(A * K)} µg/mL`, 'Pureté : A260/A280 vers 1,8 pour l’ADN, 2,0 pour l’ARN. A260/A230 au-dessus de 2.'] }; const M = A / v.e; return { big: `${f3(M * v.m * 1000)} mg/mL`, sub: `soit ${niceC(M, 'M')}`, warn, steps: ['Beer-Lambert : C = A ÷ (ε × l)', `C = ${v.a} × ${v.d} ÷ (${v.e} × ${v.l}) = ${niceC(M, 'M')}`, `× ${v.m} kDa = ${f3(M * v.m * 1000)} mg/mL`] }; } },
  { id: 'lab', t: 'Labo pH', d: 'Titrer sans rien gâcher', ph: 4.4, go: () => go('lab') }
];
function renderTools() { $id('v-tools').innerHTML = `<div class="page-top plain"><h1>Calculs</h1></div><div class="tool-grid">${TOOLS.map(t => `<button style="background:${PhColor.field(t.ph, false)}" onclick="haptic();openTool('${t.id}')">${toolIcon(t.id)}<b>${t.t}</b><span>${t.d}</span></button>`).join('')}</div>`; }
function openTool(id) { const t = TOOLS.find(x => x.id === id); if (t.go) t.go(); else go('calc', id); }
function toolIcon(id) { return `<svg viewBox="0 0 48 48" aria-hidden="true">${{ dil: '<path d="M6 8h12v26a6 6 0 0 1-12 0z" fill="#0b1f1e"/><path d="M27 8h15v26a7.500 7.500 0 0 1-15 0z" fill="none"/><path d="M28.500 26h12v8a6 6 0 0 1-12 0z" fill="#0b1f1e" opacity=".35" stroke="none"/>', serie: '<path d="M4 10h8v22a4 4 0 0 1-8 0z" fill="#0b1f1e"/><path d="M15 10h8v22a4 4 0 0 1-8 0z" fill="#0b1f1e" fill-opacity=".6"/><path d="M26 10h8v22a4 4 0 0 1-8 0z" fill="#0b1f1e" fill-opacity=".3"/><path d="M37 10h8v22a4 4 0 0 1-8 0z" fill="none"/>', weigh: '<path d="M6 40h36M10 40V28h28v12M24 28v-6M10 22h28" fill="none"/><path d="M17 20c2-8 12-8 14 0z" fill="#0b1f1e"/>', buffer: '<path d="M4 34a20 20 0 0 1 40 0z" fill="none"/><path d="M24 34 34 20" /><circle cx="24" cy="34" r="3" fill="#0b1f1e"/>', conv: '<path d="M6 17h32l-8-8M42 31H10l8 8" fill="none"/>', mix: '<path d="M6 8h9l-2 14H8zM20 8h9l-2 14h-5zM34 8h9l-2 14h-5z" fill="none"/><path d="M10 30h28l-3 11H13z" fill="#0b1f1e"/>', rcf: '<circle cx="24" cy="24" r="19" fill="none"/><path d="m24 24-5-14h10zM24 24l14 5-5 8.700zM24 24l-14 5 5 8.700z" fill="#0b1f1e"/>', abs: '<path d="M3 24h13M32 24h13" fill="none" stroke-width="4"/><path d="M16 10h16v28H16z" fill="none"/><path d="M18 18h12v18H18z" fill="#0b1f1e" stroke="none"/>', lab: '<path d="M24 5c8 11 13 17 13 24a13 13 0 0 1-26 0c0-7 5-13 13-24z" fill="#0b1f1e"/>' }[id] || ''}</svg>`; }
function calcVals(t) { const s = db.calc[t.id] || {}, v = {}; t.f.forEach(([k, , d, u]) => { v[k] = s[k] != null ? s[k] : d; v[k + 'u'] = s[k + 'u'] || u; }); return v; }
function setCalc(id, k, raw, isTxt) { const t = TOOLS.find(x => x.id === id), s = db.calc[id] = db.calc[id] || {}; const n = isTxt ? raw : num(raw, NaN); if (!isTxt && !(n >= 0)) return; s[k] = n; save(); if (isTxt) renderCalc(id); else drawCalc(t); }
function renderCalc(id) {
  const t = TOOLS.find(x => x.id === id) || TOOLS[0], v = calcVals(t);
  $id('calc-t').textContent = t.t;
  $id('calc-body').innerHTML = `<div class="calc-form">${t.f.filter(f => !f[5] || f[5](v)).map(([k, l, , , us]) => {
    if (us === 'product') return `<div class="field wide"><label for="cf-${k}">${l}</label><select class="txt" id="cf-${k}" onchange="setCalc('${id}','${k}',this.value,1)">${productOptions(v[k])}</select></div>`;
    if (us && !Array.isArray(us)) return `<div class="field wide"><label for="cf-${k}">${l}</label><select class="txt" id="cf-${k}" onchange="setCalc('${id}','${k}',this.value,1)">${Object.entries(us).map(([a, b]) => `<option value="${a}" ${a === v[k] ? 'selected' : ''}>${b}</option>`).join('')}</select></div>`;
    return `<div class="field val"><label for="cf-${k}">${l}</label><div><input id="cf-${k}" type="text" inputmode="decimal" value="${v[k]}" oninput="setCalc('${id}','${k}',this.value)">${Array.isArray(us) ? `<select aria-label="Unité" onchange="setCalc('${id}','${k}u',this.value,1)">${us.map(u => `<option ${u === v[k + 'u'] ? 'selected' : ''}>${u}</option>`).join('')}</select>` : v[k + 'u'] ? `<span>${v[k + 'u']}</span>` : ''}</div></div>`; }).join('')}</div><div id="calc-out"></div>`;
  drawCalc(t);
}
function drawCalc(t) {
  const v = calcVals(t), r = t.run(v); setField(t.ph);
  $id('calc-big').innerHTML = r.e ? '—' : unitHtml(r.big).replace(/ (ng\/µL|mg\/mL|rpm|nM)$/, ' <small>$1</small>'); $id('calc-sub').textContent = r.e ? 'à corriger ci-dessous' : r.sub;
  $id('calc-out').innerHTML = (r.e ? `<div class="alert" style="display:block">${r.e}</div>` : '') + (r.warn ? `<div class="hz">${r.warn}</div>` : '') + (r.tubes ? `<div class="serie">${r.tubes.map((x, i) => `<span><canvas width="42" height="92" data-glass="tube" data-v=".7" data-c="${PhColor.pale(9.2, Math.pow(1 / v.k, i * .55))}" data-cap="#17302f"></canvas><b>${x.l}</b><small>${i ? `tube ${i}` : 'départ'}</small></span>`).join('')}</div>` : '') + (r.table ? `<table class="tt">${r.table.map((l, i) => `<tr>${l.map((c, j) => (j ? `<td>${i || t.id !== 'mix' ? `<b>${c}</b>` : c}</td>` : `<th>${c}</th>`)).join('')}</tr>`).join('')}</table>` : '') + (r.steps ? `<h3>Le calcul</h3>${r.steps.map(s => `<p class="calc-line">${s}</p>`).join('')}` : '') + (r.e ? '' : `<button class="btn-ghost wide" onclick="noteCalc('${t.id}')">Noter dans le cahier</button>`);
  paintGlass($id('calc-out'));
  if (activeView() === 'calc') { const g = stage('calc', t.id === 'serie' || t.id === 'rcf' || t.id === 'mix' ? 'falcon' : 'flask', { x: .76, pad: { t: .24, b: .08 } }); if (g) g.set(r.frac != null ? [{ v: Math.max(.02, r.frac), c: PhColor.liquid(3.5) }, { v: 1 - r.frac, c: WATER }] : [{ v: r.e ? 0 : .85, c: PhColor.liquid(t.ph) }], true); }
}
function noteCalc(id) { const t = TOOLS.find(x => x.id === id), r = t.run(calcVals(t)); logEvent('note', `${t.t} : ${r.big} ${r.sub}\n${r.steps[1] || r.steps[0]}`, null, { manual: true }); save(); haptic(12); toast('Calcul noté dans le cahier'); }

// ==================== LABO pH ====================
const LAB = { V: 100 };
function labState() { return db.play.lab || (db.play.lab = { sys: 'phosphate', C: 20, cb: null, drops: 0, goal: null, best: null }); }
function labPk(s) { const S = BUFFER_SYSTEMS[s.sys]; return S ? S.pkas || [S.pka] : [7]; }
function labC(s) { return s.sys === 'eau' ? 0 : s.C / 1000; }
function renderLab() {
  const s = labState(); if (s.cb == null) s.cb = s.sys === 'eau' ? 0 : BMChem.cationsForPh(labPk(s), labC(s), 7);
  const names = [['eau', 'Eau pure'], ...['citrate', 'acetate', 'mes', 'phosphate', 'hepes', 'tris', 'carbonate'].map(k => [k, BUFFER_SYSTEMS[k].shortName])];
  $id('lab-body').innerHTML = `<div id="lab-goal"></div><div class="drops"><button onclick="labAdd(-10)"><b>−−</b>1 mL HCl</button><button onclick="labAdd(-1)"><b>−</b>goutte HCl</button><button onclick="labAdd(1)"><b>+</b>goutte NaOH</button><button onclick="labAdd(10)"><b>++</b>1 mL NaOH</button></div><div id="lab-plot"></div>
    <div class="grid-2"><div class="field"><label for="lab-sys">Dans la fiole (100 mL)</label><select class="txt" id="lab-sys" onchange="labSet('sys',this.value)">${names.map(([k, n]) => `<option value="${k}" ${k === s.sys ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field"><label for="lab-c">Concentration</label><select class="txt" id="lab-c" onchange="labSet('C',+this.value)" ${s.sys === 'eau' ? 'disabled' : ''}>${[5, 20, 50, 100].map(c => `<option value="${c}" ${c === s.C ? 'selected' : ''}>${c} mM</option>`).join('')}</select></div></div>
    <p class="note">Une goutte = 0,1 mL à 1 M. La ligne pointillée montre l’eau pure avec les mêmes ajouts : l’écart, c’est le pouvoir tampon. Simulation à 25 °C, sans effet de dilution.</p><div class="row-btns"><button class="btn-ghost" onclick="labGoal()">Nouveau défi</button><button class="btn-ghost" onclick="labSet('reset')">Remettre à pH 7</button></div>`;
  drawLab();
}
function labSet(k, v) { const s = labState(); if (k !== 'reset') s[k] = v; s.cb = null; s.drops = 0; if (k !== 'reset') s.goal = null; save(); renderLab(); }
function labAdd(n) { const s = labState(), max = Math.max(.03, labC(s) * labPk(s).length + .03), nx = Math.max(-max, Math.min(max, s.cb + n / 1000)); if (nx === s.cb) return; s.cb = nx; s.drops++; haptic(8); if (_glass) { _glass.effect('pour', WATER); clearTimeout(LAB.t); LAB.t = setTimeout(() => _glass.effect('stir'), 260); clearTimeout(LAB.t2); LAB.t2 = setTimeout(() => _glass.effect(null), 1300); } save(); drawLab(); }
function labGoal() { const s = labState(), pool = ['citrate', 'acetate', 'phosphate', 'hepes', 'tris']; s.sys = pool[Math.floor(Math.random() * pool.length)]; s.C = [20, 50][Math.floor(Math.random() * 2)]; const S = BUFFER_SYSTEMS[s.sys]; s.goal = +(S.rangeMin + .3 + Math.random() * (S.rangeMax - S.rangeMin - .6)).toFixed(1); s.cb = null; s.drops = 0; save(); renderLab(); }
function drawLab() {
  const s = labState(), pk = labPk(s), C = labC(s), pH = Math.max(0, Math.min(14, BMChem.solvePh(pk, C, s.cb))); setField(pH);
  $id('lab-ph').textContent = pH.toFixed(2);
  const start = C ? BMChem.cationsForPh(pk, C, 7) : 0, added = (s.cb - start) * 1000 * LAB.V / 100;
  $id('lab-sub').textContent = Math.abs(added) < .5 ? (C ? `${BUFFER_SYSTEMS[s.sys].shortName} ${s.C} mM` : 'eau pure') : `${Math.abs(added).toFixed(0)} goutte${Math.abs(added) >= 1.5 ? 's' : ''} ${added > 0 ? 'de NaOH' : 'd’HCl'}`;
  const won = s.goal != null && Math.abs(pH - s.goal) <= .1;
  $id('lab-goal').innerHTML = s.goal == null ? '' : `<div class="goal ${won ? 'won' : ''}"><b>${won ? `Gagné en ${s.drops} geste${s.drops > 1 ? 's' : ''}` : `Défi : atteindre pH ${s.goal}`}</b><span>${won ? 'à 0,1 près. Bien joué !' : 'à 0,1 près, avec le moins de gestes possible.'}</span></div>`;
  if (won && !s.done) { s.done = true; haptic([20, 40, 20]); db.play.wins = (db.play.wins || 0) + 1; save(); } if (!won) s.done = false;
  const W = 340, H = 190, lo = -Math.max(.02, C * .25), hi = Math.max(.02, C * pk.length * 1.25), X = cb => 30 + (cb - lo) / (hi - lo) * (W - 38), Y = p => 8 + (14 - p) / 14 * (H - 30), path = (k, c, sh) => Array.from({ length: 121 }, (_, i) => { const cb = lo + (hi - lo) * i / 120; return `${i ? 'L' : 'M'}${X(cb).toFixed(1)} ${Y(BMChem.solvePh(k, c, cb - (sh || 0))).toFixed(1)}`; }).join('');
  const cu = path(pk, C);
  $id('lab-plot').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de titrage"><defs><linearGradient id="lg" x1="0" x2="0" y1="${Y(12)}" y2="${Y(2)}" gradientUnits="userSpaceOnUse">${[12, 10, 9, 8.5, 8, 7.5, 7, 6.6, 6, 5, 4, 3, 2].map(p => `<stop offset="${(12 - p) * 10}%" stop-color="${PhColor.field(p, false)}"/>`).join('')}</linearGradient></defs><path d="${cu}L${X(hi)} ${Y(0)}L${X(lo)} ${Y(0)}Z" fill="url(#lg)"/>${[2, 4, 6, 8, 10, 12].map(p => `<text x="22" y="${Y(p) + 4}" text-anchor="end">${p}</text>`).join('')}<path d="${path([7], 0, start)}" class="water"/><path d="${cu}" class="curve"/>${s.goal != null ? `<path d="M30 ${Y(s.goal)}H${W - 8}" class="target"/>` : ''}<circle cx="${X(Math.max(lo, Math.min(hi, s.cb)))}" cy="${Y(pH)}" r="8" fill="${PhColor.field(pH, false)}" class="dot"/><text x="${W - 8}" y="${H - 4}" text-anchor="end">NaOH ajoutée</text><text x="30" y="${H - 4}">HCl</text></svg>`;
  const g = stage('lab', 'flask', { x: .68, pad: { t: .12, b: .065 } }); if (g) g.set([{ v: .62, c: PhColor.liquid(pH) }], true);
}

// ==================== FICHES ====================
function renderKnow() {
  const g = {}; BMKnow.FICHES.forEach(f => { (g[f.s] = g[f.s] || []).push(f); });
  $id('v-know').innerHTML = `<div class="page-top plain"><h1>Fiches</h1><button class="round" aria-label="Rechercher" onclick="openFind()"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg></button></div>
    <button class="know-hero" onclick="haptic();go('atlas')"><span class="bars">${BMKnow.BUFFERS.map(b => `<i style="margin-left:${(b.lo - 2.8) / 8 * 100}%;width:${(b.hi - b.lo) / 8 * 100}%;background:${PhColor.range(b.lo, b.hi)}"></i>`).join('')}</span><b>Quel tampon à quel pH ?</b><span>14 tampons comparés : plage, température, défauts</span></button>
    <div class="know-duo"><button style="background:#b3261c;color:#fff" onclick="haptic();go('mix')"><b>Mélanges à éviter</b><span>Testez deux produits</span></button><button style="background:#0f2322;color:#fff" onclick="haptic();go('quiz')"><b>Quiz de paillasse</b><span>${db.play.best ? `Record : ${db.play.best} d’affilée` : 'Combien d’affilée ?'}</span></button></div>
    ${Object.entries(g).map(([t, l]) => `<div class="toc"><h2 class="card-title sub">${t === 'pH' ? 'Comprendre le pH' : t === 'Gestes' ? 'Les bons gestes' : t}</h2>${l.map(f => `<button onclick="haptic();go('fiche','${f.id}')"><span><b>${f.t}</b><small>${f.h[0][1]}</small></span>${chev}</button>`).join('')}</div>`).join('')}
    <div class="toc"><h2 class="card-title sub">Références</h2><button onclick="go('products')"><span><b>Base de produits</b><small>${allProducts().length} réactifs : CAS, masse molaire, dangers, stabilité</small></span>${chev}</button></div>`;
}
function renderFiche(id) {
  const f = BMKnow.FICHES.find(x => x.id === id) || BMKnow.FICHES[0], T = db.play.temp != null ? db.play.temp : 4;
  const w = f.w === 'temp' ? `<div class="temp"><label for="tp">Réglé à pH 8,0 à 25 °C, puis amené à <b id="tp-v">${T} °C</b></label><input id="tp" type="range" min="0" max="60" value="${T}" oninput="drawTemp(+this.value)"><div id="tp-o"></div></div>` : f.w === 'acids' ? `<table class="tt"><tr><th></th><td>Titre</td><td>Molarité</td><td>Pour 1 L à 1 M</td></tr>${BMKnow.ACIDS.map(a => `<tr><th>${a.n}</th><td>${a.pct} %</td><td>${a.M.toFixed(1)} M</td><td><b>${(1000 / a.M).toFixed(0)} mL</b></td></tr>`).join('')}</table>` : f.w === 'cmc' ? `<table class="tt"><tr><th></th><td>CMC</td><td>en % m/v</td></tr>${BMKnow.CMC.map(a => `<tr><th>${a[0]}</th><td><b>${a[1]}</b></td><td>${a[2]}</td></tr>`).join('')}</table><p class="fine">Dans l’eau à 25 °C environ. Le sel abaisse la CMC des détergents ioniques.</p>` : '';
  $id('v-fiche').innerHTML = `<div class="fiche"><button class="back" onclick="back()"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg><span></span></button><h1>${f.t}</h1>${w}${f.h.map(([t, d]) => `<section><h2>${t}</h2><p>${d}</p></section>`).join('')}</div>`;
  if (f.w === 'temp') drawTemp(T);
}
function drawTemp(T) { db.play.temp = T; save(); $id('tp-v').textContent = `${T} °C`; $id('tp-o').innerHTML = [['Tris', -.028], ['Borate', -.018], ['HEPES', -.014], ['MES', -.011], ['Phosphate', -.0028], ['Citrate', 0]].map(([n, d]) => { const p = 8 + d * (T - 25); return `<div><span>${n}</span><i style="background:${PhColor.field(p, false)}">${p.toFixed(2)}</i></div>`; }).join(''); }
function renderAtlas() {
  const ph = db.play.atlas || 7.4;
  $id('at-body').innerHTML = `<div class="ph-slide"><input type="range" id="at-in" min="3" max="10.8" step="0.1" value="${ph}" aria-label="pH recherché" style="--g:${PhColor.range(3, 10.8)}" oninput="drawAtlas(+this.value)"><div><span>3</span><span>glissez</span><span>10,8</span></div></div><div id="at-list"></div>`;
  drawAtlas(ph);
}
function drawAtlas(ph) {
  db.play.atlas = ph; setField(ph); $id('at-ph').textContent = ph.toFixed(1);
  const l = BMKnow.BUFFERS.map((b, i) => ({ ...b, i, ok: ph >= b.lo && ph <= b.hi, d: Math.abs(ph - b.pka) })).sort((a, b) => b.ok - a.ok || a.d - b.d), n = l.filter(b => b.ok).length;
  $id('at-list').innerHTML = `<h3>${n ? `${n} tampon${n > 1 ? 's' : ''} pour pH ${ph.toFixed(1)}` : 'Aucun tampon courant ici'}</h3>${l.map(b => `<button class="at-row ${b.ok ? '' : 'off'}" onclick="openBuffer(${b.i})"><b>${b.n}</b><span class="at-bar"><i style="left:${(b.lo - 2.8) / 8 * 100}%;width:${(b.hi - b.lo) / 8 * 100}%;background:${PhColor.range(b.lo, b.hi)}"></i><u style="left:${(ph - 2.8) / 8 * 100}%"></u></span><em>${b.pk ? '3 pKa' : `${Math.round(BMChem.bufferPower(ph, b.pka) * 100)} %`}</em></button>`).join('')}<p class="fine">Le pourcentage est le pouvoir tampon à ce pH, par rapport au maximum (pH = pKa).</p>`;
  const g = stage('atlas', 'bottle', { x: .72, pad: { t: .2, b: .065 }, wide: .7, cap: [.08, .33, .66] }); if (g) { g.o.decal = labelFor(l[0].ok ? l[0].n : 'pH', ph); g.set([{ v: .9, c: PhColor.liquid(ph) }], true); }
}
function openBuffer(i) {
  const b = BMKnow.BUFFERS[i], r = b.sys && allRecipes().find(x => x.sys === b.sys), ph = Math.min(b.hi, Math.max(b.lo, db.play.atlas || b.pka));
  $id('info-t').textContent = b.n;
  $id('info-b').innerHTML = `<table class="tt"><tr><th>pKa à 25 °C</th><td><b>${b.pk || b.pka}</b></td></tr><tr><th>Plage utile</th><td><b>${b.lo} à ${b.hi}</b></td></tr><tr><th>Par degré gagné</th><td><b>${b.d ? `${b.d} unité` : 'stable'}</b></td></tr></table><div class="calc"><b>Pour</b><p>${b.plus}</p></div><div class="calc"><b>Contre</b><p>${b.moins}</p></div>${r ? `<button class="btn-main" onclick="closeModal('infoModal');openRecipe('${r.id}');setPh(${ph.toFixed(1)});renderRecipes()">Le préparer à pH ${ph.toFixed(1)}</button>` : ''}${BUFFER_SYSTEMS[b.sys] && ['citrate', 'acetate', 'mes', 'phosphate', 'hepes', 'tris', 'carbonate'].includes(b.sys) ? `<button class="btn-ghost wide" style="margin-top:10px" onclick="closeModal('infoModal');labSet('sys','${b.sys}');go('lab')">Le titrer dans le labo pH</button>` : ''}`;
  $id('infoModal').classList.add('open');
}
function renderMix() {
  const m = db.play.mix = db.play.mix || ['sds', 'kcl'], pa = productById(m[0]) || productById('sds'), pb = productById(m[1]) || productById('kcl'), c = BMKnow.conflicts([pa.family, pb.family], null), w = c[0], L = ['', 'À surveiller', 'Ne marche pas', 'Danger'];
  $id('v-mix').innerHTML = `<div class="fiche"><button class="back" onclick="back()"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg><span></span></button><h1>Mélanges à éviter</h1><div class="pair">${[pa, pb].map((p, i) => `<div class="field"><label for="mx${i}">Produit ${i + 1}</label><select class="txt" id="mx${i}" onchange="db.play.mix[${i}]=this.value;save();renderMix();onView('mix')">${productOptions(p.id)}</select></div>`).join('<span>+</span>')}</div>
    <div class="verdict l${w ? w.lvl : 0}"><b>${w ? L[w.lvl] : 'Rien de connu ici'}</b><p>${w ? w.d : 'Aucune incompatibilité dans notre liste. Elle couvre les cas courants, pas tous : en cas de doute, lisez la fiche de sécurité.'}</p></div>
    ${[...BMKnow.CLASH, ...BMKnow.WARN].sort((a, b) => b.lvl - a.lvl).map(x => `<section class="clash l${x.lvl}"><h2>${x.t}</h2><p>${x.d}</p></section>`).join('')}</div>`;
}

// ==================== QUIZ ====================
function makeQuestion() {
  const R = a => a[Math.floor(Math.random() * a.length)], mixA = (good, bad, why, q) => { const a = [good, ...bad].map((t, i) => ({ t, k: Math.random(), ok: !i })).sort((x, y) => x.k - y.k); return { q, a: a.map(x => x.t), ok: a.findIndex(x => x.ok), why }; };
  const k = Math.floor(Math.random() * 6);
  if (k === 0) { const V = R([100, 250, 500, 1000]), x = R([5, 10, 20]); return mixA(`${V / x} mL`, [`${V / x * 2} mL`, `${+(V / (x + 1)).toFixed(1)} mL`], `${V} mL ÷ ${x} = ${V / x} mL de stock, puis eau jusqu’à ${V} mL.`, `Combien de stock ${x}X pour ${V} mL à 1X ?`); }
  if (k === 1) { const c = R([.1, .5, 1, 2]), V = R([100, 250, 500]), p = productById(R(['nacl', 'tris', 'glycine', 'imidazole'])), g = c * V / 1000 * p.mw, f = z => `${z.toFixed(1)} g`; return mixA(f(g), [f(g * 10), f(g / 2)], `${c} mol/L × ${V / 1000} L × ${p.mw} g/mol = ${f(g)}.`, `Quelle masse de ${p.name} pour ${V} mL à ${c} M ? (${p.mw} g/mol)`); }
  if (k === 2) { const p = R([3, 5, 7, 9]), b = BMKnow.BUFFERS, near = b.slice().sort((x, y) => Math.abs(x.pka - p) - Math.abs(y.pka - p))[0], far = b.filter(x => p < x.lo - .5 || p > x.hi + .5), a = R(far), c = R(far.filter(x => x !== a)); return mixA(near.n, [a.n, c.n], `Son pKa est ${near.pk || near.pka}, le plus proche de ${p}.`, `Quel tampon choisir à pH ${p} ?`); }
  return R(BMKnow.QUIZ);
}
function renderQuiz(keep) {
  if (!window._q || keep !== true) window._q = { ...makeQuestion(), pick: null };
  const q = window._q, n = db.play.run || 0;
  $id('v-quiz').innerHTML = `<div class="quiz"><button class="back" onclick="back()"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg><span></span></button><div class="run"><span>${n} d’affilée</span><span>record ${db.play.best || 0}</span></div><h1>${q.q}</h1><div class="ans">${q.a.map((t, i) => `<button class="${q.pick == null ? '' : i === q.ok ? 'good' : i === q.pick ? 'bad' : 'dim'}" ${q.pick == null ? '' : 'disabled'} onclick="pickAnswer(${i})">${t}</button>`).join('')}</div>${q.pick == null ? '' : `<div class="why" aria-live="polite"><b>${q.pick === q.ok ? 'Exact.' : 'Raté.'}</b> ${q.why}</div><button class="btn-main" onclick="renderQuiz();onView('quiz')">Question suivante</button>`}</div>`;
}
function pickAnswer(i) { const q = window._q; if (q.pick != null) return; q.pick = i; if (i === q.ok) { db.play.run = (db.play.run || 0) + 1; db.play.best = Math.max(db.play.best || 0, db.play.run); haptic([10, 30, 10]); } else { db.play.run = 0; haptic(60); } save(); renderQuiz(true); onView('quiz'); }

// ==================== MINUTEURS ====================
const Timers = {
  iv: 0, ac: null,
  boot() { this.tick(); },
  add(min, name) { if (!(min > 0)) return; db.timers.push({ id: uid('tm_'), name: name || `${min} min`, end: Date.now() + min * 6e4, dur: min * 6e4 }); save(); haptic(12); try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); } catch (e) {} renderHome(); this.tick(); },
  custom() { const m = num($id('tm-min').value, 0); if (!(m > 0)) { toast('Durée requise'); return; } this.add(m, $id('tm-name').value.trim()); },
  del(id) { db.timers = db.timers.filter(t => t.id !== id); save(); renderHome(); },
  fmt(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? `${h}:${pad(m)}` : `${m}`) + `:${pad(s % 60)}`; },
  tick() {
    clearTimeout(this.iv); const t = Date.now(), over = db.timers.find(x => x.end <= t);
    db.timers.forEach(x => { const e = $id(x.id); if (e) { e.querySelector('b').textContent = this.fmt(x.end - t); e.style.setProperty('--p', Math.max(0, (x.end - t) / x.dur)); } });
    if (over && !$id('ring').classList.contains('open')) this.ring(over);
    if (db.timers.length) this.iv = setTimeout(() => this.tick(), 500);
  },
  ring(t) { $id('ring-n').textContent = t.name; $id('ring').classList.add('open'); this.cur = t.id; const beep = () => { haptic([200, 100, 200]); try { [0, .18, .36].forEach(d => { const o = this.ac.createOscillator(), g = this.ac.createGain(); o.frequency.value = 1320; g.gain.setValueAtTime(.18, this.ac.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, this.ac.currentTime + d + .14); o.connect(g).connect(this.ac.destination); o.start(this.ac.currentTime + d); o.stop(this.ac.currentTime + d + .15); }); } catch (e) {} }; beep(); this.rg = setInterval(beep, 1500); },
  stopRing() { clearInterval(this.rg); $id('ring').classList.remove('open'); const t = db.timers.find(x => x.id === this.cur); db.timers = db.timers.filter(x => x.id !== this.cur); if (t) logEvent('note', `Minuteur terminé : ${t.name}`); save(); if (activeView() === 'home') renderHome(); this.tick(); }
};
function homeExtras() {
  const last = Object.entries(db.stamps).sort((a, b) => b[1].last - a[1].last).map(([k]) => recipeById(k)).filter(Boolean), quick = [...last, ...['pbs', 'ph_tris', 'lb', 'tbst', 'ripa', 'te'].map(recipeById)].filter((r, i, a) => r && a.indexOf(r) === i).slice(0, 8);
  return `<section class="card"><h2 class="card-title">Reprendre une recette</h2><div class="swatches">${quick.map(r => { const ph = r.ph != null ? r.ph : r.approx || null; return `<button style="background:${PhColor.field(ph, false)}" onclick="haptic();openRecipe('${r.id}')"><b>${esc(r.name)}</b><span>${ph != null ? `pH ${fmtNum(ph)}` : bookOf(r).t}</span></button>`; }).join('')}</div></section>
    <section class="card"><h2 class="card-title">Minuteurs</h2>${db.timers.map(t => `<div class="timer" id="${t.id}"><span>${esc(t.name)}</span><b></b><button class="btn-ghost" onclick="Timers.del('${t.id}')">Arrêter</button></div>`).join('')}<div class="presets">${[1, 5, 10, 15, 30, 60].map(m => `<button onclick="Timers.add(${m})">${m < 60 ? `${m} min` : '1 h'}</button>`).join('')}</div><details class="rcp-src"><summary>Autre durée</summary><div class="grid-2"><div class="field"><label for="tm-min">Minutes</label><input id="tm-min" type="text" inputmode="decimal" placeholder="45"></div><div class="field"><label for="tm-name">Nom</label><input id="tm-name" class="txt" type="text" placeholder="Digestion"></div></div><button class="btn-main slim" style="margin:0 0 12px" onclick="Timers.custom()">Lancer</button></details></section>`;
}

// ==================== RECHERCHE ====================
const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[₀-₉]/g, c => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).toLowerCase();
function openFind() { $id('findModal').classList.add('open'); $id('find-in').value = ''; renderFind(); setTimeout(() => $id('find-in').focus(), 80); }
function findIndex() {
  return [...allRecipes().map(r => ({ t: r.name, d: r.use || '', k: 'Recette', w: `${r.name} ${r.use} ${r.items.map(i => (productById(i.p) || {}).name).join(' ')}`, f: () => openRecipe(r.id) })),
    ...TOOLS.map(t => ({ t: t.t, d: t.d, k: 'Calcul', w: `${t.t} ${t.d} ${{ dil: 'dilution c1v1', rcf: 'rpm rcf centrifugeuse g', abs: 'absorbance nanodrop beer lambert', mix: 'pcr master', conv: 'molarite pourcentage unite', weigh: 'pesee masse molarite' }[t.id] || ''}`, f: () => openTool(t.id) })),
    ...BMKnow.BUFFERS.map((b, i) => ({ t: b.n, d: `pKa ${b.pk || b.pka}, pH ${b.lo} à ${b.hi}`, k: 'Tampon', w: `${b.n} ${b.plus} ${b.moins} pka`, f: () => openBuffer(i) })),
    ...BMKnow.FICHES.map(f => ({ t: f.t, d: f.h[0][1], k: 'Fiche', w: `${f.t} ${f.h.flat().join(' ')}`, f: () => go('fiche', f.id) })),
    ...BMKnow.CLASH.concat(BMKnow.WARN).map(c => ({ t: c.t, d: c.d, k: 'À éviter', w: `${c.t} ${c.d}`, f: () => go('mix') })),
    ...db.solutions.map(s => ({ t: s.name, d: `Lot ${s.lot}, reste ${fmtMl(s.vol_mL)}`, k: 'En stock', w: `${s.name} ${s.lot}`, f: () => { go('home'); openUseSolution(s.id); } })),
    ...db.exps.map(x => ({ t: x.name, d: x.aim || 'Manip', k: 'Manip', w: `${x.name} ${x.aim || ''}`, f: () => go('exp', x.id) })),
    ...db.samples.map(s => ({ t: s.name, d: `${s.location || ''}, ${fmtMl(s.vol_mL)}`, k: 'Échantillon', w: sampleHaystack(s), f: () => { go('samples'); openSample(s.id); } })),
    ...allProducts().map(p => ({ t: p.name, d: `${p.formula || ''}${p.mix ? '' : ` · ${p.mw} g/mol`}${p.cas ? ` · CAS ${p.cas}` : ''}`, k: 'Produit', w: `${p.name} ${p.formula} ${p.cas}`, f: () => { setWeigh('productId', p.id); go('products'); } }))];
}
function renderFind() {
  const q = plain($id('find-in').value).trim(), words = q.split(/\s+/).filter(Boolean);
  if (!q) { $id('find-out').innerHTML = `<p class="fine">Essayez :</p><div class="presets">${['PBS', 'Tris', 'azoture', 'dilution', 'autoclave', 'miniprep', 'western', '77-86-1'].map(w => `<button onclick="$id('find-in').value='${w}';renderFind()">${w}</button>`).join('')}</div>`; return; }
  const l = findIndex().map(x => { const T = plain(x.t), W = plain(x.w); return { ...x, s: words.every(w => W.includes(w)) ? (T.startsWith(q) ? 3 : T.includes(q) ? 2 : 1) : 0 }; }).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 30); window._found = l;
  $id('find-out').innerHTML = l.length ? `<div class="toc flat">${l.map((x, i) => `<button onclick="closeModal('findModal');window._found[${i}].f()"><span><b>${esc(x.t)}</b><small>${esc(x.d)}</small></span><u>${x.k}</u></button>`).join('')}</div>` : '<p class="empty-state">Rien trouvé. Essayez un mot plus court ou un numéro CAS.</p>';
}
