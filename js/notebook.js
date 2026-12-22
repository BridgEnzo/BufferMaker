/*
 * BufferMaker — cahier de laboratoire : pages par jour, manips, mesures, photos, signature ;
 * échantillons rangés par lieu ; sauvegardes et réglages.
 * Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later (voir LICENSE).
 *
 * Règle du cahier : rien ne s'efface. Une ligne se corrige (l'ancienne version reste lisible)
 * ou se barre, et chaque ligne porte l'heure réelle où elle a été écrite.
 */
const EXP_COL = ['#d8452f', '#2468b8', '#1d7a55', '#e08a12', '#7b4bc4', '#c43f69', '#0b7f95', '#6b5a3a'];
const WRITE = [['note', 'Note'], ['obs', 'Observation'], ['issue', 'Problème'], ['protocol', 'Protocole'], ['measure', 'Mesure'], ['photo', 'Photo']];
const QUIET = ['edit', 'delete', 'product', 'status'];
const MEAS = [['pH', ''], ['DO600', ''], ['A280', ''], ['Masse', 'mg'], ['Volume', 'mL'], ['Concentration', 'mg/mL'], ['Température', '°C'], ['Durée', 'min']];
const expById = id => db.exps.find(x => x.id === id) || null;
const expCol = x => EXP_COL[(x.c || 0) % EXP_COL.length];
const dayOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const longDay = k => dayOf(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const entriesOf = k => db.journal.filter(e => dayKey(e.ts) === k).sort((a, b) => a.ts - b.ts);
const plural = (n, a) => `${n} ${a}${n > 1 ? 's' : ''}`;

// ==================== PHOTOS (IndexedDB : trop lourdes pour localStorage) ====================
const Photos = {
  db: null,
  open() { return this.db || (this.db = new Promise((ok, ko) => { const r = indexedDB.open('buffermaker', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); })); },
  async tx(mode, f) { const d = await this.open(); return new Promise((ok, ko) => { const t = d.transaction('photos', mode), r = f(t.objectStore('photos')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ko(t.error); }); },
  put(id, url) { return this.tx('readwrite', s => s.put(url, id)); },
  get(id) { return this.tx('readonly', s => s.get(id)); },
  clear() { return this.tx('readwrite', s => s.clear()).catch(() => {}); },
  async all() { const ids = [...new Set(db.journal.flatMap(e => e.photos || []))], o = {}; for (const i of ids) { try { const v = await this.get(i); if (v) o[i] = v; } catch (e) {} } return o; },
  async restore(o) { for (const [k, v] of Object.entries(o)) if (/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(v)) await this.put(String(k).replace(/[^\w-]/g, '_'), v).catch(() => {}); paintPhotos(document); },
  /** Réduit à 1600 px et recompresse : une photo de téléphone passe de 4 Mo à environ 250 Ko. */
  async shrink(file) {
    const url = URL.createObjectURL(file);
    try { const im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; }); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82); } finally { URL.revokeObjectURL(url); }
  }
};
function paintPhotos(root) { root.querySelectorAll('img[data-ph]').forEach(async i => { if (i.src) return; try { const u = await Photos.get(i.dataset.ph); if (u) i.src = u; else i.closest('button,figure')?.classList.add('gone'); } catch (e) { i.closest('button,figure')?.classList.add('gone'); } }); }
const photoHtml = ids => (ids && ids.length ? `<div class="pics n${Math.min(3, ids.length)}">${ids.map(p => `<button aria-label="Agrandir la photo" onclick="event.stopPropagation();viewPhoto('${p}')"><img data-ph="${p}" alt="Photo du cahier"></button>`).join('')}</div>` : '');
async function viewPhoto(id) { const u = await Photos.get(id); if (!u) { toast('Photo introuvable sur cet appareil'); return; } $id('viewer').querySelector('img').src = u; $id('viewer').classList.add('open'); }

// ==================== PAGE DU JOUR ====================
function renderJournal() {
  const box = $id('nb-page'); if (!box) return;
  const today = dayKey(Date.now()), day = window._nbDay || today, mode = window._nbMode || 'day';
  box.innerHTML = `<div class="nb-head"><h1>Cahier</h1><div><button class="round" aria-label="Chercher dans le cahier" onclick="openNbFind()"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg></button><button class="round" aria-label="Calendrier" onclick="openCal()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 6h16v14H4zM4 10.500h16M8 3v4M16 3v4"/></svg></button></div></div>
    <div class="nb-mode"><button class="${mode === 'day' ? 'active' : ''}" onclick="window._nbMode='day';renderJournal()">Par jour</button><button class="${mode === 'exp' ? 'active' : ''}" onclick="window._nbMode='exp';renderJournal()">Par manip${db.exps.length ? ` (${db.exps.length})` : ''}</button></div>
    ${mode === 'exp' ? expList() : dayStrip(day, today) + pageHtml(day, today)}`;
  const on = box.querySelector('.ds.on'); if (on) { const s = on.parentNode; s.scrollLeft = on.offsetLeft - s.clientWidth / 2 + on.clientWidth / 2; }
  afterLines(box); if (mode === 'day') { checkSeal(day); swipeDays(box.querySelector('.sheet-paper')); }
}
function dayStrip(day, today) {
  const count = {}; db.journal.forEach(e => { const k = dayKey(e.ts); count[k] = (count[k] || 0) + 1; });
  const end = dayOf(today), sel = dayOf(day), span = Math.max(20, Math.min(400, Math.round((end - sel) / 864e5) + 8)), out = [];
  for (let i = span; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); const k = dayKey(d.getTime()), n = count[k] || 0; if (n || i < 14 || Math.abs(d - sel) < 4 * 864e5) out.push(`<button class="ds ${k === day ? 'on' : ''} ${n ? '' : 'empty'}" aria-label="${longDay(k)}, ${plural(n, 'ligne')}" onclick="haptic(6);goDay('${k}')"><span>${d.toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 3)}</span><b>${d.getDate()}</b><i>${db.signed[k] ? '✓' : '•'.repeat(Math.min(3, Math.ceil(n / 3)))}</i></button>`); }
  return `<div class="day-strip">${out.join('')}</div>`;
}
function goDay(k) { window._nbDay = k; window._nbMode = 'day'; if (activeView() === 'journal') renderJournal(); else go('journal'); }
function pageHtml(day, today) {
  const l = entriesOf(day), x = expById(db.activeExp), man = l.filter(e => e.manual && !e.voidedAt).length, prep = l.filter(e => ['solution', 'buffer', 'stock', 'tube'].includes(e.type)).length;
  return `<div class="sheet-paper"><header><h2>${longDay(day)}</h2><p>${[db.settings.operator, l.length ? [man ? plural(man, 'note') : '', prep ? plural(prep, 'préparation') : ''].filter(Boolean).join(', ') : ''].filter(Boolean).map(esc).join(' — ')}</p></header>
    ${day === today ? `<button class="now-exp" onclick="openExpPick()" style="--xc:${x ? expCol(x) : 'transparent'}">${x ? `<b>${esc(x.name)}</b><span>manip en cours</span>` : '<b>Aucune manip en cours</b><span>en choisir une</span>'}</button>` : ''}
    ${l.length ? linesHtml(l) : `<div class="blank">${day === today ? 'La page est blanche. Vos préparations s’y écriront toutes seules ; le reste, notez-le en bas.' : 'Rien ce jour-là.'}</div>`}
    <footer id="seal">${l.length ? `<button class="btn-ghost" onclick="openSign('${day}')">Signer la page</button><button class="btn-ghost" onclick="sharePage('${day}')">Partager</button>` : ''}</footer></div>`;
}
/** Lignes du cahier ; les réglages automatiques consécutifs sont repliés. */
function linesHtml(l, withExp = true) {
  let out = '', q = [];
  const flush = () => { if (!q.length) return; out += q.length === 1 ? lineHtml(q[0], withExp) : `<details class="quiet"><summary><time>${fmtTime(q[0].ts)}</time><span>${q.length} réglages et suivis</span></summary>${q.map(e => lineHtml(e, withExp)).join('')}</details>`; q = []; };
  l.forEach(e => { if (QUIET.includes(e.type) && !e.manual) q.push(e); else { flush(); out += lineHtml(e, withExp); } });
  flush(); return out;
}
function lineHtml(e, withExp) {
  const t = JTYPES[e.type] || JTYPES.note, x = e.exp && expById(e.exp), [first, ...rest] = String(e.text).split('\n'), smp = e.manual && e.sampleId && db.samples.find(s => s.id === e.sampleId);
  const body = e.m ? `<div class="meas"><span>${esc(e.m.n)}</span><b>${esc(e.m.v)}<small> ${esc(e.m.u || '')}</small></b></div>${e.m.c ? `<p>${esc(e.m.c)}</p>` : ''}` : e.manual ? `<p>${esc(e.text)}</p>` : `<p><b>${esc(first.replace(/ \(lot [^)]*\)/, ''))}</b></p>${rest.length && e.v ? `<small>${esc(rest[0])}</small>` : ''}`;
  return `<article class="ln ${e.manual ? 'man' : 'auto'} k-${e.type} ${e.voidedAt ? 'voided' : ''}" ${withExp && x ? `style="--xc:${expCol(x)}"` : ''} tabindex="0" role="button" onclick="openEntry('${e.id}')" onkeydown="if(event.key==='Enter')openEntry('${e.id}')"><time>${fmtTime(e.ts)}</time><div>${e.manual && ['obs', 'issue', 'protocol'].includes(e.type) ? `<em style="background:${t.c}">${t.lbl}</em>` : ''}${body}${photoHtml(e.photos)}${smp ? `<small>${esc(smp.name)}</small>` : ''}${e.hist ? '<small>corrigée</small>' : ''}${e.voidedAt ? `<small>barrée le ${fmtStamp(e.voidedAt)}</small>` : ''}</div>${e.v ? `<canvas width="44" height="66" data-line="${e.id}" aria-hidden="true"></canvas>` : ''}</article>`;
}
function afterLines(root) {
  root.querySelectorAll('canvas[data-line]').forEach(c => { if (!c.offsetParent) return; const e = db.journal.find(x => x.id === c.dataset.line); if (e && e.v) Glass.still(c, { shape: e.v.s, layers: e.v.s === 'tube' ? [{ v: .1, c: D2O }, { v: .2, c: PhColor.liquid(e.v.ph) }, { v: .7, c: SAMPLE }] : [{ v: .8, c: PhColor.liquid(e.v.ph) }], cap: e.v.s === 'bottle' ? CAP.ok : '#17302f', label: e.v.s === 'bottle' ? labelFor(e.v.n, e.v.ph) : null }); });
  paintPhotos(root);
  root.querySelectorAll('details.quiet').forEach(d => d.addEventListener('toggle', () => afterLines(d), { once: true }));
}
function swipeDays(el) {
  let x0 = null, y0 = 0; el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return; turnPage(dx < 0 ? 1 : -1); }, { passive: true });
}
/** Tourne la page vers le jour écrit suivant ou précédent. */
function turnPage(dir) {
  const today = dayKey(Date.now()), cur = window._nbDay || today, days = [...new Set([...db.journal.map(e => dayKey(e.ts)), today])].sort(), nx = dir > 0 ? days.find(d => d > cur) : days.filter(d => d < cur).pop();
  if (!nx) { toast(dir > 0 ? 'C’est la dernière page' : 'C’est la première page'); return; }
  haptic(6); goDay(nx); const p = document.querySelector('.sheet-paper'); if (p && p.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) p.animate([{ transform: `translateX(${dir * 46}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'ease-out' });
}
function openCal(ym) {
  const base = ym ? dayOf(ym + '-01') : dayOf(window._nbDay || dayKey(Date.now())), y = base.getFullYear(), m = base.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), today = dayKey(Date.now()), count = {};
  db.journal.forEach(e => { const k = dayKey(e.ts); count[k] = (count[k] || 0) + 1; });
  const mv = d => { const t = new Date(y, m + d, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
  $id('cal-box').innerHTML = `<div class="modal-head"><button class="btn-ghost" aria-label="Mois précédent" onclick="openCal('${mv(-1)}')">←</button><h3>${base.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3><button class="btn-ghost" aria-label="Mois suivant" onclick="openCal('${mv(1)}')">→</button></div><div class="cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<i>${d}</i>`).join('')}${'<i></i>'.repeat(first)}${Array.from({ length: n }, (_, i) => { const k = `${y}-${pad(m + 1)}-${pad(i + 1)}`, c = count[k] || 0; return `<button class="${k === today ? 'today' : ''}" style="--a:${c ? .25 + Math.min(.75, c / 14) : 0}" ${k > today ? 'disabled' : ''} aria-label="${longDay(k)}, ${plural(c, 'ligne')}" onclick="closeModal('calModal');goDay('${k}')">${i + 1}${db.signed[k] ? '<s>✓</s>' : ''}</button>`; }).join('')}</div>`;
  $id('calModal').classList.add('open');
}

// ==================== ÉCRIRE ====================
function openWriter(type) {
  const W = window._w = db.draft && !type ? { ...db.draft } : { type: type || 'note', text: '', photos: [], sample: '', ...(db.draft && db.draft.type === type ? db.draft : {}) };
  W.edit = null; renderWriter(); $id('writeModal').classList.add('open');
  if (W.type === 'photo' && !W.photos.length) $id('photo-file').click(); else setTimeout(() => { const f = $id(W.type === 'measure' ? 'w-mv' : 'note-text'); if (f) f.focus(); }, 120);
}
function renderWriter() {
  const W = window._w, x = expById(db.activeExp), m = W.m || {};
  $id('writer').innerHTML = `<div class="w-types" role="tablist">${WRITE.map(([k, l]) => `<button role="tab" aria-selected="${W.type === k}" class="${W.type === k ? 'active' : ''}" onclick="keepW();window._w.type='${k}';renderWriter();${k === 'photo' ? "$id('photo-file').click()" : ''}">${l}</button>`).join('')}</div>
    ${W.type === 'measure' ? `<div class="presets tight">${MEAS.map(([n, u]) => `<button onclick="$id('w-mn').value='${n}';$id('w-mu').value='${u}';$id('w-mv').focus()">${n}</button>`).join('')}</div><div class="grid-3 w-meas"><div class="field"><label for="w-mn">Grandeur</label><input id="w-mn" class="txt" value="${esc(m.n || 'pH')}"></div><div class="field"><label for="w-mv">Valeur</label><input id="w-mv" inputmode="decimal" value="${esc(m.v || '')}"></div><div class="field"><label for="w-mu">Unité</label><input id="w-mu" class="txt" value="${esc(m.u || '')}"></div></div>` : ''}
    <div class="ruled"><textarea id="note-text" rows="${W.type === 'measure' ? 2 : 5}" aria-label="Texte" placeholder="${{ measure: 'Contexte (option)', photo: 'Légende', issue: 'Ce qui a dévié, et ce que vous avez fait', protocol: 'Les étapes suivies' }[W.type] || 'Ce que vous faites, ce que vous voyez…'}">${esc(W.text)}</textarea></div>
    ${W.photos.length ? `<div class="pics w">${W.photos.map((p, i) => `<figure><img data-ph="${p}" alt=""><button aria-label="Retirer la photo" onclick="keepW();window._w.photos.splice(${i},1);renderWriter()">✕</button></figure>`).join('')}</div>` : ''}
    ${W.type === 'measure' ? '' : `<div class="snips">${NOTE_SNIPPETS.map((s, i) => `<button onclick="insertSnippet(${i})">${esc(s)}</button>`).join('')}</div>`}
    <div class="w-links"><button onclick="keepW();$id('photo-file').click()"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg>Photo</button><label><select id="w-smp" aria-label="Échantillon"><option value="">Aucun échantillon</option>${db.samples.map(s => `<option value="${s.id}" ${s.id === W.sample ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><button onclick="keepW();openExpPick(true)" style="--xc:${x ? expCol(x) : 'var(--line)'}" class="w-exp">${x ? esc(x.name) : 'Sans manip'}</button></div>
    <button class="btn-main" onclick="addNote()">Écrire dans le cahier</button>`;
  paintPhotos($id('writer'));
  const on = $id('writer').querySelector('.w-types .active'); if (on) on.parentNode.scrollLeft = on.offsetLeft - 60;
}
/** Garde ce qui est tapé (brouillon conservé même si l'application se ferme). */
function keepW() {
  const W = window._w; if (!W) return; const v = i => ($id(i) ? $id(i).value : null);
  if (v('note-text') != null) W.text = v('note-text'); if (v('w-smp') != null) W.sample = v('w-smp'); if (v('w-mv') != null) W.m = { n: v('w-mn').trim(), v: v('w-mv').trim(), u: v('w-mu').trim() };
  db.draft = W.text.trim() || W.photos.length || (W.m && W.m.v) ? { type: W.type, text: W.text, photos: W.photos, sample: W.sample, m: W.m } : null; save();
}
function closeWriter() { keepW(); closeModal('writeModal'); if (db.draft) toast('Brouillon gardé'); }
function insertSnippet(i) { const ta = $id('note-text'), s = NOTE_SNIPPETS[i]; ta.value = ta.value ? ta.value.replace(/\s*$/, '') + '\n' + s : s; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
async function addPhotos(input) {
  const files = [...input.files]; input.value = ''; if (!files.length || !window._w) return;
  toast('Photo en cours d’ajout…');
  for (const f of files.slice(0, 6)) { try { const id = uid('p_'); await Photos.put(id, await Photos.shrink(f)); window._w.photos.push(id); } catch (e) { toast('Photo illisible ou stockage plein'); return; } }
  keepW(); renderWriter(); toast(plural(files.length, 'photo') + (files.length > 1 ? ' ajoutées' : ' ajoutée'));
}
function addNote() {
  keepW(); const W = window._w, txt = W.text.trim(), meas = W.type === 'measure';
  if (meas && !(W.m && W.m.n && W.m.v)) { toast('Grandeur et valeur requises'); return; }
  if (!meas && !txt && !W.photos.length) { toast('Rien à écrire'); $id('note-text').focus(); return; }
  const text = meas ? `${W.m.n} : ${W.m.v}${W.m.u ? ` ${W.m.u}` : ''}${txt ? `\n${txt}` : ''}` : txt || 'Photo';
  logEvent(W.type, text, W.sample || null, { manual: true, m: meas ? { ...W.m, c: txt } : null, photos: W.photos });
  db.draft = null; window._w = null; save(); haptic(14); closeModal('writeModal');
  if (activeView() === 'exp') renderExp(window._view.p); else { window._nbDay = null; window._nbMode = 'day'; if (activeView() === 'journal') { renderJournal(); const p = document.querySelector('.sheet-paper .ln:last-of-type'); if (p) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
  toast('Écrit dans le cahier');
}

// ---------- Une ligne : lire, corriger, barrer ----------
function openEntry(id) {
  const e = db.journal.find(x => x.id === id); if (!e) return;
  const t = JTYPES[e.type] || JTYPES.note, x = e.exp && expById(e.exp), sol = e.ref && db.solutions.find(s => s.id === e.ref), tube = e.ref && db.tubes.find(s => s.id === e.ref);
  $id('entry-box').innerHTML = `<div class="modal-head"><h3>${t.lbl}</h3><button class="btn-ghost" onclick="closeModal('entryModal')">Fermer</button></div><p class="fine">${longDay(dayKey(e.ts))} à ${fmtTime(e.ts)}${e.operator ? `, ${esc(e.operator)}` : ''}</p>
    <div id="en-text" class="en-text ${e.manual ? 'man' : ''} ${e.voidedAt ? 'voided' : ''}">${esc(e.text)}</div>${photoHtml(e.photos)}
    ${(e.hist || []).map(h => `<p class="old"><s>${esc(h.t)}</s><small>version remplacée le ${fmtStamp(h.at)}</small></p>`).join('')}
    <div class="field" style="margin:16px 0 0"><label for="en-exp">Manip</label><select class="txt" id="en-exp" onchange="moveEntry('${id}',this.value)"><option value="">Sans manip</option>${db.exps.map(y => `<option value="${y.id}" ${x && x.id === y.id ? 'selected' : ''}>${esc(y.name)}</option>`).join('')}</select></div>
    ${sol ? `<button class="btn-ghost wide" style="margin-top:10px" onclick="closeModal('entryModal');openUseSolution('${sol.id}')">Voir le flacon</button>` : ''}${tube ? `<button class="btn-ghost wide" style="margin-top:10px" onclick="closeModal('entryModal');openTubeModal('${tube.id}')">Voir le tube</button>` : ''}
    ${e.manual ? `<div class="row-btns">${e.m || e.voidedAt ? '' : `<button class="btn-ghost" onclick="editEntry('${id}')">Corriger</button>`}<button class="btn-ghost del" onclick="deleteEntry('${id}')">${e.voidedAt ? 'Rétablir' : 'Barrer'}</button></div><p class="fine" style="margin-top:12px">Rien ne s’efface : une correction garde l’ancienne version visible.</p>` : '<p class="fine" style="margin-top:12px">Ligne écrite automatiquement, non modifiable.</p>'}`;
  $id('entryModal').classList.add('open'); paintPhotos($id('entry-box'));
}
function editEntry(id) { const e = db.journal.find(x => x.id === id), b = $id('en-text'); b.outerHTML = `<div class="ruled" id="en-text"><textarea id="en-new" rows="5" aria-label="Correction">${esc(e.text)}</textarea></div><button class="btn-main" id="en-ok" onclick="saveEntryEdit('${id}')">Enregistrer la correction</button>`; $id('en-new').focus(); }
function saveEntryEdit(id) { const e = db.journal.find(x => x.id === id), t = $id('en-new').value.trim(); if (!t || t === e.text) { closeModal('entryModal'); return; } (e.hist = e.hist || []).push({ t: e.text, at: Date.now() }); e.text = t; save(); closeModal('entryModal'); rerenderNb(); toast('Corrigé, l’ancienne version est gardée'); }
function deleteEntry(id) { const e = db.journal.find(x => x.id === id); if (!e) return; e.voidedAt = e.voidedAt ? null : Date.now(); save(); closeModal('entryModal'); rerenderNb(); toast(e.voidedAt ? 'Ligne barrée' : 'Ligne rétablie'); }
function moveEntry(id, exp) { const e = db.journal.find(x => x.id === id); if (exp) e.exp = exp; else delete e.exp; save(); rerenderNb(); toast('Ligne rattachée'); }
function rerenderNb() { const v = window._view; if (v.id === 'journal') renderJournal(); else if (v.id === 'exp') renderExp(v.p); }

// ==================== SIGNATURE ====================
/** Empreinte SHA-256 des lignes signées : révèle toute retouche ultérieure. */
async function pageHash(ids) {
  const l = ids.map(i => db.journal.find(e => e.id === i)).map(e => (e ? [e.id, e.ts, e.type, e.text, e.voidedAt || 0, e.operator || '', (e.photos || []).join()] : 'absente')), b = new TextEncoder().encode(JSON.stringify(l));
  if (!(window.crypto && crypto.subtle)) return null;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
}
function openSign(day) {
  $id('entry-box').innerHTML = `<div class="modal-head"><h3>Signer la page</h3><button class="btn-ghost" onclick="closeModal('entryModal')">Fermer</button></div><p>${longDay(day)}, ${plural(entriesOf(day).length, 'ligne')}.</p><div class="field" style="margin:14px 0"><label for="sg-by">Votre nom ou vos initiales</label><input class="txt" id="sg-by" value="${esc(db.settings.operator || '')}"></div><p class="fine">La page reste lisible et complétable. Si une ligne signée est modifiée ensuite, le sceau le signale. C’est un repère de confiance pour votre labo, pas une signature électronique au sens légal.</p><button class="btn-main" onclick="signPage('${day}')">Signer</button>`;
  $id('entryModal').classList.add('open');
}
async function signPage(day) {
  const by = $id('sg-by').value.trim(); if (!by) { toast('Nom ou initiales requis'); return; }
  const ids = entriesOf(day).map(e => e.id), hash = await pageHash(ids); if (!hash) { toast('Signature impossible dans ce navigateur'); return; }
  db.signed[day] = { by, at: Date.now(), ids, hash }; if (!db.settings.operator) db.settings.operator = by;
  save(); haptic([30, 20, 10]); closeModal('entryModal'); renderJournal(); toast('Page signée');
}
async function checkSeal(day) {
  const s = db.signed[day]; if (!s) return; const h = await pageHash(s.ids), f = $id('seal'); if (!f || (window._nbDay || dayKey(Date.now())) !== day) return;
  const ok = h === s.hash, more = entriesOf(day).length - s.ids.length;
  f.innerHTML = `<div class="seal ${ok ? '' : 'broken'}"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 41 : 48, a = i / 24 * 6.2832; return `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`; }).join('')}Z"/><circle cx="50" cy="50" r="33"/><text x="50" y="60">${esc(s.by.slice(0, 5))}</text></svg><p><b>${ok ? 'Page signée' : 'Modifiée depuis la signature'}</b>${esc(s.by)}, le ${fmtStamp(s.at)}${more > 0 ? `<br>${plural(more, 'ligne')} ajoutée${more > 1 ? 's' : ''} depuis` : ''}<br><small>Empreinte ${s.hash.slice(0, 12)}</small></p></div>${more > 0 || !ok ? `<button class="btn-ghost" onclick="openSign('${day}')">Signer à nouveau</button>` : ''}<button class="btn-ghost" onclick="sharePage('${day}')">Partager</button>`;
}

// ==================== MANIPS ====================
function expStats(x) { const l = db.journal.filter(e => e.exp === x.id && !e.voidedAt); return { l, days: new Set(l.map(e => dayKey(e.ts))).size, pics: l.flatMap(e => e.photos || []), last: l.length ? Math.max(...l.map(e => e.ts)) : x.start }; }
function expList() {
  const l = db.exps.slice().sort((a, b) => !!a.end - !!b.end || expStats(b).last - expStats(a).last);
  return `<div class="exp-list">${l.map(x => { const s = expStats(x); return `<button class="exp-card ${x.end ? 'done' : ''}" style="--xc:${expCol(x)}" onclick="haptic();go('exp','${x.id}')"><b>${esc(x.name)}</b><span>${esc(x.aim || '')}</span><small>${x.end ? 'Terminée' : x.id === db.activeExp ? 'En cours maintenant' : 'Ouverte'}, ${plural(s.l.length, 'ligne')}${s.pics.length ? `, ${plural(s.pics.length, 'photo')}` : ''}, ${plural(s.days || 1, 'jour')}</small></button>`; }).join('') || '<p class="empty-state">Une manip regroupe tout ce qui la concerne : préparations, notes, mesures, photos et lots utilisés.</p>'}<button class="btn-main" onclick="openExpEdit()">Nouvelle manip</button></div>`;
}
function openExpPick(fromW) {
  $id('exp-box').innerHTML = `<div class="modal-head"><h3>Manip en cours</h3><button class="btn-ghost" onclick="closeModal('expModal')">Fermer</button></div><p class="fine">Tout ce que vous préparez et notez s’y rattache tant qu’elle est choisie.</p>${db.exps.filter(x => !x.end).map(x => `<button class="pick-exp ${x.id === db.activeExp ? 'on' : ''}" style="--xc:${expCol(x)}" onclick="setExp('${x.id}',${!!fromW})">${esc(x.name)}</button>`).join('')}<button class="pick-exp ${db.activeExp ? '' : 'on'}" onclick="setExp(null,${!!fromW})">Aucune</button><button class="btn-main" onclick="openExpEdit(null,${!!fromW})">Nouvelle manip</button>`;
  $id('expModal').classList.add('open');
}
function setExp(id, fromW) { db.activeExp = id; save(); haptic(10); closeModal('expModal'); if (fromW) renderWriter(); rerenderNb(); if (activeView() === 'home') renderHome(); }
function openExpEdit(id, fromW) {
  const x = id && expById(id), used = db.exps.map(e => e.c), c = x ? x.c : EXP_COL.findIndex((_, i) => !used.includes(i));
  $id('exp-box').innerHTML = `<div class="modal-head"><h3>${x ? 'Modifier la manip' : 'Nouvelle manip'}</h3><button class="btn-ghost" onclick="closeModal('expModal')">Fermer</button></div><div class="field"><label for="ex-n">Nom</label><input class="txt" id="ex-n" value="${esc(x ? x.name : '')}" placeholder="Purification lysozyme"></div><div class="field" style="margin-top:10px"><label for="ex-a">Objectif</label><textarea id="ex-a" rows="2" placeholder="Ce que vous voulez savoir ou obtenir">${esc(x ? x.aim || '' : '')}</textarea></div><div class="cols" role="radiogroup" aria-label="Couleur">${EXP_COL.map((k, i) => `<label style="--xc:${k}"><input type="radio" name="ex-c" value="${i}" ${i === (c < 0 ? 0 : c) ? 'checked' : ''} aria-label="Couleur ${i + 1}"></label>`).join('')}</div><button class="btn-main" onclick="saveExp('${id || ''}',${!!fromW})">${x ? 'Enregistrer' : 'Ouvrir la manip'}</button>`;
  $id('expModal').classList.add('open'); setTimeout(() => $id('ex-n').focus(), 120);
}
function saveExp(id, fromW) {
  const name = $id('ex-n').value.trim(), aim = $id('ex-a').value.trim(), c = +(document.querySelector('[name="ex-c"]:checked') || { value: 0 }).value; if (!name) { toast('Nom requis'); return; }
  if (id) Object.assign(expById(id), { name, aim, c });
  else { const x = { id: uid('x_'), name, aim, c, start: Date.now(), end: null, concl: '' }; db.exps.unshift(x); db.activeExp = x.id; logEvent('note', `Manip ouverte : ${name}${aim ? `\nObjectif : ${aim}` : ''}`); }
  save(); closeModal('expModal'); if (fromW) renderWriter(); else if (!id && activeView() !== 'home') go('exp', db.activeExp); rerenderNb(); if (activeView() === 'home') renderHome();
}
function renderExp(id) {
  const x = expById(id), box = $id('v-exp'); if (!x) { box.innerHTML = '<p class="empty-state">Manip introuvable.</p>'; return; }
  const s = expStats(x), all = db.journal.filter(e => e.exp === id).sort((a, b) => a.ts - b.ts), days = [...new Set(all.map(e => dayKey(e.ts)))], ms = {}, lots = [...new Set(s.l.flatMap(e => (e.ref && db.solutions.find(y => y.id === e.ref) ? [e.ref] : [])))];
  s.l.filter(e => e.m).sort((a, b) => a.ts - b.ts).forEach(e => { const k = `${e.m.n}|${e.m.u || ''}`; (ms[k] = ms[k] || []).push(e); });
  box.innerHTML = `<header class="exp-head" style="background:${expCol(x)}"><button class="back" onclick="back()"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg><span></span></button><h1>${esc(x.name)}</h1><p>${esc(x.aim || 'Objectif à préciser')}</p><small>Ouverte le ${fmtDate(x.start)}${x.end ? `, terminée le ${fmtDate(x.end)}` : ''}</small><div class="eh-btns">${x.end ? `<button onclick="endExp('${id}')">Rouvrir</button>` : x.id === db.activeExp ? '<button onclick="setExp(null)">Mettre en pause</button>' : `<button onclick="setExp('${id}')">Reprendre</button>`}<button onclick="openExpEdit('${id}')">Modifier</button><button onclick="shareExp('${id}')">Partager</button></div></header>
    ${Object.keys(ms).length ? `<section class="card"><h2 class="card-title">Mesures</h2>${Object.entries(ms).map(([k, l]) => measHtml(k, l)).join('')}</section>` : ''}
    ${s.pics.length ? `<section class="card"><h2 class="card-title">Photos</h2>${photoHtml(s.pics)}</section>` : ''}
    ${lots.length ? `<section class="card"><h2 class="card-title">Flacons de la manip</h2><div class="shelf flat">${lots.slice(0, 9).map(i => { const y = db.solutions.find(z => z.id === i); return `<button class="on-shelf" onclick="openUseSolution('${i}')"><canvas width="104" height="150" data-glass="bottle" data-sol="${i}"></canvas><span class="os-n">${esc(solShort(y))}</span><span class="os-v">${esc(y.lot)}</span></button>`; }).join('')}</div></section>` : ''}
    <div class="sheet-paper long">${days.map(d => `<header><h2>${longDay(d)}</h2></header>${linesHtml(all.filter(e => dayKey(e.ts) === d), false)}`).join('') || '<div class="blank">Rien encore. Écrivez une ligne, ou préparez un tampon : il s’y rattachera.</div>'}</div>
    <section class="card"><h2 class="card-title">Conclusion</h2><div class="ruled" style="margin-top:12px"><textarea id="ex-concl" rows="4" aria-label="Conclusion" placeholder="Ce qui a marché, ce qu’il faut refaire autrement" onchange="expById('${id}').concl=this.value.trim();save();toast('Conclusion enregistrée')">${esc(x.concl || '')}</textarea></div>${x.end ? '' : `<button class="btn-main" onclick="endExp('${id}')">Terminer la manip</button>`}</section>`;
  afterLines(box); paintGlass(box);
}
function endExp(id) { const x = expById(id), c = $id('ex-concl'); if (c) x.concl = c.value.trim(); x.end = x.end ? null : Date.now(); if (x.end) { db.activeExp = db.activeExp === id ? id : db.activeExp; logEvent('note', `Manip terminée : ${x.name}${x.concl ? `\nConclusion : ${x.concl}` : ''}`, null, { noExp: true }); db.journal[0].exp = id; if (db.activeExp === id) db.activeExp = null; } save(); haptic([20, 40, 20]); renderExp(id); onView('exp'); toast(x.end ? 'Manip terminée' : 'Manip rouverte'); }
function measHtml(k, l) {
  const [n, u] = k.split('|'), v = l.map(e => num(e.m.v, NaN)).filter(y => !isNaN(y)), last = l[l.length - 1]; let g = '';
  if (v.length > 2 && v.length === l.length) { const lo = Math.min(...v), hi = Math.max(...v), t0 = l[0].ts, t1 = last.ts, X = e => 8 + (t1 > t0 ? (e.ts - t0) / (t1 - t0) : 0) * 304, Y = y => 62 - (hi > lo ? (y - lo) / (hi - lo) : .5) * 52; g = `<svg viewBox="0 0 320 72" role="img" aria-label="${esc(n)} de ${v[0]} à ${v[v.length - 1]}"><path d="${l.map((e, i) => `${i ? 'L' : 'M'}${X(e).toFixed(1)} ${Y(v[i]).toFixed(1)}`).join('')}"/>${l.map((e, i) => `<circle cx="${X(e).toFixed(1)}" cy="${Y(v[i]).toFixed(1)}" r="5"/>`).join('')}</svg>`; }
  return `<div class="m-row"><div><span>${esc(n)}</span><b>${esc(last.m.v)}<small> ${esc(u)}</small></b></div>${g}<p>${l.map(e => `${esc(e.m.v)} <small>${dayKey(e.ts) === dayKey(last.ts) ? fmtTime(e.ts) : fmtStamp(e.ts)}</small>`).join(' · ')}</p></div>`;
}
function homeExp() { const x = expById(db.activeExp), n = db.journal.filter(e => !e.voidedAt && !QUIET.includes(e.type)).slice(0, 3); return `<section class="home-nb"><button class="hn-x" style="--xc:${x ? expCol(x) : 'transparent'}" onclick="${x ? `go('exp','${x.id}')` : 'openExpPick()'}"><b>${x ? esc(x.name) : 'Cahier du jour'}</b><span>${x ? 'manip en cours' : 'aucune manip en cours'}</span></button>${n.map(e => `<button class="hn-l ${e.manual ? 'man' : ''}" onclick="goDay('${dayKey(e.ts)}')"><time>${dayKey(e.ts) === dayKey(Date.now()) ? fmtTime(e.ts) : dayOf(dayKey(e.ts)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time><span>${esc(e.text.split('\n')[0].replace(/ \(lot [^)]*\)/, ''))}</span></button>`).join('')}<div class="hn-w"><button onclick="openWriter()">Écrire une ligne…</button><button aria-label="Photo" onclick="openWriter('photo')"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/></svg></button></div></section>`; }

// ---------- Chercher dans le cahier ----------
function openNbFind() { $id('nbFind').classList.add('open'); $id('nb-q').value = ''; window._nbT = 'ALL'; renderNbFind(); setTimeout(() => $id('nb-q').focus(), 100); }
function renderNbFind() {
  const F = [...JGROUPS, ['pics', 'Photos', null], ['issue', 'Problèmes', ['issue']]], f = window._nbT || 'ALL', q = plain($id('nb-q').value).trim().split(/\s+/).filter(Boolean), T = (F.find(g => g[0] === f) || F[0])[2];
  $id('nb-types').innerHTML = F.map(([k, l]) => `<button class="exp-chip ${k === f ? 'active' : ''}" onclick="window._nbT='${k}';renderNbFind()">${l}</button>`).join('');
  const l = db.journal.filter(e => (!T || T.includes(e.type)) && (f !== 'pics' || (e.photos || []).length) && q.every(w => plain(`${e.text} ${e.operator} ${e.exp && expById(e.exp) ? expById(e.exp).name : ''}`).includes(w))).slice(0, 80);
  let d = ''; $id('nb-out').innerHTML = l.map(e => { const k = dayKey(e.ts), h = k !== d ? `<h3>${longDay(k)}</h3>` : ''; d = k; return `${h}<button class="hn-l ${e.manual ? 'man' : ''}" onclick="closeModal('nbFind');goDay('${k}');openEntry('${e.id}')"><time>${fmtTime(e.ts)}</time><span>${esc(e.text.split('\n')[0])}</span></button>`; }).join('') || '<p class="empty-state">Rien trouvé.</p>';
}

// ==================== EXPORTS ====================
function mdLine(e) { const t = JTYPES[e.type] || JTYPES.note, tx = e.text.replace(/\n/g, '\n  '); return `- **${fmtTime(e.ts)}** · *${t.lbl}*${e.operator ? ` (${e.operator})` : ''} — ${e.voidedAt ? `~~${e.text.replace(/\n/g, ' / ')}~~ (barré le ${fmtStamp(e.voidedAt)})` : tx}${(e.photos || []).length ? ` [${plural(e.photos.length, 'photo')}]` : ''}${(e.hist || []).map(h => `\n  - version remplacée le ${fmtStamp(h.at)} : ${h.t.replace(/\n/g, ' / ')}`).join('')}\n`; }
function mdDay(k) { const s = db.signed[k]; return `\n## ${longDay(k)} ${k.slice(0, 4)}\n\n${entriesOf(k).map(mdLine).join('')}${s ? `\nSignée par ${s.by} le ${fmtStamp(s.at)}, empreinte SHA-256 ${s.hash}\n` : ''}`; }
function sharePage(k) { downloadFile(`cahier-${k}.md`, `# Cahier de laboratoire\n${mdDay(k)}`, 'text/markdown;charset=utf-8'); }
function shareExp(id) {
  const x = expById(id), l = db.journal.filter(e => e.exp === id).sort((a, b) => a.ts - b.ts); let d = '', md = `# ${x.name}\n\n- Objectif : ${x.aim || '—'}\n- Ouverte le ${fmtDate(x.start)}${x.end ? `, terminée le ${fmtDate(x.end)}` : ''}\n`;
  l.forEach(e => { const k = dayKey(e.ts); if (k !== d) { md += `\n## ${longDay(k)} ${k.slice(0, 4)}\n\n`; d = k; } md += mdLine(e); });
  downloadFile(`manip-${plain(x.name).replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.md`, md + (x.concl ? `\n## Conclusion\n\n${x.concl}\n` : ''), 'text/markdown;charset=utf-8');
}
function exportJournalMd() {
  const s = db.settings, days = [...new Set(db.journal.map(e => dayKey(e.ts)))].sort();
  downloadFile(`cahier-labo-${fileStamp()}.md`, `# Cahier de laboratoire — ${s.project || 'BufferMaker'}\n\n- Exporté le ${new Date().toLocaleString('fr-FR')}\n- Opérateur·rice : ${s.operator || '—'}\n- ${db.samples.length} échantillons · ${db.tubes.length} tubes RMN · ${db.journal.length} lignes · ${db.exps.length} manips\n${days.map(mdDay).join('')}`, 'text/markdown;charset=utf-8'); toast('Cahier exporté');
}
/** Sauvegarde complète, photos comprises. */
async function exportJson() {
  const photos = await Photos.all(); db.settings.lastExport = Date.now(); save();
  downloadFile(`buffermaker-sauvegarde-${fileStamp()}.json`, JSON.stringify({ app: 'BufferMaker', schema: 3, ...db, photos }), 'application/json'); renderBackupInfo(); toast('Sauvegarde prête');
}
async function renderSettings() { initExtras(); renderBackupInfo(); const n = new Set(db.journal.flatMap(e => e.photos || [])).size; $id('photo-info').textContent = `${plural(db.journal.length, 'ligne')} de cahier, ${plural(n, 'photo')}. La sauvegarde contient tout, photos comprises.`; }

// ==================== ÉCHANTILLONS : OÙ EST-IL ? ====================
const PLACES = [['m80', 'Congélateur −80 °C', /[-−]\s?80/, '#1f4fa8', '#fff'], ['m20', 'Congélateur −20 °C', /[-−]\s?20/, '#4b93e2', '#0b1f1e'], ['c4', 'Froid 4 °C', /4\s?°|frigo|froid/i, '#8fd0ea', '#0b1f1e'], ['rt', 'Ambiante', /ambian|paillasse|20\s?°|25\s?°/i, '#f2c14e', '#0b1f1e'], ['x', 'Ailleurs', /./, '#b9c6c6', '#0b1f1e']];
const placeOf = s => PLACES.find(p => p[2].test(s.location || 'x')) || PLACES[4];
function renderSamplesPage() {
  const box = $id('smp-page'); if (!box) return; const q = plain(window._smpQuery || '').trim(), act = getActiveSample(), l = db.samples.filter(s => !q || plain(sampleHaystack(s)).includes(q));
  const keep = document.activeElement && document.activeElement.id === 'smp-search';
  box.innerHTML = `<div class="nb-head"><h1>Échantillons</h1><div><button class="round" aria-label="Nouvel échantillon" onclick="openNewSample()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div></div>
    ${db.samples.length > 5 || q ? `<div class="search"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="6"/><path d="M13.5 13.5L17 17"/></svg><input type="search" id="smp-search" aria-label="Chercher un échantillon" placeholder="Nom, condition, lieu…" value="${esc(window._smpQuery || '')}" oninput="window._smpQuery=this.value;renderSamplesPage()"></div>` : ''}
    ${PLACES.map(p => { const i = l.filter(s => placeOf(s) === p); return i.length ? `<section class="place" style="--pc:${p[3]};--pi:${p[4]}"><h2>${p[1]}<span>${i.length}</span></h2><div class="tubes">${i.map(s => `<button class="tb ${act && act.id === s.id ? 'on' : ''}" onclick="haptic();openSample('${s.id}')"><canvas width="50" height="92" data-glass="falcon" data-v="${Math.max(0, Math.min(1, s.vol_mL / Math.max(s.init_mL || 0, s.vol_mL, .001)))}" data-c="var(--must)" data-cap="${s.parentId ? '#1553a8' : '#17302f'}"></canvas><b class="smp-title">${esc(s.name)}</b><span>${fmtMl(s.vol_mL)}</span></button>`).join('')}</div></section>` : ''; }).join('') || `<p class="empty-state">${q ? 'Aucun échantillon ne correspond.' : 'Aucun échantillon. Rangez le premier : vous saurez toujours où il est et ce qu’il en reste.'}</p>${q ? '' : '<div class="card flat"><button class="btn-main" onclick="openNewSample()">Ranger un échantillon</button></div>'}`}`;
  if (keep) { const f = $id('smp-search'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
  paintGlass(box); updateTopCounter();
}
function openNewSample() { renderMetaForm('new-smp'); $id('newSampleModal').classList.add('open'); setTimeout(() => $id('new-smp-name').focus(), 120); }
function openSample(id) {
  const s = db.samples.find(x => x.id === id); if (!s) return; const p = s.parentId && db.samples.find(x => x.id === s.parentId), kids = db.samples.filter(x => x.parentId === id), pl = placeOf(s), log = db.journal.filter(e => e.sampleId === id).slice(0, 6), B = f => `closeModal('smpModal');${f}`;
  db.activeSampleId = id; save();
  $id('smp-box').innerHTML = `<div class="smp-top"><canvas width="74" height="140" data-glass="falcon" data-v="${Math.max(0, Math.min(1, s.vol_mL / Math.max(s.init_mL || 0, s.vol_mL, .001)))}" data-c="var(--must)" data-cap="${s.parentId ? '#1553a8' : '#17302f'}"></canvas><div><h3>${esc(s.name)}</h3><b class="sv">${unitHtml(fmtMl(s.vol_mL))}</b><span>sur ${fmtMl(s.init_mL)}</span><p class="pl" style="background:${pl[3]};color:${pl[4]}">${esc(s.location || 'Lieu non précisé')}</p></div></div>
    <p>${[s.experiment, s.treatment, metaLine(s)].filter(Boolean).map(esc).join(' · ')}</p>${p ? `<p class="fine">Aliquote de <button class="lnk" onclick="openSample('${p.id}')">${esc(p.name)}</button></p>` : ''}${kids.length ? `<p class="fine">${plural(kids.length, 'aliquote')} : ${kids.map(k => `<button class="lnk" onclick="openSample('${k.id}')">${esc(k.name.replace(s.name, '').replace(/^ · /, '') || k.name)}</button>`).join(', ')}</p>` : ''}
    <button class="btn-main" onclick="${B(`selectSampleFromTube('${id}');go('tube')`)}">Préparer un tube RMN</button><div class="row-btns"><button class="btn-ghost" onclick="${B(`openAliquotModal('${id}')`)}">Aliquoter</button><button class="btn-ghost" onclick="${B(`window._w={type:'note',text:'',photos:[],sample:'${id}'};renderWriter();$id('writeModal').classList.add('open')`)}">Écrire une note</button><button class="btn-ghost" onclick="${B(`openEditSampleModal('${id}')`)}">Modifier</button><button class="btn-ghost del" onclick="${B(`openDeleteSampleModal('${id}')`)}">Supprimer</button></div>
    ${log.length ? `<h3>Son histoire</h3>${log.map(e => `<button class="hn-l ${e.manual ? 'man' : ''}" onclick="${B(`goDay('${dayKey(e.ts)}')`)}"><time>${dayOf(dayKey(e.ts)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time><span>${esc(e.text.split('\n')[0])}</span></button>`).join('')}` : ''}`;
  $id('smpModal').classList.add('open'); paintGlass($id('smp-box')); if (activeView() === 'samples') renderSamplesPage();
}
