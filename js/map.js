/* map.js - turns a study area + options into a drawing "scene" measured in millimetres. */
(function () {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI, E = 0.0818191908426, A = 6378.137;
const mx = lon => lon * D2R;
const my = lat => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * D2R); return Math.atanh(s) - E * Math.atanh(E * s); };
const inv = Y => { let p = 2 * Math.atan(Math.exp(Y)) - Math.PI / 2;
  for (let i = 0; i < 6; i++) p = 2 * Math.atan(Math.exp(Y) * Math.pow((1 + E * Math.sin(p)) / (1 - E * Math.sin(p)), E / 2)) - Math.PI / 2;
  return p * R2D; };
const kmPerUnit = lat => A * Math.cos(lat * D2R) / Math.sqrt(1 - (E * Math.sin(lat * D2R)) ** 2);

const palette = (label, aoi, aoiLine, dist, distLine, land, sea, box) => ({ label, aoi, aoiLine, dist, distLine, land, sea, box, extra: distLine, border: '#99998f', dash: false });
const THEMES = {
  ocean: palette('Ocean', '#f4a261', '#8a3b12', '#a9d6e5', '#01497c', '#f8f9fa', '#e3f2f9', '#c1121f'),
  earth: palette('Earth', '#bc6c25', '#582f0e', '#e9d8a6', '#7f5539', '#f7f4ea', '#e8f1f2', '#9b2226'),
  forest: palette('Forest', '#ffb703', '#7a4f01', '#95d5b2', '#1b4332', '#f4f7f4', '#eaf4f4', '#d00000'),
  rose: palette('Rose', '#c9184a', '#590d22', '#ffccd5', '#a4133c', '#f8f7f7', '#ffffff', '#212529'),
  slate: palette('Slate', '#e63946', '#6a040f', '#ced4da', '#343a40', '#f8f9fa', '#ffffff', '#1d3557'),
  nord: palette('Nordic', '#d08770', '#6b3327', '#b4c7dc', '#3b4c6b', '#eceff4', '#e5eef5', '#bf616a'),
  pastel: palette('Pastel', '#ffafcc', '#8d2a57', '#cdb4db', '#5a4a78', '#fbfaf7', '#eaf6ff', '#3a0ca3'),
  teal: palette('Teal & coral', '#ee6c4d', '#7a2d18', '#98c1d9', '#1d3557', '#f6f8f8', '#e8f4f8', '#293241'),
  journal: { label: 'Journal', land: '#f7f6f2', aoi: '#e7a977', aoiLine: '#8c3b0f', dist: '#b8cfe0', distLine: '#2f5573', extra: '#4a7396', sea: '#ffffff', border: '#9b9b93', box: '#a8322a', dash: false },
  nature:  { label: 'Terrain', land: '#f5f3ea', aoi: '#d98c5f', aoiLine: '#6e3114', dist: '#bcd3a8', distLine: '#47663a', extra: '#6b8f55', sea: '#eaf3f5', border: '#a3a08f', box: '#6e3114', dash: false },
  viridis: { label: 'Viridis', land: '#f7f7f7', aoi: '#fde725', aoiLine: '#440154', dist: '#8fd3c8', distLine: '#31688e', extra: '#35b779', sea: '#ffffff', border: '#999999', box: '#440154', dash: false },
  okabe:   { label: 'Colour-blind safe', land: '#f5f5f5', aoi: '#e69f00', aoiLine: '#000000', dist: '#a6d5f2', distLine: '#0072b2', extra: '#0072b2', sea: '#ffffff', border: '#8c8c8c', box: '#d55e00', dash: false },
  gray:    { label: 'Grayscale', land: '#f2f2f2', aoi: '#6e6e6e', aoiLine: '#000000', dist: '#c9c9c9', distLine: '#333333', extra: '#9a9a9a', sea: '#ffffff', border: '#8a8a8a', box: '#000000', dash: false }
};
const LAYOUTS = {
  classic:  { label: '3: a on top, b + c below', width: 180, n: 3 },
  inverted: { label: '3: c + b on top, a below', width: 180, n: 3 },
  side:     { label: '3: c, b left, large a right', width: 180, n: 3 },
  leftbig:  { label: '3: large a left, b, c right', width: 180, n: 3 },
  row:      { label: '3: c, b, a in one row', width: 180, n: 3 },
  column:   { label: 'single column: c, b, a', width: 90, n: 3 },
  pairside: { label: '2: small left, large a right', width: 180, n: 2 },
  pairbig:  { label: '2: large a left, small right', width: 180, n: 2 },
  pairrow:  { label: '2: equal, side by side', width: 180, n: 2 },
  pairtop:  { label: '2: context above, a below', width: 140, n: 2 },
  pairdown: { label: '2: a above, context below', width: 140, n: 2 },
  paircol:  { label: '2: one column', width: 90, n: 2 },
  rowa:     { label: '3: a, b, c in one row', width: 180, n: 3 },
  columna:  { label: 'single column: a, b, c', width: 90, n: 3 },
  single:   { label: '1: standard', width: 140, n: 1 },
  wide:     { label: '1: wide', width: 180, n: 1 },
  tall:     { label: '1: portrait column', width: 90, n: 1 }
};
const DESIGNS = [
  { id: 1, n: 3, name: 'Top focus', layout: 'classic' },
  { id: 2, n: 3, name: 'Right focus', layout: 'side' },
  { id: 3, n: 3, name: 'Bottom focus', layout: 'inverted' },
  { id: 4, n: 3, name: 'Left focus', layout: 'leftbig' },
  { id: 5, n: 3, name: 'Single row', layout: 'row' },
  { id: 6, n: 3, name: 'One column', layout: 'column' },
  { id: 7, n: 2, name: 'Right focus', layout: 'pairside' },
  { id: 8, n: 2, name: 'Left focus', layout: 'pairbig' },
  { id: 9, n: 2, name: 'Equal pair', layout: 'pairrow' },
  { id: 10, n: 2, name: 'Context on top', layout: 'pairtop' },
  { id: 11, n: 2, name: 'Context below', layout: 'pairdown' },
  { id: 12, n: 2, name: 'One column', layout: 'paircol' },
  { id: 16, n: 3, name: 'Row, a first', layout: 'rowa' },
  { id: 17, n: 3, name: 'Column, a first', layout: 'columna' },
  { id: 13, n: 1, name: 'Standard', layout: 'single' },
  { id: 14, n: 1, name: 'Landscape', layout: 'wide' },
  { id: 15, n: 1, name: 'Portrait', layout: 'tall' }
];

/* ---------- text metrics ---------- */
const meas = document.createElement('canvas').getContext('2d');
const fontCss = (o, px) => (o.italic ? 'italic ' : '') + (o.bold ? 'bold ' : '') + px + 'px ' + (o.serif ? '"MapSerif", serif' : '"MapSans", sans-serif');
function textWidth(s, size, o) { meas.font = fontCss(o || {}, 100); return meas.measureText(s).width / 100 * size; }

/* ---------- coordinates ---------- */
const STEPS = [1/3600, 2/3600, 5/3600, 10/3600, 15/3600, 30/3600, 1/60, 2/60, 5/60, 10/60, 15/60, 20/60, 30/60, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90];
function coordLabel(v, isLat, step, decimal) {
  const hemi = Math.abs(v) < 1e-9 || Math.abs(Math.abs(v) - 180) < 1e-9 ? '' : (isLat ? (v > 0 ? 'N' : 'S') : (v > 0 ? 'E' : 'W'));
  v = Math.abs(v);
  if (decimal) { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : step >= 0.001 ? 3 : 4; return v.toFixed(d) + '°' + hemi; }
  const t = Math.round(v * 3600), d = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
  let out = d + '°';
  if (step < 1) out += String(m).padStart(2, '0') + '′';
  if (step < 1 / 60) out += String(s).padStart(2, '0') + '″';
  return out + hemi;
}
function ticks(lo, hi, maxN, decimal) {
  const list = decimal ? [0.0005,0.001,0.002,0.005,0.01,0.02,0.05,0.1,0.2,0.5,1,2,5,10,20,30,60] : STEPS;
  const step = list.find(s => (hi - lo) / s <= maxN) || list[list.length - 1];
  const out = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9; k++) out.push(k * step);
  return { step, out };
}

/* ---------- views ---------- */
function view(bb, box, pad) {
  const x0 = mx(bb[0]), x1 = mx(bb[2]), y0 = my(bb[1]), y1 = my(bb[3]);
  const s = Math.min(box.w / Math.max(x1 - x0, 1e-9), box.h / Math.max(y1 - y0, 1e-9)) / pad;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const v = { box, s,
    xy: (lon, lat) => [box.x + box.w / 2 + (mx(lon) - cx) * s, box.y + box.h / 2 - (my(lat) - cy) * s],
    lon: X => (cx + (X - box.x - box.w / 2) / s) * R2D,
    lat: Y => inv(cy - (Y - box.y - box.h / 2) / s) };
  v.ext = [v.lon(box.x), v.lat(box.y + box.h), v.lon(box.x + box.w), v.lat(box.y)];
  v.midLat = inv(cy);
  return v;
}
function project(v, f) {
  const out = [], e = v.ext;
  f.rings.forEach((r, k) => {
    const b = f.rb[k];
    if (b[2] < e[0] || b[0] > e[2] || b[3] < e[1] || b[1] > e[3]) return;
    const pts = []; let last;
    for (let i = 0; i < r.length; i++) {
      const p = v.xy(r[i][0], r[i][1]);
      if (!last || i === r.length - 1 || Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) > 0.06) { pts.push(p); last = p; }
    }
    if (pts.length > 2) out.push(pts);
  });
  return out;
}
/* sample points (mm) lying inside the features, for placing furniture and labels */
function samples(v, feats, n) {
  const out = [], b = v.box;
  for (const f of feats) {
    const p0 = v.xy(f.bb[0], f.bb[3]), p1 = v.xy(f.bb[2], f.bb[1]);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const X = p0[0] + (p1[0] - p0[0]) * i / n, Y = p0[1] + (p1[1] - p0[1]) * j / n;
      if (X < b.x || X > b.x + b.w || Y < b.y || Y > b.y + b.h) continue;
      if (window.Geo.inside(f, v.lon(X), v.lat(Y))) out.push([X, Y]);
    }
    for (const r of project(v, f)) for (let i = 0; i < r.length; i += 3) out.push(r[i]);
  }
  return out;
}
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const has = (r, p) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h;

/* ---------- drawing primitives ---------- */
const rect = (x, y, w, h, st) => Object.assign({ t: 'path', rings: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], closed: true }, st);
const line = (a, b, st) => Object.assign({ t: 'path', rings: [[a, b]], closed: false }, st);
const text = (x, y, s, size, o) => Object.assign({ t: 'text', x, y, s, size, anchor: 'start', fill: '#111111' }, o);
const poly = (rings, st) => Object.assign({ t: 'path', rings, closed: true, evenodd: true }, st);

window.SM_MARKER = shape => marker(0, 0, 1, { shape, fill: '#000' })[0].rings[0].map(p => [p[0] - 0.25, p[1] - 0.3]);
function marker(x, y, r, m) {
  r *= m.size || 1;
  const ring = (n, rad, turn) => Array.from({ length: n }, (_, i) => { const a = turn + i * 2 * Math.PI / n, q = typeof rad === 'function' ? rad(i) : rad; return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
  const up = -Math.PI / 2;
  const U = {
    tridown: [-1.2,-.8, 1.2,-.8, 0,1.3], cross: [-.4,-1.2, .4,-1.2, .4,-.4, 1.2,-.4, 1.2,.4, .4,.4, .4,1.2, -.4,1.2, -.4,.4, -1.2,.4, -1.2,-.4, -.4,-.4],
    xmark: [-.8,-1.2, 0,-.4, .8,-1.2, 1.2,-.8, .4,0, 1.2,.8, .8,1.2, 0,.4, -.8,1.2, -1.2,.8, -.4,0, -1.2,-.8],
    tent: [0,-1.3, 1.4,1, .45,1, 0,.15, -.45,1, -1.4,1], drop: [0,-1.5, .55,-.55, .95,.15, .9,.75, .5,1.15, 0,1.3, -.5,1.15, -.9,.75, -.95,.15, -.55,-.55],
    flag: [-.9,-1.3, 1.2,-.8, -.55,-.15, -.55,1.3, -.9,1.3], house: [0,-1.3, 1.3,-.1, .9,-.1, .9,1.1, -.9,1.1, -.9,-.1, -1.3,-.1],
    tree: [0,-1.5, .9,-.3, .45,-.3, 1.2,.7, .25,.7, .25,1.3, -.25,1.3, -.25,.7, -1.2,.7, -.45,-.3, -.9,-.3],
    mountain: [-1.5,1, -.5,-.8, -.1,-.15, .45,-1.2, 1.5,1], heart: [0,1.3, -1.2,.1, -1.3,-.5, -1,-1, -.5,-1.1, 0,-.6, .5,-1.1, 1,-1, 1.3,-.5, 1.2,.1],
    bolt: [.2,-1.5, -1,.2, -.15,.2, -.4,1.5, 1,-.3, .1,-.3, .7,-1.5], leaf: [0,-1.5, .8,-.8, 1,0, .7,.7, 0,1.1, 0,1.5, -.2,1.1, -.8,.6, -1,-.1, -.7,-.9],
    fish: [-1.5,-.8, -.7,-.2, .1,-.8, .8,-.7, 1.5,0, .8,.7, .1,.8, -.7,.2, -1.5,.8], shield: [-1.1,-1.2, 1.1,-1.2, 1.1,0, .7,.8, 0,1.4, -.7,.8, -1.1,0],
    arrow: [0,-1.5, 1.2,-.1, .45,-.1, .45,1.3, -.45,1.3, -.45,-.1, -1.2,-.1], octagon: [-.5,-1.2, .5,-1.2, 1.2,-.5, 1.2,.5, .5,1.2, -.5,1.2, -1.2,.5, -1.2,-.5],
    crown: [-1.3,-1, -.6,-.2, 0,-1.2, .6,-.2, 1.3,-1, 1.1,1, -1.1,1], boat: [-.1,-1.5, 1,.1, .15,.1, .15,.3, 1.5,.3, .9,1.2, -.9,1.2, -1.5,.3, -.1,.3],
    factory: [-1.2,1.1, -1.2,-1.2, -.6,-1.2, -.6,-.1, .2,-.6, .2,-.1, 1.2,-.6, 1.2,1.1], bridge: [-1.5,-.6, 1.5,-.6, 1.5,.9, 1,.9, .7,.2, 0,-.05, -.7,.2, -1,.9, -1.5,.9],
    bowtie: [-1.3,-1, 0,-.25, 1.3,-1, 1.3,1, 0,.25, -1.3,1],
    hourglass: [-1,-1.2, 1,-1.2, .15,0, 1,1.2, -1,1.2, -.15,0]
  }[m.shape];
  const pts = U ? Array.from({ length: U.length / 2 }, (_, i) => [x + r * U[2 * i], y + r * U[2 * i + 1]])
    : m.shape === 'pentagon' ? ring(5, r * 1.25, up) : m.shape === 'hexagon' ? ring(6, r * 1.15, up)
    : m.shape === 'star' ? ring(10, i => i % 2 ? r * 0.6 : r * 1.45, up) : m.shape === 'triangle' ? ring(3, r * 1.35, up)
    : m.shape === 'square' ? ring(4, r * 1.2, Math.PI / 4) : m.shape === 'diamond' ? ring(4, r * 1.3, up)
    : m.shape === 'pin' ? [[x, y + r * 1.3]].concat(Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (0.8 + i * 1.4 / 16); return [x + r * 1.05 * Math.cos(a), y - r * 0.4 + r * 1.05 * Math.sin(a)]; }))
    : ring(24, r, 0);
  const out = poly([pts.map(p => [p[0] + 0.25, p[1] + 0.3])], { fill: '#6b737b' });
  out.rings = [pts.map(p => [p[0] + 0.25, p[1] + 0.3])];
  return [out, poly([pts], { fill: m.fill, stroke: '#ffffff', sw: 0.3 })];
}
/* several merged units: outline drawn underneath, so shared borders disappear */
function aoiShape(o, v, aoi, st) {
  if (!aoi.parts || aoi.parts.length < 2) return [poly(project(v, aoi), st)];
  const parts = aoi.parts.map(p => project(v, p));
  if (o.innerLines) return parts.map(r => poly(r, st));
  return parts.map(r => poly(r, { stroke: st.stroke, sw: st.sw * 2, dash: st.dash })).concat(parts.map(r => poly(r, { fill: st.fill })));
}

/* ---------- map furniture ---------- */
function northArrow(o) {
  const F = o.fs, h = F * 2.6, w = F * 1.25;
  return { w: Math.max(w, F), h: h + F * 1.05, draw(x, y) {
    const c = x + this.w / 2, t = y + F * 1.05;
    const N = text(c, y + F * 0.8, 'N', F * 1.1, { bold: true, anchor: 'middle', halo: '#ffffff' }), ink = { fill: '#16252f', stroke: '#16252f', sw: 0.18 };
    if (o.arrow === 'simple') return [N, poly([[[c, t], [c - w * 0.4, t + h], [c + w * 0.4, t + h]]], ink)];
    if (o.arrow === 'rose') { const m = t + h / 2, r = w / 2, q = w * 0.12;
      return [N, poly([[[c, t], [c + q, m - q], [c + r, m], [c + q, m + q], [c, t + h], [c - q, m + q], [c - r, m], [c - q, m - q]]], ink),
        poly([[[c, t], [c + q, m - q], [c, m]]], { fill: '#ffffff', stroke: '#16252f', sw: 0.1 })]; }
    return [text(c, y + F * 0.8, 'N', F * 1.1, { bold: true, anchor: 'middle', halo: '#ffffff' }),
      poly([[[c, t], [c - w / 2, t + h], [c, t + h * 0.72]]], { fill: '#16252f', stroke: '#16252f', sw: 0.18 }),
      poly([[[c, t], [c + w / 2, t + h], [c, t + h * 0.72]]], { fill: '#ffffff', stroke: '#16252f', sw: 0.18 })];
  } };
}
const NICE = [0.2,0.4,0.5,1,2,3,4,5,6,8,10,20,30,40,50,60,80,100,200,300,400,500,600,800,1000,2000,3000,4000,6000,8000,10000];
function scaleBar(o, v) {
  const F = o.fs, mmPerKm = v.s / kmPerUnit(v.midLat);
  let km = NICE[0];
  for (const n of NICE) if (n * mmPerKm <= v.box.w * 0.32) km = n;
  const L = km * mmPerKm, left = textWidth('0', F, o) / 2, right = textWidth(km + '', F, o) / 2 + textWidth(' km', F, o);
  return { w: L + left + right + 0.6, h: F * 2, km, mm: L, draw(x, y) {
    const x0 = x + left, t = y + F * 1.15, bh = F * 0.5, out = [];
    out.push(rect(x0, t, L, bh, { fill: '#ffffff', stroke: '#16252f', sw: 0.2 }));
    out.push(rect(x0, t, L / 4, bh, { fill: '#16252f' }), rect(x0 + L / 2, t, L / 4, bh, { fill: '#16252f' }));
    [[0, '0'], [0.5, +(km / 2).toFixed(2) + ''], [1, km + '']].forEach(([f, s]) =>
      out.push(text(x0 + L * f, y + F * 0.82, s, F, { anchor: 'middle', halo: '#ffffff' })));
    out.push(text(x0 + L + textWidth(km + '', F, o) / 2 + F * 0.25, t + bh, 'km', F, { halo: '#ffffff' }));
    return out;
  } };
}
function legend(o, rows) {
  const F = o.fs, sw = F * 1.7, rh = F * 1.35, pad = F * 0.55;
  const w = Math.max(textWidth('Legend', F * 1.1, { bold: true, serif: o.serif }), ...rows.map(r => sw + F * 0.45 + textWidth(r.label, F, o))) + pad * 2;
  return { w, h: pad * 1.6 + F * 1.35 + rows.length * rh, draw(x, y) {
    const out = [rect(x, y, this.w, this.h, { fill: '#ffffff', stroke: '#111111', sw: 0.25 }),
      text(x + this.w / 2, y + pad + F * 0.85, 'Legend', F * 1.1, { bold: true, anchor: 'middle' })];
    rows.forEach((r, i) => {
      const ry = y + pad + F * 1.45 + i * rh;
      if (r.marker) out.push(...marker(x + pad + sw / 2, ry + F * 0.6, F * 0.45, r.marker));
      else out.push(rect(x + pad, ry + F * 0.12, sw, F * 0.95, r.style));
      out.push(text(x + pad + sw + F * 0.45, ry + F * 0.93, r.label, F, {}));
    });
    return out;
  } };
}

/* choose the corner that covers the least of the important geometry */
function place(box, item, taken, strong, weak, prefs, fs) {
  const m = fs * 0.5, X = { l: box.x + m, c: box.x + (box.w - item.w) / 2, r: box.x + box.w - item.w - m };
  const Y = { t: box.y + m, m: box.y + (box.h - item.h) / 2, b: box.y + box.h - item.h - m };
  let best;
  prefs.concat(['tr', 'tl', 'br', 'bl', 'bc', 'tc', 'mr', 'ml']).forEach((p, i) => {
    const r = { x: X[p[1]], y: Y[p[0]], w: item.w, h: item.h };
    if (p === 'tl' || (p[0] === 't' && r.x < box.x + fs * 2.6)) r.y = box.y + fs * 2.4;   /* clear the panel letter */
    let hard = 0; for (const q of strong) if (has(r, q)) hard++;
    for (const t of taken) if (hit(r, t)) hard += 1e5;
    if (r.x < box.x || r.y < box.y || r.x + r.w > box.x + box.w || r.y + r.h > box.y + box.h) hard += 1e7;
    let soft = 0; for (const q of weak) if (has(r, q)) soft++;
    const score = hard * 1000 + soft + i * 0.01;
    if (!best || score < best.score) best = { r, score, hard };
  });
  return best;
}
/* zoom out until legend, arrow and scale bar stop covering the highlighted area */
function fitPanel(o, box, bb, strongF, weakF, makeItems, basePad) {
  let res;
  let best;
  for (const k of [1, 1.06, 1.12, 1.2, 1.3, 1.4, 1.52]) {
    const v = view(bb, box, basePad * k);
    const strong = samples(v, strongF, 26), weak = weakF.length ? samples(v, weakF, 14) : [];
    const taken = [], placed = []; let hard = 0;
    for (const [item, prefs] of makeItems(v)) {
      const p = place(box, item, taken, strong, weak, prefs, o.fs);
      hard += p.hard; taken.push(p.r); placed.push([item, p.r]);
    }
    res = { v, taken, placed, strong, hard };
    if (!best || hard < best.hard) best = res;
    if (!hard) break;
  }
  return best;
}

function graticule(o, v) {
  const b = v.box, F = o.coordPt * 25.4 / 72, out = [], e = v.ext;
  const lw = textWidth(coordLabel(88 + 59 / 60, false, o.decimal ? 0.01 : 0.01, o.decimal), F, o);
  const nx = Math.max(2, Math.min(5, Math.floor(b.w / (lw * 1.6))));
  const ny = Math.max(2, Math.min(5, Math.floor(b.h / (lw * 1.25))));
  const xs = ticks(e[0], e[2], nx, o.decimal), ys = ticks(e[1], e[3], ny, o.decimal);
  const g = { stroke: '#666666', sw: 0.1, dash: [0.6, 0.8] };
  for (const lon of xs.out) {
    const X = v.xy(lon, v.midLat)[0];
    if (o.grid) out.push(line([X, b.y], [X, b.y + b.h], g));
    out.push(line([X, b.y + b.h], [X, b.y + b.h + 0.9], { stroke: '#111111', sw: 0.25 }));
    const s = coordLabel(lon, false, xs.step, o.decimal), half = textWidth(s, F, o) / 2;
    if (X - half > b.x - F && X + half < b.x + b.w + F * 0.4) out.push(text(X, b.y + b.h + 1.2 + F * 0.8, s, F, { anchor: 'middle' }));
  }
  for (const lat of ys.out) {
    const Y = v.xy(e[0], lat)[1];
    if (o.grid) out.push(line([b.x, Y], [b.x + b.w, Y], g));
    out.push(line([b.x - 0.9, Y], [b.x, Y], { stroke: '#111111', sw: 0.25 }));
    const s = coordLabel(lat, true, ys.step, o.decimal), half = textWidth(s, F, o) / 2;
    if (Y - half > b.y + F * 1.4 && Y + half < b.y + b.h + F * 0.3) out.push(text(b.x - 1.5, Y, s, F, { anchor: 'middle', rot: -90 }));
  }
  return out;
}

/* ---------- layout ---------- */
function layout(kind, W, F, asp, title, ctx, Fc) {
  const ml = Math.max(F, Fc) * 2.3, mb = Math.max(F, Fc) * 2.1, mt = F * 0.7, gap = Math.max(4, F * 1.6), out = 1.2;
  const top = out + mt + (title ? F * 2.4 : 0);
  const inner = (x, y, w, h) => ({ x: x + ml, y, w: w - ml, h });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const full = W - 2 * out - F * 0.3;
  const P = {}; let H;
  if (kind === 'classic' || kind === 'inverted') {
    const wa = full - ml, ha = clamp(wa * asp * 1.15, wa * 0.52, wa * 0.82);
    const cw = (full - gap) / 2, hb = (cw - ml) * 1.15;
    if (kind === 'classic') {
      P.a = inner(out, top, full, ha);
      const y = top + ha + mb + gap;
      P.b = inner(out, y, cw, hb); P.c = inner(out + cw + gap, y, cw, hb); H = y + hb + mb + out;
    } else {
      P.c = inner(out, top, cw, hb); P.b = inner(out + cw + gap, top, cw, hb);
      const y = top + hb + mb + gap; P.a = inner(out, y, full, ha); H = y + ha + mb + out;
    }
  } else if (kind === 'side' || kind === 'leftbig') {
    const small = (full - gap) * 0.39, big = full - gap - small, hs = (small - ml) * 1.05;
    const hbig = hs * 2 + mb + gap;
    const xs = kind === 'side' ? out : out + big + gap, xb = kind === 'side' ? out + small + gap : out;
    const first = kind === 'side' ? 'c' : 'b', second = kind === 'side' ? 'b' : 'c';
    P[first] = inner(xs, top, small, hs); P[second] = inner(xs, top + hs + mb + gap, small, hs);
    P.a = inner(xb, top, big, hbig); H = top + hbig + mb + out;
  } else if (kind === 'row' || kind === 'rowa') {
    const cw = (full - 2 * gap) / 3, h = (cw - ml) * 1.4;
    (kind === 'rowa' ? ['a', 'b', 'c'] : ['c', 'b', 'a']).forEach((k, i) => { P[k] = inner(out + i * (cw + gap), top, cw, h); });
    H = top + h + mb + out;
  } else if (kind === 'single' || kind === 'wide' || kind === 'tall') {
    const w = full - ml;
    const h = kind === 'wide' ? clamp(w * asp * 1.1, w * 0.5, w * 0.7) : kind === 'tall' ? clamp(w * asp * 1.2, w * 1.0, w * 1.5) : clamp(w * asp * 1.1, w * 0.65, w * 1.1);
    P.a = inner(out, top, full, h); H = top + h + mb + out;
  } else if (kind === 'pairside' || kind === 'pairbig') {
    const small = (full - gap) * 0.38, big = full - gap - small, h = clamp((big - ml) * asp * 1.1, (big - ml) * 0.8, (big - ml) * 1.25);
    const left = kind === 'pairside';
    P[ctx] = inner(left ? out : out + big + gap, top, small, h); P.a = inner(left ? out + small + gap : out, top, big, h); H = top + h + mb + out;
  } else if (kind === 'pairrow') {
    const cw = (full - gap) / 2, h = (cw - ml) * 1.3;
    P[ctx] = inner(out, top, cw, h); P.a = inner(out + cw + gap, top, cw, h); H = top + h + mb + out;
  } else if (kind === 'pairtop' || kind === 'pairdown' || kind === 'paircol') {
    const w = full - ml, ha = clamp(w * asp * 1.15, w * 0.6, w * 1.1), hc = w * (kind === 'paircol' ? 1.0 : 0.62);
    if (kind === 'pairdown') { P.a = inner(out, top, full, ha); P[ctx] = inner(out, top + ha + mb + gap, full, hc); }
    else { P[ctx] = inner(out, top, full, hc); P.a = inner(out, top + hc + mb + gap, full, ha); }
    H = top + ha + hc + 2 * mb + gap + out;
  } else if (kind === 'columna') {
    const w = full - ml, ha = clamp(w * asp * 1.25, w * 0.65, w * 1.15), hb = w * 0.95, hc = w * 1.05;
    P.a = inner(out, top, full, ha); P.b = inner(out, top + ha + mb + gap, full, hb);
    P.c = inner(out, top + ha + hb + 2 * (mb + gap), full, hc); H = top + ha + hb + hc + 3 * mb + 2 * gap + out;
  } else {
    const w = full - ml, hc = w * 1.05, hb = w * 0.95, ha = clamp(w * asp * 1.25, w * 0.65, w * 1.15);
    P.c = inner(out, top, full, hc); P.b = inner(out, top + hc + mb + gap, full, hb);
    P.a = inner(out, top + hc + hb + 2 * (mb + gap), full, ha); H = top + hc + hb + ha + 3 * mb + 2 * gap + out;
  }
  return { P, H };
}
function connectors(sq, src, dst, color) {
  const st = { stroke: color, sw: 0.3 };
  /* above / below: end points stay within the source panel's width so lines do not cross its neighbour */
  const l = Math.max(dst.x, src.x), r = Math.min(dst.x + dst.w, src.x + src.w), x2 = sq.x + sq.w, y2 = sq.y + sq.h;
  if (dst.y + dst.h <= src.y) return [line([sq.x, sq.y], [l, dst.y + dst.h], st), line([x2, sq.y], [r, dst.y + dst.h], st)];
  if (dst.y >= src.y + src.h) return [line([sq.x, y2], [l, dst.y], st), line([x2, y2], [r, dst.y], st)];
  const t = Math.max(dst.y, src.y), u = Math.min(dst.y + dst.h, src.y + src.h);
  if (dst.x + dst.w <= src.x) return [line([sq.x, sq.y], [dst.x + dst.w, t], st), line([sq.x, y2], [dst.x + dst.w, u], st)];
  return [line([x2, sq.y], [dst.x, t], st), line([x2, y2], [dst.x, u], st)];
}
function boxAround(v, bb, minSize) {
  let p0 = v.xy(bb[0], bb[3]), p1 = v.xy(bb[2], bb[1]);
  let x = p0[0] - 0.6, y = p0[1] - 0.6, w = p1[0] - p0[0] + 1.2, h = p1[1] - p0[1] + 1.2;
  if (w < minSize) { x -= (minSize - w) / 2; w = minSize; }
  if (h < minSize) { y -= (minSize - h) / 2; h = minSize; }
  const b = v.box, x2 = Math.min(x + w, b.x + b.w), y2 = Math.min(y + h, b.y + b.h);
  x = Math.max(x, b.x); y = Math.max(y, b.y);
  return { x, y, w: x2 - x, h: y2 - y };
}

/* label each district at the roomiest visible spot */
function districtLabels(o, v, feats, parents, avoid, blocked) {
  const b = v.box, N = 56, cw = b.w / N, ch = b.h / N, id = new Int16Array(N * N).fill(-1);
  const vis = feats.filter(f => !(f.bb[2] < v.ext[0] || f.bb[0] > v.ext[2] || f.bb[3] < v.ext[1] || f.bb[1] > v.ext[3]));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lon = v.lon(b.x + (i + 0.5) * cw), lat = v.lat(b.y + (j + 0.5) * ch);
    id[j * N + i] = vis.findIndex(f => window.Geo.inside(f, lon, lat));
  }
  const out = [], taken = avoid.slice();
  const order = vis.map((f, k) => k).sort((p, q) => parents.includes(vis[q]) - parents.includes(vis[p]));
  for (const k of order) {
    const f = vis[k], main = parents.includes(f);
    if (!main && !o.neighbours) continue;
    const lines = main ? [f.n, o.unitWord].filter(Boolean) : [f.n];
    const style = { bold: main, italic: !main, serif: o.serif };
    const fs = main ? o.fs : Math.min(o.fs, Math.max(o.fs * 0.8, 1.94));
    const w = Math.max(...lines.map(s => textWidth(s, fs, style))), h = fs * 1.15 * lines.length;
    let best;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (id[j * N + i] !== k) continue;
      const x = b.x + (i + 0.5) * cw, y = b.y + (j + 0.5) * ch;
      const r = { x: x - w / 2, y: y - h / 2, w, h };
      if (r.x < b.x + 0.5 || r.y < b.y + 0.5 || r.x + w > b.x + b.w - 0.5 || r.y + h > b.y + b.h - 0.5) continue;
      if (taken.some(t => hit(r, t)) || blocked.some(p => has(r, p))) continue;
      let room = 0;
      for (let d = 1; d < 14; d++) {
        const ok = [[d,0],[-d,0],[0,d],[0,-d]].every(([dx,dy]) => i+dx>=0 && i+dx<N && j+dy>=0 && j+dy<N && id[(j+dy)*N+i+dx] === k);
        if (!ok) break; room = d;
      }
      if (!best || room > best.room) best = { x, y, r, room };
    }
    if (!best || (!main && best.room < 2)) continue;
    taken.push(best.r);
    lines.forEach((s, n) => out.push(text(best.x, best.r.y + fs * (0.9 + 1.15 * n), s, fs,
      { anchor: 'middle', bold: main, italic: !main, fill: main ? '#0d2b22' : '#3c3c3c', halo: '#ffffff' })));
  }
  return out;
}

/* ---------- work out where the study area is ---------- */
function locate(aoi, data, custom) {
  const G = window.Geo, pts = [];
  for (let n = 40; pts.length < 60 && n <= 640; n *= 2) {
    pts.length = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = aoi.bb[0] + (aoi.bb[2] - aoi.bb[0]) * (i + 0.5) / n, y = aoi.bb[1] + (aoi.bb[3] - aoi.bb[1]) * (j + 0.5) / n;
      if (G.inside(aoi, x, y)) pts.push([x, y]);
    }
  }
  if (!pts.length) pts.push(aoi.rings[0][0]);
  const share = list => list.map(f => {
    if (f.bb[2] < aoi.bb[0] || f.bb[0] > aoi.bb[2] || f.bb[3] < aoi.bb[1] || f.bb[1] > aoi.bb[3]) return { f, s: 0 };
    return { f, s: pts.filter(p => G.inside(f, p[0], p[1])).length / pts.length };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const units = custom || data.districts, found = share(units);
  const inBD = share([data.bangladesh]).some(x => x.s > 0.5);
  const parents = found.filter((x, i) => x.s >= 0.03 || i === 0).map(x => x.f);
  if ((inBD || custom) && parents.length) {
    const country = inBD ? data.bangladesh : (share(data.world)[0] || {}).f;
    return { mode: inBD && !custom ? 'bd' : 'custom', units, parents, country, inBD };
  }
  const c = (share(data.world)[0] || {}).f;
  if (!c) throw new Error('The study area does not fall on any country in the world layer. Check its coordinate system.');
  return { mode: 'world', country: c, parents: [], units: [], inBD: false };
}

function compose(input, o) {
  const data = window.Geo.builtin(), T = Object.assign({}, THEMES[o.theme], o.colors || {});
  const aoi = input.aoi, loc = input.loc || (input.loc = locate(aoi, data, input.custom));
  const F = o.fontPt * 25.4 / 72, W = o.width;
  o = Object.assign({}, o, { fs: F, serif: o.font === 'serif' });
  const asp = (my(aoi.bb[3]) - my(aoi.bb[1])) / Math.max(mx(aoi.bb[2]) - mx(aoi.bb[0]), 1e-9);
  const count = LAYOUTS[o.layout].n, multi = input.multi && input.multi.length === count ? input.multi : null, ctx = loc.mode === 'world' || multi ? 'b' : (o.pair === 'c' ? 'c' : 'b');
  let { P, H } = layout(o.layout, W, F, asp, o.title, ctx, o.coordPt * 25.4 / 72);
  const figH = H; if (o.credit) H += F * 1.7;
  const items = [rect(0, 0, W, H, { fill: '#ffffff' })];
  const aoiStyle = { fill: T.aoi, stroke: T.aoiLine, sw: 0.45, dash: T.dash ? [1.6, 0.9] : null };
  const unitStyle = { fill: T.dist, stroke: T.distLine, sw: 0.25 };
  const landStyle = { fill: T.land, stroke: T.border, sw: 0.15 };
  if (o.borderless && aoi.parts) aoiStyle.stroke = null;
  const present = ['a', 'b', 'c'].filter(k => P[k]);
  const seq = o.order === 'wide' && !multi ? present.slice().reverse() : present;
  const names = {}; seq.forEach((k, i) => names[k] = '(' + 'abc'[i] + ')');
  const countryName = loc.country.n;
  const unitName = loc.parents.map(f => f.n).join(', ');
  const word = loc.parents.length > 1 && o.unitWord === 'District' ? 'Districts' : o.unitWord;
  const unitLabel = loc.mode === 'world' ? countryName : (unitName + ' ' + word).trim();
  const panels = {};
  let hiddenLabels = 0;

  const finish = (k, v, content, over) => {
    const b = P[k];
    items.push({ t: 'clip', x: b.x, y: b.y, w: b.w, h: b.h, items: content });
    items.push(...graticule(o, v), rect(b.x, b.y, b.w, b.h, { stroke: '#111111', sw: 0.35 }), ...over);
  };
  const badge = k => {
    if (present.length < 2) return [];
    const b = P[k], w = textWidth(names[k], F * 1.45, { bold: true, serif: o.serif }) + F * 0.6, h = F * 1.9;
    const x = b.x - F * 0.35, y = b.y - F * 0.6;
    return [rect(x, y, w, h, { fill: '#ffffff', stroke: '#111111', sw: 0.35 }),
      text(x + w / 2, y + h * 0.72, names[k], F * 1.45, { bold: true, anchor: 'middle' })];
  };
  const furniture = (k, rows, extraItems) => v => {
    const list = [];
    const legendKey = (multi && present[multi.findIndex(m => m.detail)]) || 'a';
    const first = k === legendKey || !o.compact;
    if (o.legend && first) list.push([legend(o, rows), ['bl', 'br']]);
    if (o.scale) list.push([scaleBar(o, v), ['br', 'bl']]);
    if (o.north && first) list.push([northArrow(o), k === 'c' ? ['ml', 'bl', 'tr'] : ['tr', 'tl']]);
    return list.concat(extraItems || []);
  };
  const drawPlaced = fit => fit.placed.flatMap(([item, r]) => item.draw(r.x, r.y));

  /* study area panel: (a) normally, any panel in custom mode */
  const detail = k => {
    const rows = [{ label: o.name, style: aoiStyle }];
    const pts = input.points || [];
    pts.forEach(p => { if (!rows.some(r => r.label === p.group && r.marker && r.marker.shape === p.marker.shape && r.marker.fill === p.marker.fill)) rows.push({ label: p.group, marker: p.marker }); });
    const around = o.context ? (input.around || []) : [], sub = o.subunits ? (input.sub || []) : [];
    if (around.length) rows.push({ label: 'Surrounding area', style: landStyle });
    if (o.compact && multi) multi.filter(m => !m.detail).forEach(m => {
      if (!rows.some(r => r.label === m.label)) rows.push({ label: m.label, style: m.level === 'country' ? Object.assign({}, landStyle, { stroke: '#4d4a44' }) : unitStyle });
    });
    if (o.compact && !multi) {
      /* one legend for the whole figure: add the classes used by the other panels */
      const add = (label, style) => { if (!rows.some(r => r.label === label)) rows.push({ label, style }); };
      if (loc.mode === 'world') { if (P.b || P.c) add(countryName, unitStyle); }
      else {
        if (P.b || (P.c && !input.isDistrict)) add(unitName.length < 30 ? unitLabel : word, unitStyle);
        if (P.c) add(countryName, Object.assign({}, landStyle, { stroke: '#4d4a44' }));
      }
      if (P.b && input.extra) add(o.extraName || input.extra.n, { fill: T.extra, stroke: '#ffffff', sw: 0.15 });
    }
    const tw = textWidth(o.name, F * 2, { bold: true, serif: o.serif });
    const title = o.panelTitle && tw < P[k].w * 0.8 ? [[{ w: tw + 2, h: F * 2.6,
      draw(x, y) { return [text(x + this.w / 2, y + F * 1.9, o.name, F * 2, { bold: true, anchor: 'middle', halo: '#ffffff', fill: '#14222b' })]; } }, ['tc', 'tr', 'bc']]] : [];
    let bb = aoi.bb;
    if (pts.length) bb = window.Geo.merge([bb].concat(pts.map(p => [p.lon, p.lat, p.lon, p.lat])));
    const fit = fitPanel(o, P[k], bb, [aoi], [], furniture(k, rows, title), around.length ? 1.3 : 1.1), v = fit.v;
    const content = [rect(P[k].x, P[k].y, P[k].w, P[k].h, { fill: around.length ? T.sea : T.land })];
    around.forEach(f => content.push(poly(project(v, f), landStyle)));
    if (o.shadow) (aoi.parts || [aoi]).forEach(f => content.push(poly(project(v, f).map(r => r.map(p => [p[0] + 0.9, p[1] + 0.9])), { fill: '#c3c8cd' })));
    content.push(...aoiShape(o, v, aoi, aoiStyle));
    if (sub.length && !(o.borderless && aoi.parts)) content.push({ t: 'clip', rings: project(v, aoi), items: sub.map(f => poly(project(v, f), { stroke: T.aoiLine, sw: 0.15 })) });
    content.push(...aoiShape(o, v, aoi, Object.assign({}, aoiStyle, { fill: null })));
    const marks = [], taken = fit.taken.slice(), dots = [];
    pts.forEach(p => {
      const [X, Y] = v.xy(p.lon, p.lat);
      marks.push(...marker(X, Y, F * 0.45, p.marker)); taken.push({ x: X - F * 0.6, y: Y - F * 0.6, w: F * 1.2, h: F * 1.2 }); dots.push([X, Y]);
    });
    /* sample labels: nearest free spot around each point, with a leader line when it has to move away */
    const placedBoxes = [], leads = [], leadPts = [], texts = [], B = P[k], h = F * 1.3;
    const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    const crosses = (p, q) => leads.some(([r, t]) => side(p, q, r) * side(p, q, t) < 0 && side(r, t, p) * side(r, t, q) < 0);
    const along = (p, q) => Array.from({ length: 25 }, (_, n) => [p[0] + (q[0] - p[0]) * n / 24, p[1] + (q[1] - p[1]) * n / 24]);
    const free = r => r.x > B.x + 0.4 && r.y > B.y + 0.4 && r.x + r.w < B.x + B.w - 0.4 && r.y + r.h < B.y + B.h - 0.4 && !taken.some(t => hit(t, r));
    const crowd = i => dots.filter(d => Math.hypot(d[0] - dots[i][0], d[1] - dots[i][1]) < F * 6).length;
    const near = (r, d) => [Math.max(r.x, Math.min(d[0], r.x + r.w)), Math.max(r.y, Math.min(d[1], r.y + r.h))];
    let hidden = 0;
    pts.map((p, i) => i).filter(i => pts[i].label && !pts[i].hide).sort((p, q) => crowd(q) - crowd(p)).forEach(i => {
      const p = pts[i], d = dots[i], f = F * (p.fs || 1), h = f * 1.3, w = textWidth(p.label, f, { bold: true, serif: o.serif }) + 1;
      let best;
      for (const strict of [true, false]) {
        for (const k of strict ? [0.8, 1.6, 2.6, 4, 5.5, 7.5, 9] : [0.8, 1.6, 2.6, 4, 5.5, 7.5, 10, 13, 17]) {
          for (const deg of [0, -45, 45, 180, -135, 135, -90, 90, -22, 22, 158, -158, -68, 68, 112, -112]) {
            const c = Math.cos(deg * D2R), sn = Math.sin(deg * D2R);
            const r = { x: d[0] + c * F * k - w * (1 - c) / 2, y: d[1] + sn * F * k - h * (1 - sn) / 2, w, h };
            if (!free(r)) continue;
            const end = near(r, d);
            if (strict && (crosses(d, end) || leadPts.some(q => has(r, q)) || along(d, end).some(q => placedBoxes.some(t => has(t, q))))) continue;
            best = { r, end, far: k > 1 }; break;
          }
          if (best) break;
        }
        if (best) break;
      }
      if (!best) { /* very dense: take the closest free place anywhere on the panel */
        let min = Infinity;
        for (let y = B.y + 0.5; y < B.y + B.h - h; y += h / 2) for (let x = B.x + 0.5; x < B.x + B.w - w; x += 1) {
          const r = { x, y, w, h }, dist = Math.hypot(x + w / 2 - d[0], y + h / 2 - d[1]);
          if (dist < min && free(r)) { min = dist; best = { r, end: near(r, d), far: true }; }
        }
      }
      if (!best) { hidden++; return; }
      const r = best.r;
      taken.push(r); placedBoxes.push(r);
      if (best.far) { leads.push([d, best.end]); leadPts.push(...along(d, best.end)); }
      if (p.box) texts.push(rect(r.x, r.y, r.w, r.h, { fill: '#ffffff', stroke: p.marker.fill, sw: 0.2 }));
      texts.push(text(r.x + 0.5, r.y + f * 0.98, p.label, f, { bold: true, halo: '#ffffff', fill: '#111111' }));
    });
    marks.unshift(...leads.map(([p, q]) => line(p, q, { stroke: '#333333', sw: 0.18 })));
    marks.push(...texts);
    hiddenLabels = hidden;
    if (sub.length) content.push(...districtLabels(Object.assign({}, o, { neighbours: true }), v, sub, [], taken, leadPts));
    if (around.length && o.neighbours) content.push(...districtLabels(o, v, around, [], taken, fit.strong.concat(leadPts)));
    content.push(...marks);
    const over = [...drawPlaced(fit), ...badge(k)];
    const restyle = list => list.forEach(it => {
      if (it.t === 'clip') restyle(it.items);
      else if (it.t === 'text') { if (!o.halo) delete it.halo; else { it.halo = o.haloColor; it.haloW = o.haloW; } }
    });
    restyle(content); restyle(over);
    panels[k] = { v, content, over };
  };

  /* custom mode: a country / division / district panel around the study area */
  const unitPanel = (k, c) => {
    const b = P[k], bd = c.level === 'country', f = bd ? data.bangladesh : c.f;
    const rows = [{ label: c.label, style: bd ? { fill: T.land, stroke: T.border, sw: 0.25 } : unitStyle }];
    if (c.mark) rows.push({ label: c.mark.label, style: unitStyle });
    if (input.extra) rows.push({ label: o.extraName || input.extra.n, style: { fill: T.extra, stroke: '#ffffff', sw: 0.15 } });
    rows.push({ label: o.name, style: aoiStyle });
    const fit = fitPanel(o, b, f.bb, [aoi], [f], furniture(k, rows), 1.08), v = fit.v;
    const content = [rect(b.x, b.y, b.w, b.h, { fill: T.sea })];
    data.world.forEach(w => { if (w.i !== 'BGD') content.push(poly(project(v, w), { fill: '#e9e9e6', stroke: '#b5b3ad', sw: 0.12 })); });
    content.push(poly(project(v, data.bangladesh), { fill: T.land, stroke: '#4d4a44', sw: 0.22 }));
    if (!bd) c.peers.forEach(p => content.push(poly(project(v, p), landStyle)));
    if (!bd) content.push(poly(project(v, f), unitStyle));
    c.subs.forEach(p => content.push(poly(project(v, p), { stroke: bd ? T.border : T.distLine, sw: bd ? 0.12 : 0.15 })));
    if (c.mark) content.push(poly(project(v, c.mark.f), unitStyle));
    if (input.extra) content.push(poly(project(v, input.extra), { fill: T.extra, stroke: '#ffffff', sw: 0.15 }));
    content.push(...aoiShape(o, v, aoi, Object.assign({}, aoiStyle, bd ? { sw: 0.25, dash: null } : {})));
    const sq = c.next && boxAround(v, c.next.bb, 2.5); /* no box when the panel does not hold the next place */
    if (sq) content.push(rect(sq.x, sq.y, sq.w, sq.h, { stroke: T.box, sw: 0.5 }));
    if (!bd && c.subs.length) content.push(...districtLabels(Object.assign({}, o, { neighbours: true, unitWord: '' }), v, c.subs, [], fit.taken, fit.strong));
    panels[k] = { v, content, sq, over: [...drawPlaced(fit), ...badge(k)] };
  };
  if (multi) present.forEach((k, i) => multi[i].detail ? detail(k) : unitPanel(k, multi[i]));
  else {
  detail('a');

  /* panel b: district(s), or the country in world mode */
  if (P.b) {
    const world = loc.mode === 'world';
    const focus = world ? [loc.country] : loc.parents;
    const bb = window.Geo.merge(focus.map(f => f.bb).concat([aoi.bb]));
    const rows = [{ label: world ? countryName : (unitName.length < 30 ? unitLabel : word), style: unitStyle }];
    if (input.extra) rows.push({ label: o.extraName || input.extra.n, style: { fill: T.extra, stroke: '#ffffff', sw: 0.15 } });
    rows.push({ label: o.name, style: aoiStyle });
    const fit = fitPanel(o, P.b, bb, [aoi], focus, furniture('b', rows), 1.08), v = fit.v;
    const content = [rect(P.b.x, P.b.y, P.b.w, P.b.h, { fill: world ? T.sea : T.land })];
    if (world) data.world.forEach(f => content.push(poly(project(v, f), landStyle)));
    else {
      if (!loc.inBD) data.world.forEach(f => content.push(poly(project(v, f), landStyle)));
      loc.units.forEach(f => content.push(poly(project(v, f), loc.inBD || loc.mode === 'custom' ? landStyle : unitStyle)));
    }
    focus.forEach(f => content.push(poly(project(v, f), unitStyle)));
    if (input.extra) content.push(poly(project(v, input.extra), { fill: T.extra, stroke: '#ffffff', sw: 0.15 }));
    content.push(...aoiShape(o, v, aoi, aoiStyle));
    const sq = boxAround(v, aoi.bb, 2.5);
    content.push(rect(sq.x, sq.y, sq.w, sq.h, { stroke: T.box, sw: 0.5 }));
    if (!world) content.push(...districtLabels(o, v, loc.units, loc.parents, fit.taken, fit.strong));
    panels.b = { v, content, sq, over: [...drawPlaced(fit), ...badge('b')] };
  }

  /* panel c: whole country, or the world */
  if (P.c) {
    const world = loc.mode === 'world' || !loc.country;
    const worldBox = [-170, -56, 180, 80];
    const bb = world ? worldBox : loc.country.bb;
    const rows = [];
    if (!world) rows.push({ label: countryName, style: { fill: T.land, stroke: T.border, sw: 0.25 } });
    else rows.push({ label: countryName, style: unitStyle });
    if (!world && !input.isDistrict) rows.push({ label: loc.mode === 'bd' && unitName.length < 30 ? unitLabel : word, style: unitStyle });
    rows.push({ label: o.name, style: aoiStyle });
    const marks = world ? [aoi] : loc.parents;
    const fit = fitPanel(o, P.c, bb, marks, world ? [] : [loc.country], furniture('c', rows), world ? 1.0 : 1.06), v = fit.v;
    const content = [rect(P.c.x, P.c.y, P.c.w, P.c.h, { fill: T.sea })];
    data.world.forEach(f => {
      if (!world && loc.inBD && f.i === 'BGD') return;
      content.push(poly(project(v, f), world ? landStyle : { fill: '#e9e9e6', stroke: '#b5b3ad', sw: 0.12 }));
    });
    if (world) content.push(poly(project(v, loc.country), unitStyle));
    else {
      content.push(poly(project(v, loc.country), { fill: T.land, stroke: '#4d4a44', sw: 0.22 }));
      if (loc.inBD) data.districts.forEach(f => content.push(poly(project(v, f), { stroke: T.border, sw: 0.1 })));
      loc.parents.forEach(f => content.push(poly(project(v, f), unitStyle)));
    }
    content.push(...aoiShape(o, v, aoi, Object.assign({}, aoiStyle, { sw: 0.25, dash: null })));
    const sq = boxAround(v, world ? aoi.bb : window.Geo.merge(loc.parents.map(f => f.bb)), 2.5);
    content.push(rect(sq.x, sq.y, sq.w, sq.h, { stroke: T.box, sw: 0.5 }));
    if (!world && loc.inBD && o.neighbours) {
      [['India', 88.45, 26.0], ['India', 92.0, 23.6], ['India', 90.9, 25.65], ['Myanmar', 92.75, 21.0], ['Bay of|Bengal', 90.3, 21.15]].forEach(([s, lon, lat]) => {
        const p = v.xy(lon, lat);
        s.split('|').forEach((part, n) => {
          const w = textWidth(part, F * 0.8, { italic: true, serif: o.serif }), r = { x: p[0] - w / 2, y: p[1] - F + n * F * 1.1, w, h: F * 1.1 };
          if (r.x > P.c.x && r.x + w < P.c.x + P.c.w && r.y > P.c.y && r.y + r.h < P.c.y + P.c.h && !fit.taken.some(t => hit(t, r)))
            content.push(text(p[0], p[1] + n * F * 1.1, part, F * 0.8, { italic: true, anchor: 'middle', fill: s.startsWith('Bay') ? '#2b5f7d' : '#55524c', halo: '#ffffff' }));
        });
      });
    }
    panels.c = { v, content, sq, over: [...drawPlaced(fit), ...badge('c')] };
  }

  }

  present.forEach(k => finish(k, panels[k].v, panels[k].content, []));
  if (o.connectors && multi) {
    /* join each wider panel to the next closer one; skip a line that would cross a third panel */
    const order = present.map((k, i) => ({ k, rank: multi[i].rank })).sort((p, q) => p.rank - q.rank);
    order.slice(1).forEach((q, i) => {
      const from = order[i].k, to = q.k;
      if (!panels[from].sq || order[i].rank === q.rank) return;
      const lines = connectors(panels[from].sq, P[from], P[to], T.box);
      const crosses = lines.some(l => present.some(k => k !== from && k !== to && Array.from({ length: 60 }, (_, n) => {
        const [p, r] = l.rings[0], x = p[0] + (r[0] - p[0]) * n / 59, y = p[1] + (r[1] - p[1]) * n / 59;
        return has(P[k], [x, y]);
      }).some(Boolean)));
      if (!crosses) items.push(...lines);
    });
  } else if (o.connectors) {
    if (P.b) items.push(...connectors(panels.b.sq, P.b, P.a, T.box));
    if (P.c) { const to = P.b ? 'b' : 'a'; items.push(...connectors(panels.c.sq, P.c, P[to], T.box)); }
  }
  present.forEach(k => items.push(...panels[k].over));
  if (o.title) items.push(text(W / 2, F * 1.9, o.title, F * 1.6, { bold: true, anchor: 'middle' }));
  if (o.credit) items.push(text(W - 1.5, figH + F * 1.1, o.credit, F * 0.9, { fill: '#555555', anchor: 'middle', italic: true }));
  if (o.credit) { const c = items[items.length - 1]; c.x = W - 2 - textWidth(o.credit, F * 0.9, { italic: true, serif: o.serif }) / 2; }

  const desc = { a: o.name, b: unitLabel, c: loc.mode === 'world' ? 'the world' : countryName };
  if (multi) present.forEach((k, i) => desc[k] = multi[i].detail ? o.name : multi[i].label);
  /* share of the figure covered by the study area: used to recommend a design */
  const va = panels[(multi && present[multi.findIndex(m => m.detail)]) || 'a'].v, p0 = va.xy(aoi.bb[0], aoi.bb[3]), p1 = va.xy(aoi.bb[2], aoi.bb[1]);
  return { w: W, h: H, items, serif: o.serif,
    caption: 'Figure 1. Location of the study area: ' + seq.map(k => (count > 1 ? names[k] + ' ' : '') + desc[k]).join('; ') + '.',
    info: { hiddenLabels, mode: loc.mode, parents: unitName, country: countryName, area: window.Geo.areaKm2(aoi), bbox: aoi.bb,
      fill: (p1[0] - p0[0]) * (p1[1] - p0[1]) / (W * H),
      scales: Object.fromEntries(present.map(k => [k, panels[k].v.s / kmPerUnit(panels[k].v.midLat)])) } };
}

window.MapMaker = { compose, THEMES, LAYOUTS, DESIGNS, locate, fontCss, textWidth, coordLabel };
})();
