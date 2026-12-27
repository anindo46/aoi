/* export.js - the same scene is written to canvas (preview/PNG/TIFF), SVG and vector PDF. */
(function () {
'use strict';
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const fontKey = (serif, it) => (serif ? 'serif' : 'sans') + (it.bold ? 'B' : it.italic ? 'I' : '');

async function loadFonts() {
  const jobs = [];
  for (const [key, data] of Object.entries(window.FONTS)) {
    const fam = key.startsWith('serif') ? 'MapSerif' : 'MapSans';
    const face = new FontFace(fam, b64(data), { weight: key.endsWith('B') ? 'bold' : 'normal', style: key.endsWith('I') ? 'italic' : 'normal' });
    document.fonts.add(face); jobs.push(face.load());
  }
  await Promise.all(jobs);
}

/* ---------- canvas ---------- */
function draw(ctx, scene, k) {
  ctx.save(); ctx.scale(k, k); ctx.lineJoin = 'round';
  const walk = items => {
    for (const it of items) {
      if (it.t === 'clip') { ctx.save(); ctx.beginPath();
        if (it.rings) { for (const r of it.rings) { r.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); } }
        else ctx.rect(it.x, it.y, it.w, it.h);
        ctx.clip('evenodd'); walk(it.items); ctx.restore(); }
      else if (it.t === 'path') {
        ctx.beginPath();
        for (const r of it.rings) { r.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (it.closed) ctx.closePath(); }
        if (it.fill) { ctx.fillStyle = it.fill; ctx.fill('evenodd'); }
        if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.sw; ctx.setLineDash(it.dash || []); ctx.stroke(); ctx.setLineDash([]); }
      } else {
        ctx.save(); ctx.translate(it.x, it.y); if (it.rot) ctx.rotate(it.rot * Math.PI / 180);
        /* draw glyphs at 100 px and scale down: avoids hinting errors at tiny sizes */
        ctx.scale(it.size / 100, it.size / 100);
        ctx.font = window.MapMaker.fontCss({ bold: it.bold, italic: it.italic, serif: scene.serif }, 100);
        ctx.textAlign = it.anchor === 'middle' ? 'center' : 'left';
        if (it.halo) { ctx.strokeStyle = it.halo; ctx.lineWidth = 100 * (it.haloW || 0.26); ctx.strokeText(it.s, 0, 0); }
        ctx.fillStyle = it.fill; ctx.fillText(it.s, 0, 0); ctx.restore();
      }
    }
  };
  walk(scene.items); ctx.restore();
}
function raster(scene, dpi) {
  const k = dpi / 25.4, c = document.createElement('canvas');
  c.width = Math.round(scene.w * k); c.height = Math.round(scene.h * k);
  if (c.width * c.height > 180e6 || c.width > 16000 || c.height > 16000)
    throw new Error('That size is too large for the browser (' + c.width + ' × ' + c.height + ' px). Use a lower DPI, or download PDF/SVG, which are sharp at any size.');
  const ctx = c.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('The browser could not create an image this large. Use a lower DPI.');
  draw(ctx, scene, c.width / scene.w);
  return c;
}

/* ---------- PNG with the DPI stored in the file ---------- */
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
async function png(scene, dpi) {
  const c = raster(scene, dpi);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('PNG creation failed. Use a lower DPI.');
  const u = new Uint8Array(await blob.arrayBuffer()), ch = new Uint8Array(21), dv = new DataView(ch.buffer);
  const ppm = Math.round(dpi / 0.0254);
  dv.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1;
  dv.setUint32(17, crc32(ch.subarray(4, 17)));
  return new Blob([u.subarray(0, 33), ch, u.subarray(33)], { type: 'image/png' });
}

const deflate = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());

/* ---------- TIFF (RGB, deflate) ---------- */
async function tiff(scene, dpi) {
  const c = raster(scene, dpi), w = c.width, h = c.height, ctx = c.getContext('2d');
  const rows = 256, strips = [];
  for (let y = 0; y < h; y += rows) {
    const d = ctx.getImageData(0, y, w, Math.min(rows, h - y)).data, rgb = new Uint8Array(d.length / 4 * 3);
    for (let i = 0, j = 0; i < d.length; i += 4) { rgb[j++] = d[i]; rgb[j++] = d[i + 1]; rgb[j++] = d[i + 2]; }
    strips.push(await deflate(rgb));
  }
  const n = strips.length, tags = 12, ifd = 8, extra = ifd + 2 + tags * 12 + 4;
  const bitsAt = extra, resAt = bitsAt + 6, offAt = resAt + 16, lenAt = offAt + 4 * n, dataAt = lenAt + 4 * n;
  const head = new Uint8Array(dataAt), dv = new DataView(head.buffer);
  head.set([73, 73, 42, 0]); dv.setUint32(4, ifd, true); dv.setUint16(ifd, tags, true);
  let p = ifd + 2;
  const tag = (id, type, count, val) => { dv.setUint16(p, id, true); dv.setUint16(p + 2, type, true); dv.setUint32(p + 4, count, true);
    if (type === 3 && count === 1) dv.setUint16(p + 8, val, true); else dv.setUint32(p + 8, val, true); p += 12; };
  let off = dataAt;
  strips.forEach((s, i) => { dv.setUint32(offAt + 4 * i, off, true); dv.setUint32(lenAt + 4 * i, s.length, true); off += s.length; });
  tag(256, 4, 1, w); tag(257, 4, 1, h); tag(258, 3, 3, bitsAt); tag(259, 3, 1, 8); tag(262, 3, 1, 2);
  tag(273, 4, n, n === 1 ? dataAt : offAt); tag(277, 3, 1, 3); tag(278, 4, 1, rows); tag(279, 4, n, n === 1 ? strips[0].length : lenAt);
  tag(282, 5, 1, resAt); tag(283, 5, 1, resAt + 8); tag(296, 3, 1, 2);
  [8, 8, 8].forEach((v, i) => dv.setUint16(bitsAt + 2 * i, v, true));
  dv.setUint32(resAt, dpi, true); dv.setUint32(resAt + 4, 1, true); dv.setUint32(resAt + 8, dpi, true); dv.setUint32(resAt + 12, 1, true);
  return new Blob([head, ...strips], { type: 'image/tiff' });
}

/* ---------- SVG ---------- */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n2 = v => +v.toFixed(3);
function svg(scene) {
  let defs = '', id = 0;
  const fam = scene.serif ? "'Times New Roman', 'Liberation Serif', Times, serif" : "Arial, Helvetica, 'Liberation Sans', sans-serif";
  const walk = items => items.map(it => {
    if (it.t === 'clip') { const c = 'clip' + (++id);
      defs += `<clipPath id="${c}">` + (it.rings ? `<path clip-rule="evenodd" d="${it.rings.map(r => 'M' + r.map(p => n2(p[0]) + ' ' + n2(p[1])).join('L') + 'Z').join('')}"/>`
        : `<rect x="${n2(it.x)}" y="${n2(it.y)}" width="${n2(it.w)}" height="${n2(it.h)}"/>`) + '</clipPath>';
      return `<g clip-path="url(#${c})">\n${walk(it.items)}</g>`; }
    if (it.t === 'path') {
      const d = it.rings.map(r => 'M' + r.map(p => n2(p[0]) + ' ' + n2(p[1])).join('L') + (it.closed ? 'Z' : '')).join('');
      if (!d) return '';
      return `<path d="${d}" fill="${it.fill || 'none'}"${it.fill ? ' fill-rule="evenodd"' : ''}` +
        (it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw}" stroke-linejoin="round"` : '') + (it.stroke && it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : '') + '/>';
    }
    const at = `x="${n2(it.x)}" y="${n2(it.y)}" font-size="${n2(it.size)}"` + (it.anchor === 'middle' ? ' text-anchor="middle"' : '') +
      (it.bold ? ' font-weight="bold"' : '') + (it.italic ? ' font-style="italic"' : '') + (it.rot ? ` transform="rotate(${it.rot} ${n2(it.x)} ${n2(it.y)})"` : '');
    /* halo as a separate element so that Illustrator / Inkscape show it correctly */
    return (it.halo ? `<text ${at} fill="none" stroke="${it.halo}" stroke-width="${n2(it.size * (it.haloW || 0.26))}" stroke-linejoin="round">${esc(it.s)}</text>\n` : '') +
      `<text ${at} fill="${it.fill}">${esc(it.s)}</text>`;
  }).join('\n') + '\n';
  const body = walk(scene.items);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n2(scene.w)}mm" height="${n2(scene.h)}mm" viewBox="0 0 ${n2(scene.w)} ${n2(scene.h)}" font-family="${fam}">\n<defs>${defs}</defs>\n${body}</svg>\n`;
}

/* ---------- PDF with embedded TrueType fonts ---------- */
function parseFont(u) {
  const dv = new DataView(u.buffer), t = {};
  for (let i = 0; i < dv.getUint16(4); i++) { const o = 12 + 16 * i; t[String.fromCharCode(...u.subarray(o, o + 4))] = dv.getUint32(o + 8); }
  const upm = dv.getUint16(t.head + 18), nH = dv.getUint16(t.hhea + 34);
  const bbox = [36, 38, 40, 42].map(o => Math.round(dv.getInt16(t.head + o) * 1000 / upm));
  const asc = Math.round(dv.getInt16(t.hhea + 4) * 1000 / upm), desc = Math.round(dv.getInt16(t.hhea + 6) * 1000 / upm);
  let sub = 0;
  for (let i = 0; i < dv.getUint16(t.cmap + 2); i++) {
    const o = t.cmap + 4 + 8 * i, s = t.cmap + dv.getUint32(o + 4);
    if (dv.getUint16(o) === 3 && dv.getUint16(o + 2) === 1 && dv.getUint16(s) === 4) sub = s;
  }
  const seg = dv.getUint16(sub + 6) / 2, ends = sub + 14, starts = ends + 2 * seg + 2, deltas = starts + 2 * seg, ranges = deltas + 2 * seg;
  const gid = c => {
    for (let i = 0; i < seg; i++) {
      if (c > dv.getUint16(ends + 2 * i)) continue;
      const st = dv.getUint16(starts + 2 * i); if (c < st) return 0;
      const ro = dv.getUint16(ranges + 2 * i), d = dv.getInt16(deltas + 2 * i);
      if (!ro) return (c + d) & 0xffff;
      const g = dv.getUint16(ranges + 2 * i + ro + 2 * (c - st)); return g ? (g + d) & 0xffff : 0;
    }
    return 0;
  };
  const width = g => Math.round(dv.getUint16(t.hmtx + 4 * Math.min(g, nH - 1)) * 1000 / upm);
  return { gid, width, bbox, asc, desc, bytes: u };
}
const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const hex4 = v => v.toString(16).padStart(4, '0');

async function pdf(scene) {
  const K = 72 / 25.4, W = scene.w * K, H = scene.h * K, f = v => +v.toFixed(2);
  const X = x => f(x * K), Y = y => f(H - y * K);
  const fonts = {};
  const font = key => fonts[key] || (fonts[key] = Object.assign(parseFont(b64(window.FONTS[key])), { name: 'F' + (Object.keys(fonts).length + 1), used: new Map() }));
  const ops = ['1 j'];
  const walk = items => {
    for (const it of items) {
      if (it.t === 'clip') {
        ops.push('q');
        if (it.rings) { for (const r of it.rings) ops.push(r.map((p, i) => `${X(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' '), 'h'); ops.push('W* n'); }
        else ops.push(`${X(it.x)} ${Y(it.y + it.h)} ${f(it.w * K)} ${f(it.h * K)} re W n`);
        walk(it.items); ops.push('Q'); }
      else if (it.t === 'path') {
        const rings = it.rings.filter(r => r.length > 1);
        if (!rings.length || (!it.fill && !it.stroke)) continue;
        ops.push('q');
        if (it.fill) ops.push(rgb(it.fill) + ' rg');
        if (it.stroke) ops.push(rgb(it.stroke) + ' RG', f(it.sw * K) + ' w', `[${(it.dash || []).map(v => f(v * K)).join(' ')}] 0 d`);
        for (const r of rings) { ops.push(r.map((p, i) => `${X(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`).join(' ')); if (it.closed) ops.push('h'); }
        ops.push(it.fill && it.stroke ? 'B*' : it.fill ? 'f*' : 'S', 'Q');
      } else {
        const F = font(fontKey(scene.serif, it)), size = it.size * K;
        let code = '', w = 0;
        for (const ch of it.s) { const c = ch.codePointAt(0), g = F.gid(c > 0xffff ? 63 : c) || F.gid(63); F.used.set(g, c); code += hex4(g); w += F.width(g); }
        const a = -(it.rot || 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), shift = it.anchor === 'middle' ? w * size / 2000 : 0;
        const x = X(it.x) - cos * shift, y = Y(it.y) - sin * shift;
        const tm = `${cos.toFixed(4)} ${sin.toFixed(4)} ${(-sin).toFixed(4)} ${cos.toFixed(4)} ${f(x)} ${f(y)} Tm`;
        if (it.halo) ops.push('q', rgb(it.halo) + ' RG', f(size * (it.haloW || 0.26)) + ' w', 'BT', `/${F.name} ${f(size)} Tf`, '1 Tr', tm, `<${code}> Tj`, 'ET', 'Q');
        ops.push('q', rgb(it.fill) + ' rg', 'BT', `/${F.name} ${f(size)} Tf`, '0 Tr', tm, `<${code}> Tj`, 'ET', 'Q');
      }
    }
  };
  walk(scene.items);

  const enc = new TextEncoder(), objs = [];
  const add = body => { objs.push(body); return objs.length; };
  const stream = async (str, extra) => { const raw = typeof str === 'string' ? enc.encode(str) : str, z = await deflate(raw);
    return [`<< /Length ${z.length} /Filter /FlateDecode ${extra || ''}>>\nstream\n`, z, '\nendstream']; };
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); add('');
  const content = add(await stream(ops.join('\n')));
  let res = '';
  for (const [key, F] of Object.entries(fonts)) {
    const ps = 'Liberation' + (key.startsWith('serif') ? 'Serif' : 'Sans') + (key.endsWith('B') ? '-Bold' : key.endsWith('I') ? '-Italic' : '');
    const file = add(await stream(F.bytes, `/Length1 ${F.bytes.length} `));
    const fd = add(`<< /Type /FontDescriptor /FontName /${ps} /Flags ${key.endsWith('I') ? 68 : 4} /FontBBox [${F.bbox.join(' ')}] /ItalicAngle ${key.endsWith('I') ? -12 : 0} /Ascent ${F.asc} /Descent ${F.desc} /CapHeight 700 /StemV 80 /FontFile2 ${file} 0 R >>`);
    const gl = [...F.used.keys()].sort((a, b) => a - b);
    const cid = add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${ps} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${fd} 0 R /CIDToGIDMap /Identity /W [${gl.map(g => g + ' [' + F.width(g) + ']').join(' ')}] >>`);
    let cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for (let i = 0; i < gl.length; i += 100) { const part = gl.slice(i, i + 100);
      cmap += part.length + ' beginbfchar\n' + part.map(g => `<${hex4(g)}> <${hex4(Math.min(F.used.get(g), 0xffff))}>`).join('\n') + '\nendbfchar\n'; }
    const tu = add(await stream(cmap + 'endcmap CMapName currentdict /CMap defineresource pop end end'));
    const top = add(`<< /Type /Font /Subtype /Type0 /BaseFont /${ps} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`);
    res += `/${F.name} ${top} 0 R `;
  }
  objs[2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Contents ${content} 0 R /Resources << /Font << ${res}>> >> >>`;

  const chunks = [], offs = []; let len = 0;
  const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; chunks.push(u); len += u.length; };
  put('%PDF-1.6\n%\u00e2\u00e3\u00cf\u00d3\n');
  objs.forEach((o, i) => { offs.push(len); put(`${i + 1} 0 obj\n`); (Array.isArray(o) ? o : [o]).forEach(put); put('\nendobj\n'); });
  const xref = len;
  put(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

window.Export = { loadFonts, draw, raster, png, tiff, svg, pdf };
})();
