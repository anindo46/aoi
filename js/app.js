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
const state = { picks: [], file: null, village: null, extra: null, custom: null, input: null, scene: null, panels: 3, design: null, colors: {}, zoom: 1, pts: [] };
const ready = window.Export.loadFonts();
const areas = G.catalogue();
const byId = new Map(areas.map(a => [a.id, a]));
let lang = 'en';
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
const index = areas.map(a => ({ a, keys: [norm(a.n), norm(a.bn), norm(a.old)].filter(Boolean) }));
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
let cur = -1, found = [];
function showHits() {
  found = search($('q').value); cur = -1;
  const ul = $('hits'); ul.textContent = '';
  ul.hidden = !$('q').value.trim();
  if (!found.length) { const li = document.createElement('li'); li.textContent = L('কিছু পাওয়া যায়নি। বানান বদলে দেখুন, অথবা গ্রাম হলে 🏡 ট্যাব ব্যবহার করুন।', 'Nothing found. Try another spelling, or use the Village tab.'); ul.append(li); return; }
  found.forEach(a => {
    const li = document.createElement('li'); li.textContent = a.n + (a.bn ? ' · ' + a.bn : '');
    const s = document.createElement('small'); s.textContent = a.type + (where(a) ? ' · ' + where(a) : ''); li.append(s);
    li.onclick = () => add(a); ul.append(li);
  });
}
$('q').oninput = showHits;
$('q').onfocus = () => $('q').value && showHits();
$('q').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!found.length) return; cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; [...$('hits').children].forEach((li, i) => { li.classList.toggle('cur', i === cur); if (i === cur) li.scrollIntoView({ block: 'nearest' }); }); }
  else if (e.key === 'Enter') { e.preventDefault(); if (found.length) add(found[Math.max(cur, 0)]); }
  else if (e.key === 'Escape') $('hits').hidden = true;
};
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('hits').hidden = true; });

/* ---------- step by step selects ---------- */
function options_(sel, list, first) {
  sel.textContent = ''; sel.add(new Option(first, ''));
  list.slice().sort((a, b) => a.n.localeCompare(b.n)).forEach(a => sel.add(new Option(a.n + (a.type === 'Thana' ? ' (Thana)' : '') + (a.bn ? ' · ' + a.bn : ''), a.id)));
  sel.disabled = !list.length;
}
options_($('selD'), areas.filter(a => a.type === 'District'), '—'); options_($('selU'), [], '—'); options_($('selN'), [], '—');
$('selD').onchange = () => {
  const d = byId.get($('selD').value);
  options_($('selU'), d ? areas.filter(a => (a.type === 'Upazila' || a.type === 'Thana') && a.d === d.n) : [], L('— পুরো জেলা —', '— whole district —'));
  options_($('selN'), [], '—'); $('addSel').disabled = !d;
};
$('selU').onchange = () => {
  const u = byId.get($('selU').value);
  options_($('selN'), u ? areas.filter(a => a.type === 'Union' && a.u === u.n && a.d === u.d) : [], L('— পুরো উপজেলা —', '— whole upazila —'));
};
$('addSel').onclick = () => { const a = byId.get($('selN').value || $('selU').value || $('selD').value); if (a) add(a); };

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
const currentAoi = () => state.file || (state.village && state.village.aoi) || mergePicks();

/* surrounding units and inner units for panel (a) */
function neighbourhood(aoi) {
  const usingPicks = !state.file && !(state.village && state.village.aoi);
  const types = usingPicks ? new Set(state.picks.map(a => a.type)) : new Set();
  const w = aoi.bb[2] - aoi.bb[0], h = aoi.bb[3] - aoi.bb[1];
  const box = [aoi.bb[0] - w * 0.6, aoi.bb[1] - h * 0.6, aoi.bb[2] + w * 0.6, aoi.bb[3] + h * 0.6];
  const near = a => { const b = a.f.bb; return !(b[2] < box[0] || b[0] > box[2] || b[3] < box[1] || b[1] > box[3]); };
  const named = a => Object.assign({}, a.f, { n: a.n });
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
function parsePoints() {
  const bad = [], out = [], list = $('ptList');
  list.textContent = '';
  const marker = { shape: $('ptShape').value, fill: $('ptColor').value, size: +$('ptSize').value };
  $('points').value.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const own = line.match(/\s*\[([a-z]+),(#[0-9a-f]{6}),([^\]]*)\]\s*$/i);
    const p = readPoint(own ? line.slice(0, own.index) : line), li = document.createElement('li');
    if (p) {
      p.label = p.label || 'S' + (out.length + 1);
      out.push(Object.assign(p, { group: $('pointsName').value.trim() || 'Sampling sites', marker, box: $('ptBox').checked, fs: +$('ptFont').value || 1 }));
      if (own) { p.marker = { shape: own[1], fill: own[2], size: marker.size }; p.group = own[3].trim() || p.group; }
      li.textContent = `✓ ${p.label}: ${p.lat.toFixed(5)}° lat, ${p.lon.toFixed(5)}° lon`;
    } else { bad.push(i + 1); li.textContent = '✗ ' + line.trim(); li.className = 'bad'; }
    list.append(li);
  });
  if (bad.length) status(L(`Point-এর ${bad.join(', ')} নম্বর লাইনে দুইটা coordinate পাওয়া যায়নি।`, `Could not find two coordinates in point line ${bad.join(', ')}.`), true);
  return out;
}
function input() {
  if (state.input) return state.input;
  const aoi = currentAoi(), points = parsePoints();
  /* points far from the study area would shrink it to a dot: leave them out and say so */
  const mx = Math.max(aoi.bb[2] - aoi.bb[0], 0.01) * 0.5, my = Math.max(aoi.bb[3] - aoi.bb[1], 0.01) * 0.5;
  const near = points.filter(p => p.lon >= aoi.bb[0] - mx && p.lon <= aoi.bb[2] + mx && p.lat >= aoi.bb[1] - my && p.lat <= aoi.bb[3] + my);
  if (near.length < points.length) {
    status(L(`${points.length - near.length}টা sampling point study area থেকে অনেক দূরে, তাই দেখানো হয়নি।`, `${points.length - near.length} sampling point(s) are far outside the study area and are not shown.`), true);
    points.length = 0; points.push(...near);
  }
  if (state.village && state.village.point) points.push({ lon: state.village.point[0], lat: state.village.point[1], label: state.village.name, group: 'Village', marker: { shape: 'star', fill: '#c1121f' } });
  return (state.input = Object.assign({ aoi, isDistrict: onlyDistricts(), extra: state.extra, custom: state.custom, points }, neighbourhood(aoi)));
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
function paint() {
  const s = state.scene = compose(input(), options());
  const c = $('preview');
  applyZoom();
  c.classList.remove('reveal'); void c.offsetWidth; c.classList.add('reveal');
  $('caption').textContent = s.caption;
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
  $('name').value = !aoi ? '' : state.village && state.village.aoi ? state.village.name : state.file ? state.file.n : autoName();
  status(aoi ? L(`ম্যাপ তৈরি: ${$('name').value} (${G.areaKm2(aoi).toFixed(2)} km²)`, `Loaded: ${$('name').value} (${G.areaKm2(aoi).toFixed(2)} km²)`) : '');
  state.design = null; state.zoom = 1; save_(); return render(true);
}

/* ---------- panels and fine-tune ---------- */
function setPanels(n) {
  state.panels = n; state.design = null;
  $$('#panels button').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
  $('pairRow').hidden = n !== 2;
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
    state.file = r.feature; state.village = null; state.picks = []; state.pts = []; autoPanels();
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
  $('pickHint').textContent = !state.picks.length ? L('আগে “Manual” ট্যাব থেকে ইউনিয়ন/উপজেলা যোগ করলে এখানে ম্যাপ আসবে।', 'Add a union or upazila first to get a map here.')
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
      if (!state.picks.length) return status(L('আগে ইউনিয়ন বা উপজেলা যোগ করুন, অথবা “আনুমানিক বৃত্ত” বেছে নিন।', 'Add a union or upazila first, or choose the circle option.'), true);
      if (!state.picks.some(a => G.inside(a.f, p[0], p[1]))) return status(L('পয়েন্টটা বাছাই করা এলাকার বাইরে পড়েছে।', 'That point is outside the selected area.'), true);
      v = { name, point: p };
    } else {
      const km = Math.min(20, Math.max(0.1, +$('radius').value || 1));
      v = { name, aoi: G.feature(name, [circle(p, km)]), point: null };
    }
  }
  state.village = v; state.file = null; autoPanels();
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
    panels: state.panels, design: state.design, layout: $('layout').value, theme: $('theme').value, colors: state.colors,
    fields: Object.fromEntries(FIELDS.map(id => [id, $(id).value])), checks: Object.fromEntries(CHECKS.map(id => [id, $(id).checked])), name: $('name').value });
}
function restore() {
  const w = store.get('work3');
  $('theme').value = 'journal';
  setPanels(w && [1, 2, 3].includes(w.panels) ? w.panels : 3);
  if (!w) return;
  try {
    for (const [id, v] of Object.entries(w.fields || {})) if ($(id)) $(id).value = v;
    for (const [id, v] of Object.entries(w.checks || {})) if ($(id)) $(id).checked = v;
    state.picks = (w.picks || []).map(id => byId.get(id)).filter(Boolean);
    if (w.village) state.village = { name: w.village.name, point: w.village.point, aoi: w.village.rings && G.feature(w.village.name, w.village.rings) };
    chips();
    if (!currentAoi()) return;
    if (w.design) { state.design = w.design; $('layout').value = w.layout; if (THEMES[w.theme]) $('theme').value = w.theme; state.colors = w.colors || {}; syncColors(); }
    $('name').value = w.name;
    render(state.design ? 'keep' : true);
  } catch (e) { console.error(e); state.picks = []; state.village = null; chips(); }
}
$('reset').onclick = () => { try { localStorage.removeItem('studymap.work3'); } catch (_) { /* ignore */ } location.reload(); };

for (const n of ['Savar Upazila', 'Keraniganj Upazila', 'Sundarganj Upazila', 'Sylhet District']) {
  const a = search(n)[0]; if (!a) continue;
  const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => add(a); $('examples').append(b);
}
$('ptAdd').onclick = () => {
  const line = [$('ptName').value, $('ptLat').value, $('ptLon').value].map(v => v.trim()).filter(Boolean).join('   ');
  if (!readPoint(line)) return status(L('Latitude আর longitude দুইটাই দিন।', 'Enter both latitude and longitude.'), true);
  const own = $('ptKind').value ? '   [' + $('ptOwnShape').value + ',' + $('ptOwnColor').value + ',' + $('ptOwnName').value.replace(/[\[\],]/g, ' ').trim() + ']' : '';
  $('points').value = ($('points').value.trim() + '\n' + line + own).trim(); $('ptName').value = $('ptLat').value = $('ptLon').value = '';
  status(''); $('points').dispatchEvent(new Event('input'));
};
restore();
if (!currentAoi()) parsePoints();
setDark(store.get('dark2') === true);
syncColors();
setLang(store.get('lang2') || 'en');
$('noShp').onclick = () => { document.querySelector('[data-tab=name]').click(); $('q').focus(); };
})();
