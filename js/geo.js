/* geo.js - reading shapefiles (zip or loose files), reprojection to WGS 84, geometry helpers.
   Everything runs in the browser; no file is uploaded anywhere. */
(function () {
'use strict';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

async function inflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), out = {};
  let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a valid ZIP file.');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const at = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith('/') || name.includes('__MACOSX')) continue;
    if (!/\.(shp|dbf|prj|cpg|geojson|json|kml)$/i.test(name)) continue;
    const start = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true);
    const data = u8.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error('Unsupported ZIP compression. Please re-zip the files.');
    out[name] = method === 8 ? await inflate(data) : data;
  }
  return out;
}

function parseShp(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), recs = [];
  if (u8.length < 100 || dv.getInt32(0) !== 9994) throw new Error('The .shp file is damaged.');
  let o = 100;
  while (o + 8 <= u8.length) {
    const len = dv.getInt32(o + 4) * 2, c = o + 8; o = c + len;
    const type = dv.getInt32(c, true);
    if (type === 0) { recs.push([]); continue; }
    if (type !== 5 && type !== 15 && type !== 25) throw new Error('The study area must be a POLYGON shapefile (this one holds points or lines).');
    const np = dv.getInt32(c + 36, true), nt = dv.getInt32(c + 40, true);
    const parts = []; for (let i = 0; i < np; i++) parts.push(dv.getInt32(c + 44 + 4 * i, true));
    parts.push(nt);
    const base = c + 44 + 4 * np, rings = [];
    for (let k = 0; k < np; k++) {
      const r = [];
      for (let j = parts[k]; j < parts[k + 1]; j++) r.push([dv.getFloat64(base + 16 * j, true), dv.getFloat64(base + 16 * j + 8, true)]);
      rings.push(r);
    }
    recs.push(rings);
  }
  return recs;
}
function parseDbf(u8, enc) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = dv.getUint32(4, true), h = dv.getUint16(8, true), rl = dv.getUint16(10, true);
  let dec; try { dec = new TextDecoder(enc || 'utf-8'); } catch (_) { dec = new TextDecoder(); }
  const fields = [];
  for (let o = 32; u8[o] !== 13 && o < h; o += 32) fields.push([dec.decode(u8.subarray(o, o + 11)).split('\0')[0], u8[o + 16]]);
  const out = [];
  for (let i = 0; i < n; i++) {
    let p = h + i * rl + 1; const d = {};
    for (const [k, l] of fields) { d[k] = dec.decode(u8.subarray(p, p + l)).replace(/\0/g, '').trim(); p += l; }
    out.push(d);
  }
  return out;
}

/* Inverse Transverse Mercator (Krueger series) */
function tmInverse(o) {
  const f = o.invf ? 1 / o.invf : 0, n = f / (2 - f);
  const A = o.a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const be = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480];
  const de = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15];
  let xi0 = 0;
  if (o.lat0) {
    const e = Math.sqrt(f * (2 - f)), s = Math.sin(o.lat0 * D2R);
    const t = Math.sinh(Math.atanh(s) - e * Math.atanh(e * s)), xp = Math.atan(t);
    xi0 = xp; al.forEach((a, i) => { xi0 += a * Math.sin(2 * (i + 1) * xp); });
  }
  return function (x, y) {
    const xi = (y * o.unit - o.fn * o.unit) / (o.k0 * A) + xi0, eta = (x * o.unit - o.fe * o.unit) / (o.k0 * A);
    let xp = xi, ep = eta;
    be.forEach((b, i) => { const j = 2 * (i + 1); xp -= b * Math.sin(j * xi) * Math.cosh(j * eta); ep -= b * Math.cos(j * xi) * Math.sinh(j * eta); });
    const chi = Math.asin(Math.sin(xp) / Math.cosh(ep)); let lat = chi;
    de.forEach((d, i) => { lat += d * Math.sin(2 * (i + 1) * chi); });
    return [o.lon0 + Math.atan2(Math.sinh(ep), Math.cos(xp)) * R2D, lat * R2D];
  };
}
function projectionFrom(prj, sample, warnings) {
  const looksGeo = Math.abs(sample[0]) <= 180 && Math.abs(sample[1]) <= 90;
  if (!prj) {
    if (!looksGeo) throw new Error('The .prj file is missing and the coordinates are not latitude/longitude. Please include the .prj file in the ZIP.');
    warnings.push('No .prj file: coordinates were assumed to be WGS 84 latitude/longitude.');
    return (x, y) => [x, y];
  }
  if (!/WGS[_ ]?(19)?84|ETRS|NAD[_ ]?83|North_American_1983/i.test(prj))
    warnings.push('The file uses a datum other than WGS 84. No datum shift is applied, so positions may be off by some hundreds of metres. Re-project to WGS 84 in your GIS for exact results.');
  const num = (k, d) => { const m = prj.match(new RegExp('PARAMETER\\["' + k + '",\\s*([-0-9.eE]+)', 'i')); return m ? +m[1] : d; };
  if (!/^\s*PROJ(CS|CRS)/i.test(prj)) return (x, y) => [x, y];
  if (/Mercator_Auxiliary_Sphere|Pseudo.?Mercator|Popular.?Visuali/i.test(prj))
    return (x, y) => [x / 6378137 * R2D, (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) * R2D];
  if (/Transverse_Mercator|Gauss_Kruger/i.test(prj)) {
    const s = prj.match(/SPHEROID\["[^"]*",\s*([0-9.]+),\s*([0-9.]+)/i) || [0, 6378137, 298.257223563];
    const units = [...prj.matchAll(/UNIT\["[^"]*",\s*([0-9.]+)/gi)];
    return tmInverse({ a: +s[1], invf: +s[2], lon0: num('Central_Meridian', 0), lat0: num('Latitude_Of_Origin', 0),
      k0: num('Scale_Factor', 1), fe: num('False_Easting', 0), fn: num('False_Northing', 0), unit: units.length ? +units[units.length - 1][1] : 1 });
  }
  throw new Error('This map projection is not supported. Please export your study area as WGS 84 (EPSG:4326) or UTM.');
}

const NAME_KEYS = [/^adm(in)?4.*(name|en)/i, /^name_?4$/i, /^adm(in)?3.*(name|en)/i, /^name_?3$/i, /upaz|thana/i,
  /^adm(in)?2.*(name|en)/i, /^name_?2$/i, /dist/i, /^(name|nam|english_nam)/i, /name/i];
function guessName(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]).filter(k => !/pcod|code|_id|date/i.test(k));
  for (const re of NAME_KEYS) {
    const k = keys.find(k => re.test(k));
    if (k) { const v = [...new Set(rows.map(r => r[k]).filter(v => v && isNaN(+v)))]; if (v.length === 1) return v[0]; }
  }
  return '';
}

function unitName(row) {
  if (!row) return '';
  const keys = Object.keys(row).filter(k => !/pcod|code|_id|date/i.test(k));
  for (const re of NAME_KEYS) {
    const k = keys.find(k => re.test(k) && row[k] && isNaN(+row[k])); if (k) return row[k];
  }
  return '';
}

/* feature = {n: name, rings: [[[lon,lat],...]], bb: [w,s,e,n], rb: [ring boxes]} */
function ringBox(r) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; }
  return [a, b, c, d];
}
function merge(boxes) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const x of boxes) { a = Math.min(a, x[0]); b = Math.min(b, x[1]); c = Math.max(c, x[2]); d = Math.max(d, x[3]); }
  return [a, b, c, d];
}
function feature(n, rings, extra) {
  const rb = rings.map(ringBox);
  return Object.assign({ n, rings, rb, bb: merge(rb) }, extra || {});
}
function inside(f, x, y) {
  if (x < f.bb[0] || x > f.bb[2] || y < f.bb[1] || y > f.bb[3]) return false;
  let c = false;
  for (let k = 0; k < f.rings.length; k++) {
    const b = f.rb[k]; if (y < b[1] || y > b[3] || x > b[2]) continue;
    const r = f.rings[k];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}
/* area on the WGS 84 ellipsoid (authalic sphere), km2 */
function areaKm2(f) {
  const e = 0.0818191908426, e2 = e * e;
  const q = s => (1 - e2) * (s / (1 - e2 * s * s) + Math.atanh(e * s) / e);
  const qp = q(1), R = 6371.0071809;
  let total = 0;
  for (const r of f.rings) {
    let s = 0;
    for (let i = 0; i < r.length - 1; i++) {
      const b1 = q(Math.sin(r[i][1] * D2R)) / qp, b2 = q(Math.sin(r[i + 1][1] * D2R)) / qp;
      s += (r[i + 1][0] - r[i][0]) * D2R * (b1 + b2) / 2;
    }
    total += s * R * R;   /* holes have the opposite direction and subtract */
  }
  return Math.abs(total);
}

/* Read user files (zip, shp+dbf+prj, or GeoJSON) into one feature */
async function readFiles(list) {
  let files = {};
  for (const file of list) {
    const buf = await file.arrayBuffer();
    if (/\.zip$/i.test(file.name)) Object.assign(files, await unzip(buf));
    else files[file.name] = new Uint8Array(buf);
  }
  const names = Object.keys(files), warnings = [];
  const text = u => new TextDecoder().decode(u);
  const shps = names.filter(n => /\.shp$/i.test(n));
  let rings = [], rows = [], base = '', units = null;
  if (shps.length) {
    if (shps.length > 1) warnings.push('More than one shapefile found; only "' + shps[0] + '" was used.');
    const shp = shps[0], stem = shp.slice(0, -4).toLowerCase();
    const side = ext => names.find(n => n.toLowerCase() === stem + ext);
    const recs = parseShp(files[shp]).flat();
    if (!recs.length) throw new Error('The shapefile has no polygons.');
    const prj = side('.prj') ? text(files[side('.prj')]) : '';
    const tr = projectionFrom(prj, recs[0][0], warnings);
    const perRecord = parseShp(files[shp]).map(rec => rec.map(r => r.map(p => tr(p[0], p[1]))));
    rings = perRecord.flat();
    if (side('.dbf')) rows = parseDbf(files[side('.dbf')], side('.cpg') ? text(files[side('.cpg')]).trim() : 'utf-8');
    units = perRecord.map((g, i) => g.length ? feature(unitName(rows[i]) || 'Unit ' + (i + 1), g) : null).filter(Boolean);
    base = shp.split('/').pop().slice(0, -4);
  } else if (names.some(n => /\.kml$/i.test(n))) {
    const g = names.find(n => /\.kml$/i.test(n));
    const doc = new DOMParser().parseFromString(text(files[g]), 'text/xml');
    for (const poly of doc.getElementsByTagName('Polygon'))
      for (const c of poly.getElementsByTagName('coordinates'))
        rings.push(c.textContent.trim().split(/\s+/).map(t => t.split(',').slice(0, 2).map(Number)));
    base = g.split('/').pop().slice(0, -4);
  } else {
    const g = names.find(n => /\.(geo)?json$/i.test(n));
    if (!g) throw new Error('No map file found. Upload a ZIP (.shp + .dbf + .prj), GeoJSON or KML.');
    const j = JSON.parse(text(files[g]));
    for (const ft of j.features || [j]) {
      const geom = ft.geometry || ft;
      if (geom.type === 'Polygon') rings.push(...geom.coordinates);
      else if (geom.type === 'MultiPolygon') rings.push(...geom.coordinates.flat());
      rows.push(ft.properties || {});
    }
    base = g.split('/').pop().replace(/\.(geo)?json$/i, '');
  }
  if (!rings.length) throw new Error('No polygons found in the file.');
  if (rings.some(r => r.some(p => !isFinite(p[0]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)))
    throw new Error('Coordinates fall outside the globe. Check that the .prj file matches the data.');
  const name = guessName(rows) || base.replace(/[_-]+/g, ' ');
  return { feature: feature(name, rings), warnings, units };
}

let cache, areas;
const RENAME = { Bogra: 'Bogura', Chittagong: 'Chattogram', Comilla: 'Cumilla', Jessore: 'Jashore', Barisal: 'Barishal', Nawabganj: 'Chapai Nawabganj', Brahamanbaria: 'Brahmanbaria', Maulvibazar: 'Moulvibazar' };
const modern = n => RENAME[n] || n;
function decode(g, prec) {
  return g.map(a => {
    const r = []; let x = 0, y = 0;
    for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; r.push([x / prec, y / prec]); }
    return r;
  });
}
function builtin() {
  if (cache) return cache;
  const dec = (list, prec) => list.map(o => feature(o.n, decode(o.g, prec), { d: o.d, c: o.c, i: o.i }));
  const G = window.GEO;
  const districts = dec(G.districts, 1e5);
  districts.forEach(f => { f.old = f.n; f.bn = (G.districtBn || {})[f.n] || ''; f.n = modern(f.n); });
  return (cache = { districts, bangladesh: dec(G.bangladesh, 1e5)[0], world: dec(G.world, 1e4) });
}
/* every searchable unit: districts, upazilas / city thanas, unions. Geometry is decoded on first use. */
function catalogue() {
  if (areas) return areas;
  const mk = (id, type, n, bn, d, u, old, get) => { let f; return { id, type, n, bn, d, u, old, get f() { return f || (f = get()); } }; };
  const G = window.GEO;
  areas = builtin().districts.map(f => mk('D|' + f.n, 'District', f.n, f.bn, f.n, '', f.old, () => f));
  const seen = {};
  const add = (list, type) => list.forEach(o => {
    const t = type || o.k, d = modern(o.d);
    let id = t[0] + '|' + o.n + '|' + (o.u || '') + '|' + d;
    seen[id] = (seen[id] || 0) + 1; if (seen[id] > 1) id += '|' + seen[id];
    areas.push(mk(id, t, o.n, o.bn, d, o.u || '', '', () => feature(o.n, decode(o.g, 1e5))));
  });
  add(G.upazilas); add(G.unions, 'Union');
  return areas;
}

window.Geo = { readFiles, builtin, catalogue, feature, inside, areaKm2, merge };
})();
