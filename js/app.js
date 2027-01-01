/* StudyMap Studio - user interface. Created by Anindo Paul Sourav (anindo.glm@gmail.com) */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const $$ = q => [...document.querySelectorAll(q)];
const { THEMES, LAYOUTS, DESIGNS, compose } = window.MapMaker;
const G = window.Geo;
const CREDIT = 'Map: Anindo Paul Sourav';
const CHECKS = ['subunits', 'context', 'north', 'scale', 'legend', 'connectors', 'neighbours', 'panelTitle', 'grid', 'stamp', 'innerLines', 'compact', 'shadow', 'borderless', 'ptBox', 'halo'];
const FIELDS = ['title', 'pair', 'points', 'pointsName', 'ptShape', 'ptColor', 'ptSize', 'ptFont', 'haloColor', 'haloW', 'width', 'font', 'fontPt', 'coordPt', 'arrow', 'decimal', 'order', 'unitWord', 'dpi', 'vName', 'vMode', 'vLatLon', 'radius'];
const COLOR = { cAoi: 'aoi', cAoiLine: 'aoiLine', cDist: 'dist', cBox: 'box' };
const state = { picks: [], multi: null, file: null, village: null, extra: null, custom: null, input: null, scene: null, panels: 3, design: null, colors: {}, zoom: 1, pts: [] };
const ready = window.Export.loadFonts();
const areas = G.catalogue();
const byId = new Map(areas.map(a => [a.id, a]));
let lang = 'en';
/* divisions (for the Custom tab) */
const RANK = { country: 0, division: 1, district: 2, upazila: 3, mouza: 4, gram: 5 };
const LOCAL = ['gram', 'mouza'];
const divisions = (window.BD_DIVISIONS || []).map(([n, rings]) => ({ id: 'division:' + n, type: 'Division', n, bn: '', d: '', f: G.feature(n, rings) }));
divisions.forEach(a => byId.set(a.id, a));
const L = (bn, en) => lang === 'bn' ? bn : en;
const store = { get(k) { try { return JSON.parse(localStorage.getItem('studymap.' + k)); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem('studymap.' + k, JSON.stringify(v)); } catch (_) { /* private window */ } } };

function status(msg, err) { $('status').textContent = msg; $('status').className = err ? 'err' : ''; if (err) $('status').scrollIntoView({ block: 'nearest' }); }
function guard(fn) { try { fn(); return true; } catch (e) { console.error(e); status(e.message, true); return false; } }

/* ---------- language and dark mode ---------- */
function setLang(l) {
  lang = l; document.documentElement.lang = l;
  $$('[data-en]').forEach(el => {
    const node = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()) || el.appendChild(document.createTextNode(''));
    if (el.dataset.bn === undefined) el.dataset.bn = node.textContent;
    node.textContent = l === 'en' ? el.dataset.en + (el.children.length ? ' ' : '') : el.dataset.bn;
  });
  $('lang').textContent = l === 'bn' ? 'English' : 'বাংলা';
  store.set('lang2', l); status(''); chips(); pickHint();
}
$('lang').onclick = () => setLang(lang === 'bn' ? 'en' : 'bn');
function setDark(on) { document.documentElement.dataset.theme = on ? 'dark' : 'light'; $('dark').textContent = on ? '☀️' : '🌙';  }
$('dark').onclick = () => { const on = document.documentElement.dataset.theme !== 'dark'; setDark(on); store.set('dark2', on); };

/* ---------- search ---------- */
const norm = s => (s || '').normalize('NFC').toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, '');
const WORDS = /\b(upazila|upozila|thana|district|zila|union)\b|উপজেলা|থানা|জেলা|ইউনিয়ন/gi;
const index = areas.filter(a => a.type !== 'Union').map(a => ({ a, keys: [norm(a.n), norm(a.bn), norm(a.old)].filter(Boolean) }));
const grams = s => { const o = new Set(); for (let i = 0; i < s.length - 1; i++) o.add(s.slice(i, i + 2)); return o; };
function search(q) {
  const type = /upazila|upozila|উপজেলা/i.test(q) ? 'Upazila' : /thana|থানা/i.test(q) ? 'Thana' : /union|ইউনিয়ন/i.test(q) ? 'Union' : /district|zila|জেলা/i.test(q) ? 'District' : '';
  const k = norm(q.replace(WORDS, ''));
  if (k.length < 2) return [];
  const g = grams(k), order = { District: 0, Upazila: 1, Thana: 2, Union: 3 };
  return index.map(x => {
    let best = 0;
    for (const key of x.keys) {
      let s = key === k ? 100 : key.startsWith(k) ? 80 : key.includes(k) ? 60 : 0;
      if (!s && k.length > 3) { const h = grams(key); let n = 0; g.forEach(v => h.has(v) && n++); const d = 2 * n / (g.size + h.size); if (d > 0.55) s = d * 50; }
      best = Math.max(best, s);
    }
    if (type && x.a.type !== type) best = 0;
    return { a: x.a, s: best };
  }).filter(x => x.s).sort((p, q) => q.s - p.s || order[p.a.type] - order[q.a.type] || p.a.n.localeCompare(q.a.n)).slice(0, 30).map(x => x.a);
}
const where = a => a.type === 'District' ? '' : (a.u ? a.u + ', ' : '') + a.d;
/* villages and mouzas: data/vsearch.json, loaded the first time someone searches */
let vIndex = null, vState = '', vTimer = 0, vToken = 0;
function loadVillages() {
  if (vIndex || vState === 'load') return;
  vState = 'load';
  fetch('data/vsearch.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(j => {
    vIndex = j.r.split('\n').filter(Boolean).map(line => {
      const p = line.split('\t');
      return { n: p[0], k: norm(p[0]), mauza: p[1] === '1', d: j.d[+p[2]], i: +p[3], u: p[4] || '' };
    });
    vState = '';
    if (!$('hits').hidden) showHits();
  }).catch(() => { vState = 'error'; if (!$('hits').hidden) showHits(); });
}
/* "harikhali" or "harikhali bagerhat": the last words may name the upazila or district */
function searchVillages(q) {
  const words = q.split(/[\s,]+/).filter(Boolean), tries = [[norm(q), '']];
  for (let i = 1; i < words.length; i++) tries.push([norm(words.slice(0, i).join('')), norm(words.slice(i).join(''))]);
  if (!vIndex || tries[0][0].length < 3) return [];
  const best = [[], [], []];
  for (const v of vIndex) {
    let score = -1;
    for (const [name, place] of tries) {
      if (name.length < 3 || !v.k.includes(name)) continue;
      if (place && !norm(v.u).startsWith(place) && !norm(v.d).startsWith(place)) continue;
      const s = v.k === name ? 0 : v.k.startsWith(name) ? 1 : 2;
      if (score < 0 || s < score) score = s;
    }
    if (score >= 0 && best[score].length < 40) best[score].push(v);
  }
  return best.flat().slice(0, 40);
}
/* make the map for one village / mouza, with its upazila and district */
async function addVillage(v) {
  const token = ++vToken, kind = v.mauza ? 'mouza' : 'gram';
  $('hits').hidden = true; $('q').value = '';
  status(L('লোড হচ্ছে…', 'Loading…'));
  try {
    const url = 'data/' + (v.mauza ? 'mauza' : 'vill') + '/' + encodeURIComponent(v.d) + '.json';
    if (!cuCache[url]) { const res = await fetch(url); if (!res.ok) throw new Error(res.status); cuCache[url] = await res.json(); }
    if (token !== vToken) return;
    const r = cuCache[url][v.i], rings = [];
    r[4].forEach(poly => poly.forEach(d => rings.push(decodeRing(d))));
    const g = rings[0], x = g.reduce((s, p) => s + p[0], 0) / g.length, y = g.reduce((s, p) => s + p[1], 0) / g.length;
    const units = areas.filter(z => z.type === 'Upazila' || z.type === 'Thana');
    const inside = units.filter(z => G.inside(z.f, x, y));
    const a = inside.find(z => norm(z.n) === norm(r[0])) || inside[0] || units.find(z => norm(z.n) === norm(r[0]));
    if (!a) throw new Error('no upazila');
    const name = r[2].replace(/ \(.*\)$/, ''), want = state.panels || 3;
    state.multi = { id: a.id, from: 'manual', levels: [], want, local: { [kind]: { name, rings, keys: [rowKey(r)] } } };
    const all = levelsOf(chainOf(a)), count = Math.min(want, all.length);
    state.multi.levels = all.slice(0, count); cuKind = null;
    state.picks = [a]; state.file = null; state.village = null; state.pts = [];
    setPanels(count); $('pair').value = 'b';
    changed(); fillCustom();
    status(L(`${name} ম্যাপ তৈরি।`, `${name} map is ready.`));
  } catch (_) { status(L('গ্রাম/মৌজার ডাটা লোড হয়নি। আবার চেষ্টা করুন।', 'The village data did not load. Please try again.'), true); }
}
let cur = -1, found = [];
function showHits() {
  const q = $('q').value.trim(), ul = $('hits');
  cur = -1; found = []; ul.textContent = ''; ul.hidden = !q;
  if (!q) return;
  const item = (title, sub, pick) => {
    const li = document.createElement('li'), s = document.createElement('small');
    li.textContent = title; s.textContent = sub; li.append(s); li.onclick = pick; ul.append(li); found.push(pick);
  };
  const note = text => { const li = document.createElement('li'); li.textContent = text; ul.append(li); };
  const hits = search(q), villages = searchVillages(q), k = norm(q.replace(WORDS, ''));
  const showAreas = () => hits.forEach(a => item(a.n + (a.bn ? ' · ' + a.bn : ''), a.type + (where(a) ? ' · ' + where(a) : ''), () => add(a)));
  const showVillages = () => villages.forEach(v => item(v.n, (v.mauza ? L('মৌজা', 'Mouza') : L('গ্রাম', 'Village')) + ' · ' + v.u + ', ' + v.d, () => addVillage(v)));
  /* a district or upazila comes first only when its name really contains what was typed */
  const direct = hits.some(a => [a.n, a.bn, a.old].some(x => x && norm(x).includes(k)));
  if (direct || !villages.length) { showAreas(); showVillages(); } else { showVillages(); showAreas(); }
  const english = /[a-z]{3}/i.test(q);
  if (english && vState === 'load') note(L('গ্রাম ও মৌজা লোড হচ্ছে…', 'Loading villages and mouzas…'));
  else if (english && vState === 'error') note(L('গ্রাম/মৌজার তালিকা লোড হয়নি।', 'The village list did not load.'));
  else if (!found.length) note(L('কিছু পাওয়া যায়নি। গ্রাম বা মৌজার নাম English এ লিখুন।', 'Nothing found. Try another spelling.'));
}
$('q').oninput = () => { loadVillages(); clearTimeout(vTimer); vTimer = setTimeout(showHits, 120); };
$('q').onfocus = () => { loadVillages(); if ($('q').value) showHits(); };
$('q').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!found.length) return; cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; [...$('hits').children].forEach((li, i) => { li.classList.toggle('cur', i === cur); if (i === cur) li.scrollIntoView({ block: 'nearest' }); }); }
  else if (e.key === 'Enter') { e.preventDefault(); if (found.length) found[Math.max(cur, 0)](); }
  else if (e.key === 'Escape') $('hits').hidden = true;
};
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('hits').hidden = true; });

/* ---------- step by step selects ---------- */
function options_(sel, list, first) {
  sel.textContent = ''; sel.add(new Option(first, ''));
  list.slice().sort((a, b) => a.n.localeCompare(b.n)).forEach(a => sel.add(new Option(a.n + (a.type === 'Thana' ? ' (Thana)' : '') + (a.bn ? ' · ' + a.bn : ''), a.id)));
  sel.disabled = !list.length;
}
options_($('selD'), areas.filter(a => a.type === 'District'), '—'); options_($('selU'), [], '—');
$('selD').onchange = () => {
  const d = byId.get($('selD').value);
  options_($('selU'), d ? areas.filter(a => (a.type === 'Upazila' || a.type === 'Thana') && a.d === d.n) : [], L('— পুরো জেলা —', '— whole district —'));
  $('addSel').disabled = !d;
};
$('addSel').onclick = () => { const a = byId.get($('selU').value || $('selD').value); if (a) add(a); };

/* ---------- selection and merging ---------- */
function interiorPoints(f) {
  const out = [];
  for (let n = 6; out.length < 12 && n <= 96; n *= 2) {
    out.length = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = f.bb[0] + (f.bb[2] - f.bb[0]) * (i + 0.5) / n, y = f.bb[1] + (f.bb[3] - f.bb[1]) * (j + 0.5) / n;
      if (G.inside(f, x, y)) out.push([x, y]);
    }
  }
  return out;
}
const covers = (big, small) => { const p = interiorPoints(small); return p.length && p.filter(q => G.inside(big, q[0], q[1])).length / p.length > 0.7; };
function add(a) {
  $('hits').hidden = true; $('q').value = '';
  if (state.multi) { /* never merged with a Custom or searched-village map */
    if (state.multi.from !== 'manual' || LOCAL.some(k => (state.multi.local || {})[k])) state.picks = [];
    state.multi = null;
  }
  if (state.picks.includes(a)) return status(L('এটা আগেই যোগ করা আছে।', 'Already added.'));
  const clash = state.picks.find(p => covers(p.f, a.f) || covers(a.f, p.f));
  if (clash) return status(L(`“${a.n}” আর “${clash.n}” একটার ভেতরে আরেকটা। আগে “${clash.n}” মুছে তারপর যোগ করুন।`, `"${a.n}" and "${clash.n}" overlap. Remove "${clash.n}" first.`), true);
  state.picks.push(a); state.file = null; state.village = null; state.pts = [];
  autoPanels();
  changed();
}
/* a district needs no separate district panel: district + Bangladesh */
const onlyDistricts = () => !state.file && !(state.village && state.village.aoi) && state.picks.length > 0 && state.picks.every(p => p.type === 'District');
function autoPanels() {
  const d = onlyDistricts();
  setPanels(d ? 2 : 3); $('pair').value = d ? 'c' : 'b';
}
function autoName() {
  const p = state.picks;
  const names = p.map(a => a.n);
  const list = names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  const types = [...new Set(p.map(a => a.type))];
  if (types.length > 1) return p.map(a => a.n + ' ' + a.type).join(', ');
  return list + ' ' + types[0] + (p.length > 1 ? 's' : '');
}
function chips() {
  const c = $('chips'); c.textContent = '';
  const chip = (label, remove) => {
    const s = document.createElement('span'); s.className = 'areachip'; s.textContent = label;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chipx'; b.textContent = '✕'; b.setAttribute('aria-label', 'Remove ' + label); b.onclick = remove;
    s.append(b); c.append(s);
  };
  manualShow();
  if (state.multi) {
    if (state.multi.from === 'manual' && state.picks.length === 1) {
      const local = LOCAL.map(k => (state.multi.local || {})[k]).find(Boolean), p = state.picks[0];
      chip(local ? '🏡 ' + local.name : p.n + ' · ' + p.type, () => { state.multi = null; state.picks = []; autoPanels(); $('name').value = ''; changed(); });
    }
    $('borderRow').hidden = $('innerRow').hidden = true;
    return;
  }
  if (state.file) chip('📁 ' + state.file.n, () => { state.file = null; autoPanels(); changed(); });
  else if (state.village) chip('🏡 ' + state.village.name, () => { state.village = null; autoPanels(); changed(); });
  if (!state.file && !(state.village && state.village.aoi)) state.picks.forEach(a => chip(a.n + ' · ' + a.type, () => { state.picks = state.picks.filter(x => x !== a); state.village = null; state.pts = []; autoPanels(); changed(); }));
  $('borderRow').hidden = $('innerRow').hidden = !(state.picks.length > 1 && !state.file && !(state.village && state.village.aoi));
}

/* the study area as one feature; merged areas keep their parts */
function mergePicks() {
  const parts = state.picks.map(a => a.f);
  if (!parts.length) return null;
  const f = G.feature(autoName(), parts.flatMap(p => p.rings));
  if (parts.length > 1) f.parts = parts;
  return f;
}
const currentAoi = () => state.file || (state.village && state.village.aoi) || localAoi() || mergePicks();

/* report-এর জন্য: বাছাই করা এলাকার বিভাগ, জেলা, উপজেলা (ফাইল বা আঁকা সীমানা পাঠানো হয় না) */
window.smArea = () => {
  try {
    const f = currentAoi(); if (!f) return null;
    const pts = interiorPoints(f);
    let dist = null, score = 0;
    for (const d of areas) {
      if (d.type !== 'District') continue;
      const n = pts.filter(q => G.inside(d.f, q[0], q[1])).length;
      if (n > score) { dist = d; score = n; }
    }
    const p = !state.file && !(state.village && state.village.aoi) && state.picks.length === 1 ? state.picks[0] : null;
    const div = dist && divisionOf(dist);
    return { division: div && div.n, district: dist && dist.n,
      upazila: p && (p.type === 'Upazila' || p.type === 'Thana' ? p.n : p.type === 'Union' ? p.u : null) };
  } catch (e) { return null; }
};

/* surrounding units and inner units for panel (a) */
function neighbourhood(aoi) {
  const usingPicks = !state.file && !(state.village && state.village.aoi) && !localAoi();
  const types = usingPicks ? new Set(state.picks.map(a => a.type)) : new Set();
  const w = aoi.bb[2] - aoi.bb[0], h = aoi.bb[3] - aoi.bb[1];
  const box = [aoi.bb[0] - w * 0.6, aoi.bb[1] - h * 0.6, aoi.bb[2] + w * 0.6, aoi.bb[3] + h * 0.6];
  const near = a => { const b = a.f.bb; return !(b[2] < box[0] || b[0] > box[2] || b[3] < box[1] || b[1] > box[3]); };
  const named = a => Object.assign({}, a.f, { n: a.n });
  if (types.has('Division') && state.picks.length === 1) {
    const me = state.picks[0];
    return { around: divisions.filter(a => a !== me && near(a)).map(named), sub: areas.filter(a => a.type === 'District' && divisionOf(a) === me).map(named) };
  }
  const level = types.has('District') ? 'District' : types.has('Union') || !usingPicks ? (w < 0.15 ? 'Union' : 'Upazila') : 'Upazila';
  const districtNames = new Set(G.builtin().districts.filter(d => !(d.bb[2] < box[0] || d.bb[0] > box[2] || d.bb[3] < box[1] || d.bb[1] > box[3])).map(d => d.n));
  const pool = areas.filter(a => a.type === level && districtNames.has(a.d));
  const around = pool.filter(a => !state.picks.includes(a) && near(a)).map(named);
  let sub = [];
  if (usingPicks) {
    for (const p of state.picks) {
      if (p.type === 'District') sub.push(...areas.filter(a => a.type === 'Upazila' && a.d === p.n));
      else if (p.type === 'Upazila') sub.push(...areas.filter(a => a.type === 'Union' && a.u === p.n && a.d === p.d));
    }
  } else sub = areas.filter(a => a.type === (w > 0.4 ? 'Upazila' : 'Union') && districtNames.has(a.d) && near(a) && covers(aoi, a.f));
  return { around: around.slice(0, 150), sub: sub.slice(0, 150).map(named) };
}
/* reads one point from free text: any separator, DMS, N/E letters, swapped order, Bangla digits */
function readPoint(line) {
  let t = line.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[′’‘]/g, "'").replace(/[″”“]|''/g, '"');
  if ((t.match(/\d{2},\d{3,}/g) || []).length === 2) t = t.replace(/(\d{2}),(\d{3,})/g, '$1.$2');
  const re = /(?<![A-Za-z\d.])(?:([NSEW])\s*)?(-?\d{1,3}(?:\.\d+)?)(?:\s*°\s*(?:(\d{1,2}(?:\.\d+)?)\s*')?\s*(?:(\d{1,2}(?:\.\d+)?)\s*")?)?(?:\s*([NSEW])(?![A-Za-z]))?(?![A-Za-z\d])/gi;
  let nums = [...t.matchAll(re)].map(x => {
    const h = (x[1] || x[5] || '').toUpperCase(), v = Math.abs(+x[2]) + (+x[3] || 0) / 60 + (+x[4] || 0) / 3600;
    return { raw: x[0], h, v: x[2][0] === '-' || h === 'S' || h === 'W' ? -v : v, exact: /[.°]/.test(x[0]) };
  });
  if (nums.filter(n => n.exact).length >= 2) nums = nums.filter(n => n.exact);
  if (nums.length < 2) return null;
  let [p, q] = nums;
  if (/[EW]/.test(p.h) || /[NS]/.test(q.h) || (!p.h && !q.h && Math.abs(p.v) > 60 && Math.abs(q.v) <= 60)) [p, q] = [q, p];
  if (Math.abs(p.v) > 90 || Math.abs(q.v) > 180) return null;
  const label = t.replace(p.raw, ' ').replace(q.raw, ' ').replace(/\b(lat(itude)?|lon(g(itude)?)?)\b/gi, ' ').replace(/^[\s,;:|=()\-]+|[\s,;:|=()\-]+$/g, '').replace(/[\s,;|]+/g, ' ');
  return { lat: p.v, lon: q.v, label };
}
/* stored point line: "lat ; lon ; [shape,#colour,legend,flag,name]"; flag b1/b0 = bulk sample with name shown/hidden, p = place */
const OWN = /\s*\[([a-z]+),(#[0-9a-f]{6}),([^\],]*)(?:,(b0|b1|p)(?:,([^\]]*))?)?\]\s*$/i;
function readLine(line) {
  const own = line.match(OWN), p = readPoint(own ? line.slice(0, own.index) : line);
  if (!p) return null;
  if (own) {
    Object.assign(p, { shape: own[1], fill: own[2], group: own[3].trim(), flag: own[4] || '' });
    if (own[5]) p.label = own[5].trim();
  }
  return p;
}
const pointLines = () => $('points').value.split('\n').filter(l => l.trim());
function parsePoints() {
  const out = [], size = +$('ptSize').value, box = $('ptBox').checked, fs = +$('ptFont').value || 1;
  for (const line of pointLines()) {
    const p = readLine(line);
    if (!p) continue;
    out.push({ lat: p.lat, lon: p.lon, label: p.label || 'S' + (out.length + 1), hide: p.flag === 'b0', box, fs,
      group: p.group || $('pointsName').value.trim() || 'Sampling sites',
      marker: { shape: p.shape || $('ptShape').value, fill: p.fill || $('ptColor').value, size } });
  }
  return out;
}
/* points far from the study area are not drawn */
function isNear(p, aoi) {
  const mx = Math.max(aoi.bb[2] - aoi.bb[0], 0.01) * 0.5, my = Math.max(aoi.bb[3] - aoi.bb[1], 0.01) * 0.5;
  return p.lon >= aoi.bb[0] - mx && p.lon <= aoi.bb[2] + mx && p.lat >= aoi.bb[1] - my && p.lat <= aoi.bb[3] + my;
}
function input() {
  if (state.input) return state.input;
  const aoi = currentAoi(), points = parsePoints();
  /* points far from the study area would shrink it to a dot: leave them out and say so */
  const near = points.filter(p => isNear(p, aoi));
  if (near.length < points.length) {
    status(L(`${points.length - near.length}টা sampling point study area থেকে অনেক দূরে, তাই দেখানো হয়নি।`, `${points.length - near.length} sampling point(s) are far outside the study area and are not shown.`), true);
    points.length = 0; points.push(...near);
  }
  if (state.village && state.village.point) points.push({ lon: state.village.point[0], lat: state.village.point[1], label: state.village.name, group: 'Village', marker: { shape: 'star', fill: '#c1121f' } });
  return (state.input = Object.assign({ aoi, isDistrict: !localAoi() && onlyDistricts(), extra: state.extra, custom: state.custom, points, multi: multiPanels() }, neighbourhood(aoi)));
}

/* ---------- drawing ---------- */
function options(over) {
  const o = { name: $('name').value.trim() || 'Study area', unitWord: $('unitWord').value.trim(), title: $('title').value.trim(),
    layout: $('layout').value, theme: $('theme').value, width: +$('width').value, font: $('font').value,
    fontPt: Math.min(14, Math.max(5, +$('fontPt').value || 8.5)), coordPt: Math.min(14, Math.max(5, +$('coordPt').value || 8.5)), arrow: $('arrow').value, decimal: !!$('decimal').value, order: $('order').value, pair: $('pair').value,
    haloColor: $('haloColor').value, haloW: +$('haloW').value, extraName: $('extraName').value.trim(), colors: state.colors };
  for (const k of CHECKS) o[k] = $(k).checked;
  o.credit = o.stamp ? CREDIT : '';
  return Object.assign(o, over);
}
const designOptions = d => ({ layout: d.layout, width: LAYOUTS[d.layout].width });
/* journal style: map description, then extent, area, projection and data source */
function journalCaption(s) {
  const b = s.info.bbox, ll = (v, p, n) => Math.abs(v).toFixed(2) + '°' + (v < 0 ? n : p);
  const base = s.caption.trim().replace(/\.?$/, '.');
  return `${base} The study area covers approximately ${s.info.area.toFixed(2)} km² (${ll(b[1], 'N', 'S')}–${ll(b[3], 'N', 'S')}, ${ll(b[0], 'E', 'W')}–${ll(b[2], 'E', 'W')}). Projection: Mercator, WGS 84. Boundary data: BBS/OCHA COD-AB and geoBoundaries; boundaries are for location reference only.`;
}
function paint() {
  const s = state.scene = compose(input(), options());
  const c = $('preview');
  applyZoom();
  c.classList.remove('reveal'); void c.offsetWidth; c.classList.add('reveal');
  $('caption').textContent = journalCaption(s);
  const i = s.info, b = i.bbox.map(v => v.toFixed(5));
  $('info').textContent = `${L('পাওয়া গেছে', 'Detected')}: ${i.parents ? i.parents + ', ' : ''}${i.country}. ${L('আয়তন', 'Area')} ${i.area.toFixed(2)} km² (${L('সরলীকৃত সীমানা থেকে হিসাব', 'from simplified boundaries')}). Latitude ${b[1]} – ${b[3]}°, longitude ${b[0]} – ${b[2]}°.`;
  sizeNote();
  if (i.hiddenLabels) status(L(`${i.hiddenLabels}টা label-এর জায়গা হয়নি। লেখার সাইজ কমান বা বড় layout নিন।`, `${i.hiddenLabels} sample label(s) did not fit. Reduce the text size or use a larger layout.`), true);
  if (/[^\u0000-\u024f\u2000-\u206f°′″]/.test(options().name + $('title').value + $('points').value))
    status(L('ম্যাপের লেখায় English ব্যবহার করুন। PDF-এ বাংলা অক্ষর আসবে না।', 'Use English for map text. Bangla letters do not appear in PDF.'), true);
}
function applyZoom() {
  const s = state.scene; if (!s) return;
  const box = document.querySelector('.preview'), avail = box.clientWidth - 24;
  /* desktop-এ toolbar সহ পুরো map screen-এ ধরে */
  const wide = window.matchMedia('(min-width: 901px)').matches;
  const room = wide ? Math.max(260, window.innerHeight - $('downloads').offsetHeight - 120) : window.innerHeight * 0.75;
  box.style.maxHeight = wide ? room + 24 + 'px' : '';
  const fit = Math.min(avail, s.w * 5, room * s.w / s.h);
  const c = $('preview'), css = Math.max(120, fit) * state.zoom;
  c.style.width = css + 'px';
  /* screen-এর আসল pixel অনুযায়ী আঁকা, যাতে preview ঝাপসা না হয় (memory limit সহ) */
  const k = Math.min(css * Math.max(window.devicePixelRatio || 1, 2) / s.w, 4096 / Math.max(s.w, s.h));
  const w = Math.round(s.w * k), h = Math.round(s.h * k);
  if (c.drawn === s && c.width === w && c.height === h) return;
  c.width = w; c.height = h; c.drawn = s;
  window.Export.draw(c.getContext('2d'), s, k);
}
$('zIn').onclick = () => { state.zoom = Math.min(4, state.zoom * 1.35); applyZoom(); };
$('zOut').onclick = () => { state.zoom = Math.max(0.5, state.zoom / 1.35); applyZoom(); };
$('zFit').onclick = () => { state.zoom = 1; applyZoom(); };
window.addEventListener('resize', applyZoom);
function sizeNote() {
  const s = state.scene; if (!s) return;
  const d = +$('dpi').value;
  $('size').textContent = `${s.w.toFixed(0)} × ${s.h.toFixed(0)} mm = ${Math.round(s.w / 25.4 * d)} × ${Math.round(s.h / 25.4 * d)} px`;
}
const designs = () => DESIGNS.filter(d => d.n === state.panels);
function setDesign(d) {
  state.design = d.id;
  $('layout').value = d.layout; $('width').value = LAYOUTS[d.layout].width;
  [...$('gallery').children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.id === d.id));
}
/* draw every ready-made design; recommend the one where the study area is largest on the page */
function thumbs(keep) {
  const g = $('gallery'); g.textContent = '';
  let best, bestScore = -1;
  for (const d of designs()) {
    const s = compose(input(), options(designOptions(d)));
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'card thumb'; btn.dataset.id = d.id;
    const c = document.createElement('canvas'), k = 300 / Math.max(s.w, s.h);
    c.width = Math.round(s.w * k); c.height = Math.round(s.h * k); window.Export.draw(c.getContext('2d'), s, k);
    const label = document.createElement('span'); label.textContent = d.name;
    btn.style.animationDelay = g.children.length * 60 + 'ms';
    btn.append(c, label); btn.onclick = () => { setDesign(d); guard(paint); save_(); }; g.append(btn);
    const score = s.info.fill * (LAYOUTS[d.layout].width === 180 ? 1 : 0.85);
    if (score > bestScore) { bestScore = score; best = d; }
  }
  const b = g.querySelector(`[data-id="${best.id}"]`), em = document.createElement('em'); em.textContent = '★ Best'; b.append(em);
  const sel = designs().find(d => d.id === state.design);
  if (keep && sel) g.querySelector(`[data-id="${sel.id}"]`).setAttribute('aria-pressed', true);
  else setDesign(best);
}
let busy = 0;
async function render(full) {
  const has = !!currentAoi();
  $('empty').hidden = has; $('result').hidden = !has; $('jump').hidden = !has;
  if (!has) { state.scene = null; return; }
  const mine = ++busy;
  document.body.classList.add('busy');
  await ready;
  await new Promise(r => setTimeout(r, 30));   /* let the progress bar appear */
  if (mine !== busy) return;
  guard(() => { if (full) thumbs(full === 'keep'); paint(); });
  document.body.classList.remove('busy');
}
function changed() {
  state.input = null; chips(); drawPicker();
  const aoi = currentAoi();
  $('name').value = !aoi ? '' : state.village && state.village.aoi ? state.village.name : state.file ? state.file.n : localAoi() ? aoi.n : autoName();
  status(aoi ? L(`ম্যাপ তৈরি: ${$('name').value} (${G.areaKm2(aoi).toFixed(2)} km²)`, `Loaded: ${$('name').value} (${G.areaKm2(aoi).toFixed(2)} km²)`) : '');
  state.design = null; state.zoom = 1; save_(); return render(true);
}

/* ---------- panels and fine-tune ---------- */
function setPanels(n) {
  state.panels = n; state.design = null;
  $$('#panels button').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
  $('pairRow').hidden = n !== 2 || !!(state.multi && state.picks.length === 1 && state.picks[0].id === state.multi.id);
  $('context').checked = n === 1;
  const sel = $('layout'); sel.textContent = '';
  Object.entries(LAYOUTS).filter(([, v]) => v.n === n).forEach(([k, v]) => sel.add(new Option(v.label.slice(3), k)));
  setDesign(designs()[0]); state.design = null;
}
$$('#panels button').forEach(b => b.onclick = () => { status(''); setPanels(+b.dataset.n); state.input = null; save_(); render(true); });
Object.entries(THEMES).forEach(([k, v]) => {
  $('theme').add(new Option(v.label, k));
  const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.dataset.theme = k;
  const dots = document.createElement('i'); dots.style.background = `linear-gradient(90deg, ${v.aoi} 0 34%, ${v.dist} 34% 67%, ${v.box} 67%)`;
  b.append(dots, v.label); $('swatches').append(b);
  b.onclick = () => { $('theme').value = k; state.colors = {}; syncColors(); refresh('keep'); };
});
function syncColors() { $$('.swatch').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === $('theme').value)); const t = THEMES[$('theme').value]; if (t) for (const [id, k] of Object.entries(COLOR)) $(id).value = state.colors[k] || t[k]; }
let timer;
function refresh(full) { clearTimeout(timer); timer = setTimeout(() => { save_(); render(full); }, 350); }
for (const id of ['name', 'title', 'extraName', 'unitWord', 'fontPt', 'coordPt']) $(id).addEventListener('input', () => refresh('keep'));
for (const id of ['font', 'haloColor', 'haloW', 'arrow', 'decimal', 'order', 'pair', ...CHECKS]) $(id).addEventListener('change', () => refresh('keep'));
for (const id of ['points', 'pointsName', 'ptShape', 'ptColor', 'ptSize', 'ptFont', 'ptBox']) $(id).addEventListener('input', () => { state.input = null; status(''); refresh('keep'); });
$('layout').onchange = $('width').onchange = () => refresh();
for (const [id, k] of Object.entries(COLOR)) $(id).oninput = e => { state.colors[k] = e.target.value; refresh('keep'); };
$('layout').addEventListener('change', () => { const d = designs().find(x => x.layout === $('layout').value); if (d) { setDesign(d); } });
$('dpi').onchange = () => { sizeNote(); save_(); };

/* ---------- tabs and files ---------- */
$$('.tabs button').forEach(b => b.onclick = () => {
  $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  $$('.tab').forEach(t => t.hidden = t.id !== 'tab-' + b.dataset.tab);
  if (b.dataset.tab === 'village') drawPicker();
});
async function load(files) {
  if (!files.length) return;
  status(L('ফাইল পড়া হচ্ছে...', 'Reading file...'));
  try {
    const r = await G.readFiles(files);
    state.file = r.feature; state.multi = null; state.village = null; state.picks = []; state.pts = []; autoPanels();
    await changed(); if (r.warnings.length) status(r.warnings.join(' '), true);
  } catch (e) { status(e.message, true); }
}
$('file').onchange = e => { load([...e.target.files]); e.target.value = ''; };
const drop = $('drop');
['dragover', 'dragenter'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', e => { e.preventDefault(); load([...e.dataTransfer.files]); });
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => e.preventDefault()));
for (const id of ['extra', 'custom']) $(id).onchange = async e => {
  try {
    if (!e.target.files.length) state[id] = null;
    else {
      const r = await G.readFiles([...e.target.files]);
      if (id === 'custom' && !r.units) throw new Error('No units found in that layer. Use a polygon shapefile.');
      state[id] = id === 'extra' ? r.feature : r.units;
    }
    state.input = null; await render('keep');
  } catch (err) { status(err.message, true); }
};

/* ---------- village ---------- */
let pickView = null;
function pickHint() {
  const m = $('vMode').value;
  $('pickHint').textContent = !state.picks.length ? L('আগে “Manual” ট্যাব থেকে উপজেলা যোগ করলে এখানে ম্যাপ আসবে।', 'Add an upazila first to get a map here.')
    : m === 'draw' ? L(`গ্রামের চারপাশে পরপর ট্যাপ করুন (অন্তত ৩টা)। এখন ${state.pts.length}টা।`, `Tap around the village (at least 3 points). Now ${state.pts.length}.`)
    : L('ম্যাপে গ্রামের জায়গায় ট্যাপ করুন।', 'Tap the village location on the map.');
}
function drawPicker() {
  const c = $('picker'), base = mergePicks();
  c.hidden = !base; $('drawBtns').hidden = !base || $('vMode').value !== 'draw'; $('radiusRow').hidden = $('vMode').value !== 'circle';
  pickHint(); if (!base) return;
  const k = Math.cos((base.bb[1] + base.bb[3]) / 2 * Math.PI / 180);
  const w = (base.bb[2] - base.bb[0]) * k, h = base.bb[3] - base.bb[1];
  const s = Math.min((c.width - 30) / w, (c.height - 30) / h), ox = (c.width - w * s) / 2, oy = (c.height - h * s) / 2;
  const xy = (lon, lat) => [ox + (lon - base.bb[0]) * k * s, oy + (base.bb[3] - lat) * s];
  pickView = { inv: (x, y) => [base.bb[0] + (x - ox) / s / k, base.bb[3] - (y - oy) / s] };
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const shape = (f, fill, stroke, lw) => { g.beginPath(); f.rings.forEach(r => { r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...xy(p[0], p[1]))); g.closePath(); }); if (fill) { g.fillStyle = fill; g.fill('evenodd'); } g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); };
  state.picks.forEach(a => shape(a.f, '#dff3ef', '#0f766e', 2));
  state.picks.filter(a => a.type === 'Upazila').forEach(p => areas.filter(a => a.type === 'Union' && a.u === p.n && a.d === p.d).forEach(a => {
    shape(a.f, null, '#8bb8ae', 1);
    const [x, y] = xy((a.f.bb[0] + a.f.bb[2]) / 2, (a.f.bb[1] + a.f.bb[3]) / 2); g.fillStyle = '#33524c'; g.font = '14px sans-serif'; g.textAlign = 'center'; g.fillText(a.n, x, y);
  }));
  g.fillStyle = '#d6336c'; g.strokeStyle = '#d6336c'; g.lineWidth = 3;
  if (state.pts.length > 1) { g.beginPath(); state.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...xy(p[0], p[1]))); if (state.pts.length > 2 && $('vMode').value === 'draw') g.closePath(); g.stroke(); }
  state.pts.forEach(p => { g.beginPath(); g.arc(...xy(p[0], p[1]), 7, 0, 7); g.fill(); });
}
$('picker').onclick = e => {
  const c = $('picker'), r = c.getBoundingClientRect();
  const p = pickView.inv((e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height);
  if ($('vMode').value === 'draw') state.pts.push(p);
  else { state.pts = [p]; $('vLatLon').value = p[1].toFixed(5) + ', ' + p[0].toFixed(5); }
  drawPicker();
};
$('undo').onclick = () => { state.pts.pop(); drawPicker(); };
$('clearPts').onclick = () => { state.pts = []; drawPicker(); };
$('vMode').onchange = () => { state.pts = []; drawPicker(); };
function latLon() {
  const m = $('vLatLon').value.split(/[,\s]+/).filter(Boolean).map(Number);
  return m.length === 2 && Math.abs(m[0]) <= 90 && Math.abs(m[1]) <= 180 ? [m[1], m[0]] : null;
}
function circle(c, km) {
  const r = [];
  for (let i = 0; i <= 72; i++) { const a = -i / 72 * 2 * Math.PI; r.push([c[0] + km / (111.32 * Math.cos(c[1] * Math.PI / 180)) * Math.cos(a), c[1] + km / 110.57 * Math.sin(a)]); }
  return r;
}
$('vApply').onclick = () => {
  const name = $('vName').value.trim(), mode = $('vMode').value;
  if (!name) return status(L('গ্রামের নাম লিখুন।', 'Type the village name.'), true);
  let v;
  if (mode === 'draw') {
    if (state.pts.length < 3) return status(L('ম্যাপে অন্তত ৩টা পয়েন্টে ট্যাপ করুন।', 'Tap at least 3 points on the map.'), true);
    v = { name, aoi: G.feature(name, [state.pts.concat([state.pts[0]])]) };
  } else {
    const p = latLon() || state.pts[0];
    if (!p) return status(L('ম্যাপে ট্যাপ করুন, অথবা latitude, longitude লিখুন।', 'Tap the map or type latitude, longitude.'), true);
    if (mode === 'point') {
      if (!state.picks.length) return status(L('আগে উপজেলা যোগ করুন, অথবা “আনুমানিক বৃত্ত” বেছে নিন।', 'Add an upazila first, or choose the circle option.'), true);
      if (!state.picks.some(a => G.inside(a.f, p[0], p[1]))) return status(L('পয়েন্টটা বাছাই করা এলাকার বাইরে পড়েছে।', 'That point is outside the selected area.'), true);
      v = { name, point: p };
    } else {
      const km = Math.min(20, Math.max(0.1, +$('radius').value || 1));
      v = { name, aoi: G.feature(name, [circle(p, km)]), point: null };
    }
  }
  state.village = v; state.multi = null; state.file = null; autoPanels();
  changed();
};
$('osm').onclick = async () => {
  const q = $('vName').value.trim(), ul = $('osmHits');
  if (!q) return status(L('আগে গ্রামের নাম লিখুন।', 'Type the village name first.'), true);
  ul.textContent = L('খোঁজা হচ্ছে...', 'Searching...'); $('osm').disabled = true;
  try {
    const near = [q, state.picks[0] && state.picks[0].d].filter(Boolean).join(', ');
    const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=bd&limit=6&q=' + encodeURIComponent(near));
    if (!res.ok) throw new Error();
    const list = await res.json(); ul.textContent = '';
    if (!list.length) ul.textContent = L('OpenStreetMap-এ পাওয়া যায়নি। ম্যাপে ট্যাপ করে বা latitude, longitude দিয়ে দেখান।', 'Not found on OpenStreetMap. Tap the map or type coordinates.');
    list.forEach(r => {
      const li = document.createElement('li'); li.textContent = r.display_name;
      li.onclick = () => {
        $('vLatLon').value = (+r.lat).toFixed(5) + ', ' + (+r.lon).toFixed(5);
        if ($('vMode').value === 'draw') $('vMode').value = 'point';
        if ($('vMode').value === 'point' && !state.picks.length) $('vMode').value = 'circle';
        state.pts = [[+r.lon, +r.lat]]; ul.textContent = ''; drawPicker();
      };
      ul.append(li);
    });
  } catch (_) { ul.textContent = L('অনলাইন সার্চ করা গেল না (ইন্টারনেট লাগবে)। ম্যাপে ট্যাপ করে দেখান।', 'Online search failed (internet needed). Tap the map instead.'); }
  $('osm').disabled = false;
};

/* ---------- downloads ---------- */
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$$('[data-fmt]').forEach(btn => btn.onclick = async () => {
  const fmt = btn.dataset.fmt, dpi = +$('dpi').value;
  const stem = ($('name').value.trim() || 'study_area').replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').slice(0, 60) + '_map';
  const label = btn.textContent; btn.disabled = true; btn.textContent = '...';
  await new Promise(r => setTimeout(r, 30));
  try {
    paint();
    const s = state.scene, E = window.Export;
    if (fmt === 'png') download(await E.png(s, dpi), `${stem}_${dpi}dpi.png`);
    else if (fmt === 'jpg') {
      const blob = await new Promise(r => E.raster(s, dpi).toBlob(r, 'image/jpeg', 0.95));
      if (!blob) throw new Error('JPG failed. Use a lower DPI.');
      const u = new Uint8Array(await blob.arrayBuffer());
      if (u[6] === 74 && u[7] === 70) { u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; }
      download(new Blob([u], { type: 'image/jpeg' }), `${stem}_${dpi}dpi.jpg`);
    } else if (fmt === 'tiff') download(await E.tiff(s, dpi), `${stem}_${dpi}dpi.tif`);
    else if (fmt === 'pdf') download(await E.pdf(s), stem + '.pdf');
    else if (fmt === 'svg') download(new Blob([E.svg(s)], { type: 'image/svg+xml' }), stem + '.svg');
    else {
      const aoi = input().aoi;
      const features = (aoi.parts || [aoi]).map(p => ({ type: 'Feature', properties: { name: p.n }, geometry: { type: 'Polygon', coordinates: p.rings } }));
      download(new Blob([JSON.stringify({ type: 'FeatureCollection', features })], { type: 'application/geo+json' }), stem + '.geojson');
    }
  } catch (e) { alert(e.message); }
  btn.disabled = false; btn.textContent = label;
});
$('copy').onclick = () => {
  const done = () => { $('copy').textContent = 'Copied ✓'; setTimeout(() => $('copy').textContent = 'Copy caption', 1500); };
  const fallback = () => { const r = document.createRange(); r.selectNodeContents($('caption')); getSelection().removeAllRanges(); getSelection().addRange(r); if (document.execCommand('copy')) done(); };
  navigator.clipboard ? navigator.clipboard.writeText($('caption').textContent).then(done, fallback) : fallback();
};

/* ---------- remember the work on this device ---------- */
function save_() {
  store.set('work3', { picks: state.picks.map(a => a.id), village: state.village && { name: state.village.name, point: state.village.point, rings: state.village.aoi && state.village.aoi.rings },
    multi: state.multi, panels: state.panels, design: state.design, layout: $('layout').value, theme: $('theme').value, colors: state.colors,
    fields: Object.fromEntries(FIELDS.map(id => [id, $(id).value])), checks: Object.fromEntries(CHECKS.map(id => [id, $(id).checked])), name: $('name').value });
}
function restore() {
  const w = store.get('work3');
  $('theme').value = 'journal';
  state.multi = (w && w.multi) || null;
  state.picks = ((w && w.picks) || []).map(id => byId.get(id)).filter(Boolean);
  setPanels(w && [1, 2, 3].includes(w.panels) ? w.panels : 3);
  if (!w) return;
  try {
    for (const [id, v] of Object.entries(w.fields || {})) if ($(id)) $(id).value = v;
    for (const [id, v] of Object.entries(w.checks || {})) if ($(id)) $(id).checked = v;
    state.picks = (w.picks || []).map(id => byId.get(id)).filter(Boolean);
    if (w.village) state.village = { name: w.village.name, point: w.village.point, aoi: w.village.rings && G.feature(w.village.name, w.village.rings) };
    chips(); fillCustom();
    if (!currentAoi()) return;
    if (w.design) { state.design = w.design; $('layout').value = w.layout; if (THEMES[w.theme]) $('theme').value = w.theme; state.colors = w.colors || {}; syncColors(); }
    $('name').value = w.name;
    render(state.design ? 'keep' : true);
  } catch (e) { console.error(e); state.picks = []; state.village = null; chips(); }
}
$('reset').onclick = () => { if (!confirm(document.documentElement.lang === 'en' ? 'Clear everything and start over?' : 'সব মুছে নতুন করে শুরু করবেন?')) return; try { localStorage.removeItem('studymap.work3'); } catch (_) { /* ignore */ } location.reload(); };

/* ---------- Custom tab: choose the place and what every panel shows ---------- */
const divCache = new Map();
function divisionOf(dist) {
  if (!divCache.has(dist.id)) {
    const p = interiorPoints(dist.f);
    let best = null, score = 0;
    for (const d of divisions) { const n = p.filter(q => G.inside(d.f, q[0], q[1])).length; if (n > score) { best = d; score = n; } }
    divCache.set(dist.id, best);
  }
  return divCache.get(dist.id);
}
/* the chosen chain: division, district, upazila */
function chainOf(a) {
  if (!a) return {};
  if (a.type === 'Division') return { division: a };
  const district = a.type === 'District' ? a : areas.find(x => x.type === 'District' && x.n === a.d);
  const c = { division: district && divisionOf(district), district, upazila: a === district ? null : a };
  /* gram and mouza boundaries the person added to this upazila */
  if (c.upazila && state.multi && state.multi.id === a.id) LOCAL.forEach(k => {
    const s = (state.multi.local || {})[k];
    if (s) c[k] = { n: s.name, type: k, f: G.feature(s.name, s.rings) };
  });
  return c;
}
const levelsOf = c => ['gram', 'mouza', 'upazila', 'district', 'division'].filter(k => c[k]).concat('country');
/* the finest added boundary that is switched on becomes the study area */
function localAoi() {
  const m = state.multi;
  if (!m || !m.local || state.file || state.village || state.picks.length !== 1 || state.picks[0].id !== m.id) return null;
  const on = chosenLevels(state.panels), k = LOCAL.find(l => on.includes(l) && m.local[l]);
  return k ? G.feature(m.local[k].name, m.local[k].rings) : null;
}
/* exactly n different levels: keep the person's choices, fill the gaps */
function chosenLevels(n) {
  const all = levelsOf(chainOf(byId.get(state.multi.id)));
  const out = [];
  state.multi.levels.concat(all.filter(l => !LOCAL.includes(l)), all).forEach(l => { if (out.length < n && all.includes(l) && !out.includes(l)) out.push(l); });
  return out;
}
function multiPanels() {
  const m = state.multi;
  if (!m || state.file || (state.village && state.village.aoi) || state.picks.length !== 1 || state.picks[0].id !== m.id) return null;
  const c = chainOf(state.picks[0]), levels = chosenLevels(state.panels);
  const target = LOCAL.find(l => levels.includes(l)) || levelsOf(c).find(l => !LOCAL.includes(l));
  if (levels.length !== state.panels) return null;
  const title = l => l === 'country' ? 'Bangladesh' : /(Villages|Mouzas)$/.test(c[l].n) ? c[l].n : c[l].n + ' ' + (l === 'upazila' ? c[l].type : l === 'gram' ? 'Village' : l[0].toUpperCase() + l.slice(1));
  const over = m.over || {}, other = l => over[l] && byId.get(over[l]);
  return levels.map(level => {
    const out = { level, rank: RANK[level], label: title(level), detail: level === target };
    if (out.detail) return out;
    /* the closer level shown on another panel, or else the study area itself */
    const next = levels.filter(l => RANK[l] > RANK[level]).sort((p, q) => RANK[p] - RANK[q])[0] || target;
    const z = other(next), shown = z ? z.f : c[next].f;
    out.next = shown;
    if (next !== target) out.mark = { f: shown, label: z ? z.n + ' ' + z.type : title(next) };
    if (level === 'country') out.subs = divisions.map(d => d.f);
    else if (LOCAL.includes(level)) { out.f = c[level].f; out.peers = [c.upazila.f]; out.subs = []; }
    else if (level === 'upazila') {
      const u = c.upazila;
      out.f = u.f;
      out.peers = areas.filter(a => a !== u && (a.type === 'Upazila' || a.type === 'Thana') && a.d === u.d).map(a => a.f);
      out.subs = areas.filter(a => a.type === 'Union' && a.u === u.n && a.d === u.d).map(a => Object.assign({}, a.f, { n: a.n }));
    } else {
      out.f = c[level].f;
      out.peers = (level === 'division' ? divisions : areas.filter(a => a.type === 'District')).filter(a => a !== c[level]).map(a => a.f);
      out.subs = areas.filter(a => level === 'division' ? a.type === 'District' && divisionOf(a) === c.division : (a.type === 'Upazila' || a.type === 'Thana') && a.d === c.district.n)
        .map(a => Object.assign({}, a.f, { n: a.n }));
    }
    const y = other(level);
    if (y) {
      out.f = y.f; out.label = y.n + ' ' + y.type;
      out.peers = areas.filter(q => q !== y && (y.type === 'District' ? q.type === 'District' : (q.type === 'Upazila' || q.type === 'Thana') && q.d === y.d)).map(q => q.f);
      out.subs = areas.filter(q => y.type === 'District' ? (q.type === 'Upazila' || q.type === 'Thana') && q.d === y.n : q.type === 'Union' && q.u === y.n && q.d === y.d)
        .map(q => Object.assign({}, q.f, { n: q.n }));
    }
    if (level !== 'country' && !covers(out.f, out.next)) { out.next = null; delete out.mark; }
    return out;
  });
}

const LEVEL_NAME = { gram: ['গ্রাম', 'Village'], mouza: ['মৌজা', 'Mouza'], upazila: ['উপজেলা', 'Upazila / Thana'], district: ['জেলা', 'District'], division: ['বিভাগ', 'Division'], country: ['বাংলাদেশ', 'Bangladesh'] };
function fillSelects(c) {
  options_($('cuDiv'), divisions, '—');
  options_($('cuDist'), areas.filter(a => a.type === 'District' && (!c.division || divisionOf(a) === c.division)), '—');
  options_($('cuUpa'), c.district ? areas.filter(a => (a.type === 'Upazila' || a.type === 'Thana') && a.d === c.district.n) : [], '—');
  $('cuDiv').value = c.division ? c.division.id : ''; $('cuDist').value = c.district ? c.district.id : ''; $('cuUpa').value = c.upazila ? c.upazila.id : '';
}
/* ---- the controls ---- */
let cuKind = null, cuWant = state.panels || 3;
/* Panel ১-এর box-এর ভেতরে থাকে জায়গা বাছার অংশ */
const cuPlace = $('cuPlace'), cuHome = $('cuHome');
function panelBox(i) {
  const li = document.createElement('li'), head = document.createElement('b');
  head.className = 'cu-no';
  head.textContent = L(`প্যানেল ${'১২৩'[i]} (${'abc'[i]})`, `Panel ${i + 1} (${'abc'[i]})`);
  li.append(head); return li;
}
function fillCustom() {
  cuHome.append(cuPlace);
  const on = state.multi && state.multi.from !== 'manual' && state.picks.length === 1 && state.picks[0].id === state.multi.id && !state.file && !state.village;
  const c = on ? chainOf(state.picks[0]) : {};
  fillSelects(c);
  $('cuMore').hidden = !on;
  if (on) cuWant = state.multi.want || state.panels;
  const shown = on ? state.panels : cuWant;
  const all = on ? levelsOf(c) : [];
  const count = $('cuCount'); count.textContent = '';
  [1, 2, 3].forEach(n => {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = L(`${'১২৩'[n - 1]}টা প্যানেল`, `${n} panel${n > 1 ? 's' : ''}`);
    b.setAttribute('aria-pressed', n === shown); b.disabled = on && n > all.length;
    b.onclick = () => {
      if (n === shown) return;
      cuWant = n;
      if (!on) { setPanels(n); return fillCustom(); }
      state.multi.want = n; state.multi.levels = state.multi.levels.slice(0, n); applyLevels(chosenLevels(n));
    };
    count.append(b);
  });
  if (!on) {
    cuKind = null;
    const rows = $('cuRows'); rows.textContent = '';
    for (let i = 0; i < cuWant; i++) {
      const li = panelBox(i);
      if (!i) li.append(cuPlace);
      else {
        const p = document.createElement('p'); p.className = 'hint';
        p.textContent = L('আগে প্যানেল ১-এ জায়গা বাছুন।', 'First choose the place in Panel 1.');
        li.append(p);
      }
      rows.append(li);
    }
    return;
  }
  const levels = chosenLevels(state.panels);
  const rows = $('cuRows'); rows.textContent = '';
  const target = LOCAL.find(l => levels.includes(l)) || all.find(l => !LOCAL.includes(l));
  levels.forEach((level, i) => {
    const li = panelBox(i), head = li.firstChild, sel = document.createElement('select');
    if (!i) li.append(cuPlace);
    const y = level !== target && byId.get((state.multi.over || {})[level]);
    ['country', 'division', 'district', 'upazila', 'mouza', 'gram'].forEach(l => {
      const local = LOCAL.includes(l);
      if (local ? !c.upazila : !all.includes(l)) return;
      const j = levels.indexOf(l);
      const place = l === level && y ? y.n : l === 'country' ? '' : c[l] ? c[l].n : L('নাম বাছুন…', 'pick names…');
      sel.add(new Option(L(...LEVEL_NAME[l]) + (place ? ': ' + place : '') + (j >= 0 && j !== i ? ` ⇄ (${'abc'[j]})` : ''), l, false, l === level));
    });
    const what = document.createElement('span'); what.className = 'cu-what'; what.textContent = L('এই প্যানেলে কী থাকবে', 'This panel shows');
    sel.setAttribute('aria-label', head.textContent + ': ' + what.textContent);
    sel.onchange = () => {
      const v = sel.value;
      if (LOCAL.includes(v) && !c[v]) { cuPut = i; sel.value = level; return openEditor(v); }
      const next = levels.slice(), j = next.indexOf(v);
      if (j >= 0) next[j] = level;
      next[i] = v; applyLevels(next);
    };
    li.append(what, sel);
    const add = (text, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = fn; li.append(b);
    };
    if (level !== target && ['division', 'district', 'upazila'].includes(level)) add(L('🔍 অন্য জায়গা বাছুন', '🔍 Choose another place'), () => openPlace(level));
    if (y) add(L('↺ আগের জায়গা', '↺ Original place'), () => setPlace(level));
    if (LOCAL.includes(level)) add(L('✎ নাম বদলান', '✎ Change names'), () => { cuPut = i; openEditor(level); });
    rows.append(li);
  });
  $('cuUndo').disabled = !cuPast.length;
  $('cuAlt').hidden = true;
  if (cuKind) renderEditor(); else $('cuEdit').hidden = true;
}
/* switch to this list of panels and redraw */
function applyLevels(levels) {
  const m = state.multi, before = localAoi();
  remember();
  m.levels = levels; m.want = levels.length;
  if (state.panels !== levels.length) setPanels(levels.length);
  $('pair').value = 'b';
  const after = localAoi();
  if ((before && before.n) !== (after && after.n)) { $('name').value = after ? after.n : autoName(); state.zoom = 1; }
  state.input = null; save_(); fillCustom(); render(true);
}
/* a fourth map replaces the last one; the new map goes in by scale, small places first */
function addLevel(l) {
  const next = chosenLevels(state.panels).filter(x => x !== l);
  const dropped = next.length >= 3 ? next.pop() : null;
  const at = next.findIndex(x => RANK[x] < RANK[l]);
  next.splice(at < 0 ? next.length : at, 0, l);
  applyLevels(next);
  if (dropped) status(L(`সর্বোচ্চ ৩টা প্যানেল, তাই “${LEVEL_NAME[dropped][0]}” বন্ধ হলো।`, `Up to 3 panels, so “${LEVEL_NAME[dropped][1]}” was turned off.`));
}
/* ---- pick villages / mouzas from the BBS 2022 files in data/vill and data/mauza ---- */
const cuCache = {};
let cuRows = [], cuChosen = new Set(), cuState = '';
const rowKey = r => r.slice(0, 4).join('|');
const decodeRing = d => { let x = 0, y = 0; const out = []; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; out.push([x / 1e5, y / 1e5]); } return out; };
function inRings(p, rings) {
  let inside = false;
  rings.forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  } });
  return inside;
}
/* matched by position, because upazila spellings differ between the two sources */
function rowsInside(all, base) {
  const hit = all.map(r => { const g = decodeRing(r[4][0][0]); return inRings([g.reduce((s, p) => s + p[0], 0) / g.length, g.reduce((s, p) => s + p[1], 0) / g.length], base.rings); });
  const total = {}, inside = {};
  all.forEach((r, i) => { total[r[0]] = (total[r[0]] || 0) + 1; if (hit[i]) inside[r[0]] = (inside[r[0]] || 0) + 1; });
  const whole = all.filter(r => (inside[r[0]] || 0) > total[r[0]] / 2);
  return whole.length ? whole : all.filter((r, i) => hit[i]);
}
async function openEditor(kind) {
  const s = (state.multi.local || {})[kind], c = chainOf(state.picks[0]), id = state.multi.id;
  cuKind = kind; cuRows = []; cuState = 'load'; cuChosen = new Set((s && s.keys) || []);
  $('cuQ').value = ''; $('cuUnion').length = 0; renderEditor(); $('cuEdit').scrollIntoView({ block: 'nearest' });
  const district = c.district.n === 'Chapai Nawabganj' ? 'Chapainababganj' : c.district.n;
  const url = 'data/' + (kind === 'gram' ? 'vill' : 'mauza') + '/' + encodeURIComponent(district) + '.json';
  try {
    if (!cuCache[url]) { const res = await fetch(url); if (!res.ok) throw new Error(res.status); cuCache[url] = await res.json(); }
    if (cuKind !== kind || !state.multi || state.multi.id !== id) return;
    cuRows = rowsInside(cuCache[url], c.upazila.f); cuState = '';
    $('cuUnion').length = 0;
    $('cuUnion').add(new Option(L('সব', 'All'), ''));
    [...new Set(cuRows.map(r => r[1]))].sort().forEach(u => $('cuUnion').add(new Option(u || '-', '=' + u)));
  } catch (_) { if (cuKind === kind) cuState = 'error'; }
  if (cuKind === kind) renderEditor();
}
let cuPut = null;
function closeEditor() { cuKind = null; cuPut = null; fillCustom(); }
function renderEditor() {
  const name = LEVEL_NAME[cuKind], list = $('cuList'), q = $('cuQ').value.trim().toLowerCase(), u = $('cuUnion').value;
  $('cuEdit').hidden = false;
  $('cuTitle').textContent = L(`${name[0]} খুঁজে বাছুন`, `Find and pick ${name[1].toLowerCase()}s`);
  $('cuDel').hidden = !(state.multi.local || {})[cuKind];
  if ($('cuUnion').options.length) $('cuUnion').options[0].text = L('সব', 'All');
  const found = cuRows.filter(r => (!u || r[1] === u.slice(1)) && r[2].toLowerCase().includes(q))
    .sort((x, y) => cuChosen.has(rowKey(y)) - cuChosen.has(rowKey(x)) || x[2].localeCompare(y[2]));
  list.textContent = '';
  found.slice(0, 150).forEach(r => {
    const row = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span');
    box.type = 'checkbox'; box.checked = cuChosen.has(rowKey(r));
    box.onchange = () => { cuChosen[box.checked ? 'add' : 'delete'](rowKey(r)); cuMessage(found.length); };
    text.textContent = r[2] + (u ? '' : ' · ' + r[1]);
    row.append(box, text); list.append(row);
  });
  cuMessage(found.length);
}
function cuMessage(n) {
  $('cuMsg').textContent = cuState === 'load' ? L('লোড হচ্ছে…', 'Loading…')
    : cuState === 'error' ? L('ডাটা লোড হয়নি। আবার চেষ্টা করুন।', 'The data did not load. Please try again.')
    : !n ? L('কোনো নাম পাওয়া যায়নি।', 'No names found.')
    : L(`${cuChosen.size}টা বাছাই করা`, `${cuChosen.size} selected`) + (n > 150 ? L(' · আরও দেখতে নাম লিখে খুঁজুন', ' · search by name to see more') : '');
}
$('cuUnion').onchange = $('cuQ').oninput = renderEditor;
$('cuCancel').onclick = closeEditor;
$('cuSave').onclick = () => {
  const kind = cuKind, picked = cuRows.filter(r => cuChosen.has(rowKey(r)));
  if (!picked.length) { $('cuMsg').textContent = L('আগে অন্তত একটা নামে টিক দিন।', 'Tick at least one name first.'); return; }
  const name = picked.length === 1 ? picked[0][2].replace(/ \(.*\)$/, '') : picked.length + (kind === 'gram' ? ' Villages' : ' Mouzas');
  const rings = [];
  picked.forEach(r => r[4].forEach(poly => poly.forEach(d => rings.push(decodeRing(d)))));
  remember();
  state.multi.local = Object.assign({}, state.multi.local, { [kind]: { name, rings, keys: picked.map(rowKey) } });
  cuKind = null;
  if (chosenLevels(state.panels).includes(kind)) {
    state.input = null; if (localAoi()) $('name').value = localAoi().n;
    save_(); fillCustom(); render(true);
  } else if (cuPut !== null && cuPut < state.panels) {
    const next = chosenLevels(state.panels).slice(); next[cuPut] = kind; applyLevels(next);
  } else addLevel(kind);
  cuPut = null;
};
$('cuDel').onclick = () => {
  const kind = cuKind, levels = [...new Set(chosenLevels(state.panels).map(l => l === kind ? 'upazila' : l))];
  delete state.multi.local[kind];
  cuKind = null;
  applyLevels(levels);
  $('name').value = localAoi() ? localAoi().n : autoName(); save_(); render(true);
};
function pickCustom(a) {
  if (!a) return;
  const old = state.multi && state.multi.from !== 'manual' ? state.multi : null, want = cuWant;
  /* added boundaries belong to one upazila */
  cuPast = [];
  state.multi = { id: a.id, levels: [], want, local: old && old.id === a.id ? old.local : {} };
  const all = levelsOf(chainOf(a)), count = Math.min(want, all.length);
  state.multi.levels = all.slice(0, count); cuKind = null;
  state.picks = [a]; state.file = null; state.village = null; state.pts = [];
  setPanels(count); $('pair').value = 'b';
  changed(); fillCustom();
}
$('cuDiv').onchange = () => pickCustom(byId.get($('cuDiv').value));
$('cuDist').onchange = () => pickCustom(byId.get($('cuDist').value || $('cuDiv').value));
$('cuUpa').onchange = () => pickCustom(byId.get($('cuUpa').value || $('cuDist').value));
/* ---- Studio: undo, templates, another place per panel ---- */
let cuPast = [], cuSlot = null;
function remember() {
  if (!state.multi || state.multi.from === 'manual') return;
  cuPast.push(JSON.stringify({ multi: state.multi, panels: state.panels }));
  if (cuPast.length > 30) cuPast.shift();
}
function redraw() {
  $('name').value = localAoi() ? localAoi().n : autoName();
  state.input = null; save_(); fillCustom(); render(true);
}
$('cuUndo').onclick = () => {
  if (!cuPast.length || !state.multi) return;
  const p = JSON.parse(cuPast.pop());
  state.multi = p.multi; cuKind = null; setPanels(p.panels); redraw();
};
$$('#cuTpl button').forEach(b => b.onclick = () => {
  const c = chainOf(state.picks[0]), want = b.dataset.t.split(',');
  if (want.includes('gram') && !c.gram) { openEditor('gram'); return status(L('আগে গ্রাম বাছুন, তারপর টেমপ্লেটটা আবার চাপুন।', 'Pick a village first, then press the template again.')); }
  const list = want.filter(l => levelsOf(c).includes(l));
  status(''); applyLevels(list); $('pairRow').hidden = true;
});
function openPlace(level) {
  cuSlot = level; $('cuAlt').hidden = false; $('cuAltQ').value = ''; $('cuAltList').textContent = ''; $('cuAlt').scrollIntoView({ block: 'nearest' }); $('cuAltQ').focus();
}
function setPlace(level, id) {
  remember();
  const over = Object.assign({}, state.multi.over);
  if (id) over[level] = id; else delete over[level];
  state.multi.over = over; redraw();
}
$('cuAltQ').oninput = () => {
  const list = $('cuAltList'); list.textContent = '';
  search($('cuAltQ').value).filter(z => z.type !== 'Union').slice(0, 8).forEach(z => {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = z.n + ' · ' + z.type + (z.type === 'District' ? '' : ', ' + z.d);
    b.onclick = () => setPlace(cuSlot, z.id); list.append(b);
  });
};

/* ---- Manual: tick which maps to show ---- */
function manualShow() {
  const box = $('mShow'), m = state.multi;
  box.hidden = !(state.picks.length === 1 && !state.file && !state.village && (!m || m.from === 'manual'));
  if (box.hidden) return;
  const c = chainOf(state.picks[0]), avail = levelsOf(c);
  let on;
  if (m) on = chosenLevels(state.panels);
  else { /* what the standard map shows before anything is ticked */
    const second = state.panels === 2 && $('pair').value === 'c' ? 'country' : avail[1];
    on = [...new Set([avail[0], second, 'country'])].slice(0, state.panels);
  }
  const list = $('mChips'); list.textContent = '';
  ['country', 'division', 'district', 'upazila', 'mouza', 'gram'].filter(l => avail.includes(l)).forEach(l => {
    const b = document.createElement('button'), checked = on.includes(l);
    b.type = 'button'; b.textContent = (checked ? '✓ ' : '') + L(...LEVEL_NAME[l]); b.setAttribute('aria-pressed', checked);
    b.onclick = () => {
      if (checked && on.length === 1) return status(L('অন্তত একটা ম্যাপ রাখতে হবে।', 'Keep at least one map.'));
      let next = checked ? on.filter(x => x !== l) : on.slice(), dropped = null;
      if (!checked) {
        if (next.length >= 3) dropped = next.splice(next[2] === 'country' ? 1 : 2, 1)[0];
        next.push(l); next.sort((x, y) => RANK[y] - RANK[x]);
      }
      if (!state.multi) state.multi = { id: state.picks[0].id, from: 'manual', levels: [], want: state.panels, local: {} };
      status('');
      applyLevels(next); $('pairRow').hidden = true; chips();
      if (dropped) status(L(`সর্বোচ্চ ৩টা, তাই “${LEVEL_NAME[dropped][0]}” বাদ গেল।`, `Up to 3 maps, so “${LEVEL_NAME[dropped][1]}” was removed.`));
    };
    list.append(b);
  });
}
$$('#panels button').forEach(b => b.addEventListener('click', () => setTimeout(chips)));
$('pair').addEventListener('change', () => manualShow());

/* keep the tab in step with changes made elsewhere */
$$('.tabs button').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab === 'custom') fillCustom(); }));
$$('#panels button').forEach(b => b.addEventListener('click', () => { cuWant = +b.dataset.n; if (state.multi) { state.multi.want = cuWant; save_(); } fillCustom(); }));
$('lang').addEventListener('click', () => setTimeout(fillCustom));
fillCustom();

for (const n of ['Savar Upazila', 'Keraniganj Upazila', 'Sundarganj Upazila', 'Sylhet District']) {
  const a = search(n)[0]; if (!a) continue;
  const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => add(a); $('examples').append(b);
}
/* ---------- Bulk Samples and Add Places ---------- */
const points_ = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const clean = s => (s || '').replace(/[\[\],\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  const lineOf = (p, st, flag, name) => `${p.lat.toFixed(6)} ; ${p.lon.toFixed(6)} ; [${st.shape},${st.fill},${clean(st.group)},${flag},${clean(name)}]`;
  const setLines = lines => { $('points').value = lines.join('\n'); $('points').dispatchEvent(new Event('input')); };
  const isPlace = line => { const m = line.match(OWN); return !!m && (!m[4] || m[4] === 'p'); };
  function icon(shape, fill) {
    const v = document.createElementNS(NS, 'svg'), g = document.createElementNS(NS, 'polygon');
    v.setAttribute('viewBox', '-1.7 -1.7 3.4 3.4'); v.setAttribute('aria-hidden', 'true');
    g.setAttribute('points', window.SM_MARKER(shape).join(' ')); g.setAttribute('fill', fill);
    v.append(g); return v;
  }
  function el(tag, props, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }

  /* symbol, colour and legend name picker */
  function picker(host, shape, fill, group) {
    const st = { shape, fill, group };
    const grid = el('div', { className: 'smShapes' }), color = el('input', { type: 'color' }), name = el('input', {});
    const paint = () => [...grid.children].forEach(b => {
      b.classList.toggle('on', b.dataset.v === st.shape);
      b.querySelector('polygon').setAttribute('fill', st.fill);
    });
    for (const o of $('ptShape').options) {
      const b = el('button', { type: 'button', title: o.text.replace(/^\S+\s/, '') }, icon(o.value, st.fill));
      b.dataset.v = o.value; b.onclick = () => { st.shape = o.value; paint(); }; grid.append(b);
    }
    color.oninput = () => { st.fill = color.value; paint(); };
    name.oninput = () => { st.group = name.value; };
    const tc = el('span'), tn = el('span');
    host.append(grid, el('div', { className: 'two' }, el('label', {}, tc, color), el('label', {}, tn, name)));
    st.set = (s, f, g) => { st.shape = s; st.fill = color.value = f; st.group = name.value = g; paint(); };
    st.lang = () => { tc.textContent = L('রং', 'Colour'); tn.textContent = L('Legend-এ নাম', 'Legend name'); };
    st.set(shape, fill, group);
    return st;
  }
  const bulk = picker($('bulkStyle'), 'dot', '#d00000', 'Sampling sites');
  const place = picker($('placeStyle'), 'tent', '#1b7f3b', 'Base camp');

  /* place types: first 8 are always visible */
  const KINDS = [['Base camp', 'tent', '#1b7f3b'], ['Station', 'flag', '#e65100'], ['School', 'star', '#f9a825'], ['Outcrop', 'triangle', '#795548'],
    ['Landmark', 'pin', '#ad1457'], ['Borehole', 'cross', '#111111'], ['Settlement', 'house', '#37474f'], ['Hospital', 'heart', '#d32f2f'],
    ['Water sample', 'drop', '#1565c0'], ['Soil sample', 'square', '#8d5524'], ['Rock sample', 'hexagon', '#5f6368'], ['Sediment sample', 'diamond', '#c77700'],
    ['Tube well', 'tridown', '#00838f'], ['River gauge', 'hourglass', '#283593'], ['Weather station', 'pentagon', '#6a1b9a'], ['Hazard', 'xmark', '#c62828'],
    ['Forest', 'tree', '#2e7d32'], ['Hill / Peak', 'mountain', '#6d4c41'], ['Power station', 'bolt', '#f57f17'], ['Plant sample', 'leaf', '#558b2f'],
    ['Fish / Aquatic', 'fish', '#0277bd'], ['Police / Shelter', 'shield', '#1a237e'], ['Flow direction', 'arrow', '#0d47a1'], ['Air sample', 'octagon', '#00695c'],
    ['Heritage site', 'crown', '#8e24aa'], ['Ghat / Port', 'boat', '#01579b'], ['Industry', 'factory', '#455a64'], ['Bridge', 'bridge', '#4e342e']];
  let kind = KINDS[0][0], all = false;
  function paintKinds() {
    [...$('placeKinds').children].forEach((b, i) => { b.hidden = !all && i >= 8 && KINDS[i][0] !== kind; b.classList.toggle('on', KINDS[i][0] === kind); });
    $('placeMore').textContent = all ? L('কম দেখান', 'Show fewer') : L('আরও', 'More');
    $('placeMore').setAttribute('aria-expanded', all);
  }
  for (const [n, s, f] of KINDS) {
    const b = el('button', { type: 'button' }, icon(s, f), el('span', { textContent: n }));
    b.onclick = () => { kind = n; place.set(s, f, n); paintKinds(); };
    $('placeKinds').append(b);
  }
  $('placeMore').onclick = () => { all = !all; paintKinds(); };

  function say(id, text, err) { $(id).textContent = text; $(id).className = 'smMsg' + (err ? ' err' : ''); }
  const farNote = list => {
    const aoi = currentAoi();
    if (!aoi) return L(' ম্যাপ দেখতে আগে ১ নম্বর ধাপে এলাকা বাছুন।', ' Choose an area in step 1 to see the map.');
    const n = list.filter(p => !isNear(p, aoi)).length;
    return n ? L(` তবে ${n} টা study area থেকে অনেক দূরে, ম্যাপে দেখাবে না।`, ` ${n} are far outside the study area and will not show.`) : '';
  };

  /* CSV or Excel paste; a header row decides the columns, otherwise each line is read as free text */
  function cells(line) {
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const out = ['']; let quoted = false;
    for (const c of line) {
      if (c === '"' && (quoted || !out[out.length - 1].trim())) quoted = !quoted;
      else if (c === sep && !quoted) out.push('');
      else out[out.length - 1] += c;
    }
    return out.map(s => s.trim());
  }
  function readBulk(text) {
    const good = [], bad = [];
    let cols = null, first = true;
    text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).forEach((line, i) => {
      if (!line.replace(/[,;\t"]/g, '').trim()) return;
      if (first) {
        first = false;
        const head = cells(line).map(s => s.toLowerCase());
        const lat = head.findIndex(s => /^(lat|অক্ষাংশ)/.test(s)), lon = head.findIndex(s => /^(lon|lng|দ্রাঘিমা)/.test(s));
        if (lat >= 0 && lon >= 0) {
          let name = head.findIndex((s, k) => k !== lat && k !== lon && /name|নাম|sample|station|site|label|point|\bid\b/.test(s));
          if (name < 0) name = head.findIndex((s, k) => k !== lat && k !== lon);
          cols = { lat, lon, name };
          return;
        }
        if (!/[0-9০-৯]/.test(line)) return;   /* a header without lat/lon words */
      }
      let p;
      if (cols) {
        const c = cells(line);
        p = readPoint(`${c[cols.lat] || ''} ; ${c[cols.lon] || ''}`);
        if (p) p.label = c[cols.name] || '';
      } else p = readPoint(/(^|[,;\t])\s*"/.test(line) ? cells(line).join(' ; ') : line.replace(/\t/g, ' ; '));
      if (p) good.push(p); else bad.push({ n: i + 1, line });
    });
    return { good, bad };
  }
  $('bulkAdd').onclick = () => {
    const { good, bad } = readBulk($('bulkText').value);
    if (!good.length) return say('bulkMsg', bad.length ? L(`${bad.length} টা line-এ ভুল। প্রতি লাইনে নাম, latitude, longitude দিন।`, `${bad.length} line(s) have errors. Use: name, latitude, longitude.`) : L('আগে point paste করুন বা CSV দিন।', 'Paste points or upload a CSV first.'), true);
    const old = pointLines(), st = { shape: bulk.shape, fill: bulk.fill, group: clean(bulk.group) || 'Sampling sites' };
    const flag = $('bulkNames').checked ? 'b1' : 'b0', start = old.filter(l => !isPlace(l)).length;
    $('bulkText').value = bad.map(b => b.line).join('\n');   /* only the wrong lines stay, for fixing */
    setLines(old.concat(good.map((p, i) => lineOf(p, st, flag, p.label || 'S' + (start + i + 1)))));
    const where = bad.slice(0, 5).map(b => b.n).join(', ') + (bad.length > 5 ? '…' : '');
    say('bulkMsg', L(`${good.length} টা point যোগ হলো`, `${good.length} point(s) added`) + (bad.length ? L(`, ${bad.length} টা line-এ ভুল (line ${where})। ভুল লাইনগুলো বাক্সে রাখা আছে।`, `, ${bad.length} line(s) wrong (line ${where}). They are left in the box.`) : L('।', '.')) + farNote(good), bad.length > 0);
  };
  $('bulkFile').onchange = async () => {
    const f = $('bulkFile').files[0];
    if (!f) return;
    try {
      $('bulkText').value = (await f.text()).replace(/^\uFEFF/, '').trim();
      say('bulkMsg', L('File পড়া হয়েছে। এবার “ম্যাপে বসান” চাপুন।', 'File loaded. Now press "Put on map".'));
    } catch (_) { say('bulkMsg', L('File পড়া যায়নি।', 'Could not read the file.'), true); }
    $('bulkFile').value = '';
  };
  $('bulkNames').onchange = () => {
    const flag = $('bulkNames').checked ? 'b1' : 'b0';
    let n = 0;
    setLines(pointLines().map(line => {
      const p = !isPlace(line) && readLine(line);
      if (!p) return line;
      n++;
      return lineOf(p, { shape: p.shape || $('ptShape').value, fill: p.fill || $('ptColor').value, group: p.group || $('pointsName').value }, flag, p.label || 'S' + n);
    }));
  };
  let sure = 0;
  $('bulkClear').onclick = () => {
    if (!sure) { sure = setTimeout(() => { sure = 0; sync(); }, 4000); $('bulkClear').textContent = L('নিশ্চিত? আবার চাপুন', 'Sure? Tap again'); return; }
    clearTimeout(sure); sure = 0; say('bulkMsg', ''); say('oneMsg', ''); setLines(pointLines().filter(isPlace));
  };

  /* one sample typed by hand: same symbol, colour and legend name as the bulk ones */
  $('oneAdd').onclick = () => {
    const lat = $('oneLat').value.trim(), lon = $('oneLon').value.trim();
    const p = lat && lon && readPoint(`${lat} ; ${lon}`);
    if (!p) return say('oneMsg', L('Latitude ও longitude ঠিকমতো দিন, যেমন 23.8103 আর 90.4125', 'Enter a valid latitude and longitude, like 23.8103 and 90.4125'), true);
    const old = pointLines(), samples = old.filter(l => !isPlace(l)), used = new Set(samples.map(l => (readLine(l) || {}).label));
    let n = samples.length + 1;
    while (used.has('S' + n)) n++;
    const name = clean($('oneName').value) || 'S' + n, st = { shape: bulk.shape, fill: bulk.fill, group: clean(bulk.group) || 'Sampling sites' };
    $('oneName').value = $('oneLat').value = $('oneLon').value = '';
    setLines(old.concat(lineOf(p, st, $('bulkNames').checked ? 'b1' : 'b0', name)));
    say('oneMsg', L(`“${name}” যোগ হলো।`, `"${name}" added.`) + farNote([p]));
    $('oneName').focus();
  };
  for (const id of ['oneName', 'oneLat', 'oneLon']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('oneAdd').click(); } });

  $('placeAdd').onclick = () => {
    const p = readPoint($('placeLoc').value);
    if (!p) return say('placeMsg', L('Location এভাবে দিন: 23.81, 90.41', 'Enter the location like: 23.81, 90.41'), true);
    const name = clean($('placeName').value) || kind, st = { shape: place.shape, fill: place.fill, group: clean(place.group) || kind };
    $('placeName').value = $('placeLoc').value = '';
    setLines(pointLines().concat(lineOf(p, st, 'p', name)));
    say('placeMsg', L(`“${name}” যোগ হলো।`, `"${name}" added.`) + farNote([p]));
  };
  for (const id of ['placeName', 'placeLoc']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('placeAdd').click(); } });

  /* count of samples and the short list of places */
  function sync() {
    const lines = pointLines(), n = lines.filter(l => !isPlace(l) && readLine(l)).length;
    $('bulkClear').hidden = !n;
    if (!sure) $('bulkClear').textContent = L(`🗑 সব sample মুছুন (${n})`, `🗑 Remove all samples (${n})`);
    $('placeList').textContent = $('sampleList').textContent = '';
    $('sampleBox').hidden = !n;
    $('sampleSum').textContent = L(`Sample তালিকা (${n})`, `Sample list (${n})`);
    lines.forEach((line, i) => {
      const p = readLine(line);
      if (!p) return;
      const place = isPlace(line);
      const x = el('button', { type: 'button', textContent: '✕', title: L('মুছুন', 'Remove') });
      x.onclick = () => { say(place ? 'placeMsg' : 'oneMsg', ''); setLines(pointLines().filter((_, k) => k !== i)); };
      $(place ? 'placeList' : 'sampleList').append(el('li', {}, icon(p.shape || $('ptShape').value, p.fill || $('ptColor').value),
        el('span', { textContent: p.label || p.group || 'Sample' }), x));
    });
  }
  $('points').addEventListener('input', sync);

  /* only one of the two panels stays open */
  const panels = [...document.querySelectorAll('details.samples, details.places')];
  panels.forEach(d => d.addEventListener('toggle', () => { if (d.open) panels.forEach(o => { if (o !== d) o.open = false; }); }));

  return { refresh() {
    const b = pointLines().filter(l => !isPlace(l));
    $('bulkNames').checked = !b.length || !/,b0(,[^\]]*)?\]\s*$/.test(b[b.length - 1]);
    bulk.lang(); place.lang(); say('bulkMsg', ''); say('oneMsg', ''); say('placeMsg', ''); paintKinds(); sync();
  } };
})();
restore();
setDark(store.get('dark2') === true);
syncColors();
setLang(store.get('lang2') || 'en');
points_.refresh();
$('lang').addEventListener('click', () => points_.refresh());
$('noShp').onclick = () => { document.querySelector('[data-tab=name]').click(); $('q').focus(); };
})();
