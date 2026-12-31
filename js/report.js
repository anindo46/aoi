/* StudyMap Studio: export report. © 2026 Anindo Paul Sourav */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var GROUPS = [['district', 'Exports by district'], ['upazila', 'Top upazilas / thanas'], ['division', 'Exports by division'], ['format', 'File format'], ['dpi', 'DPI'], ['panels', 'Panels'], ['layout', 'Layout'], ['date', 'Exports over time']];
  var COLORS = ['#14324d', '#a8322a', '#0f766e', '#e0975a', '#6d3fc0', '#1565c0', '#a35a00', '#2e7d32', '#ad1457', '#546e7a'];
  var src = 'all', type = 'bar', range = 'life', raw = {}, data = {}, totals = null, ask = 0, denied = false;
  var RANGES = { today: 'Today', week: 'Last 7 days', month: 'This month', life: 'Lifetime' };
  function day(back) {
    var d = new Date(); d.setDate(d.getDate() - (back || 0));
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  var online = function () { return window.firebase && firebase.apps.length ? firebase.database() : null; };
  var local = function () { try { return JSON.parse(localStorage.getItem('studymap.report')) || {}; } catch (e) { return {}; } };

  /* আজকের তারিখের নিচে গোনা: এই ডিভাইসে আর online-এ */
  function count(rec) {
    var mine = local(), db = online(), today = day(), m = mine[today] = mine[today] || {};
    Object.keys(rec).forEach(function (g) {
      if (!rec[g]) return;
      var k = String(rec[g]).replace(/[.#$\/\[\]]/g, ' ').slice(0, 40);
      (m[g] = m[g] || {})[k] = (m[g][k] || 0) + 1;
      if (db) db.ref('studymap/stats/report/' + today + '/' + g + '/' + k).set(firebase.database.ServerValue.increment(1)).catch(function () { denied = true; });
    });
    try { localStorage.setItem('studymap.report', JSON.stringify(mine)); } catch (err) {}
  }
  document.addEventListener('click', function (e) {
    var a = e.target;
    if (a.tagName !== 'A' || !a.hasAttribute('download') || a.href.indexOf('blob:') !== 0) return;
    var f = a.download, on = document.querySelector('#panels button.on'), lay = $('layout'), dpi = f.match(/_(\d+)dpi\./);
    var area = (window.smArea && window.smArea()) || {};
    count({ district: area.district, upazila: area.upazila && area.district ? area.upazila + ', ' + area.district : area.upazila, division: area.division, format: f.split('.').pop().toUpperCase(), dpi: dpi && dpi[1], panels: on && on.dataset.n,
      layout: lay.selectedIndex >= 0 && lay.options[lay.selectedIndex].text });
  }, true);
  /* প্রতি ট্যাবে দিনে একবার visit; Firebase চালু হওয়া পর্যন্ত অপেক্ষা */
  var tries = 0, wait = setInterval(function () {
    if (!online() && ++tries < 30) return;
    clearInterval(wait);
    try { if (sessionStorage.getItem('smDay') === day()) return; sessionStorage.setItem('smDay', day()); } catch (e) {}
    count({ visit: 'all' });
  }, 1000);

  /* বাছাই করা সময়ের হিসাব যোগ করা */
  function pick() {
    var from = range === 'today' ? day() : range === 'week' ? day(6) : range === 'month' ? day().slice(0, 8) + '01' : '';
    var out = { date: {}, visit: {} };
    function add(g, o) {
      var t = out[g] = out[g] || {};
      Object.keys(o || {}).forEach(function (k) { t[k] = (t[k] || 0) + o[k]; });
    }
    Object.keys(raw).forEach(function (key) {
      if (!/^\d{4}-\d\d-\d\d$/.test(key)) { if (!from && key !== 'month') add(key, raw[key]); return; }
      if (from && key < from) return;
      Object.keys(raw[key]).forEach(function (g) { add(g, raw[key][g]); });
      var n = Object.keys(raw[key].format || {}).reduce(function (s, f) { return s + raw[key].format[f]; }, 0);
      var label = range === 'life' ? key.slice(0, 7) : key;
      if (n) out.date[label] = (out.date[label] || 0) + n;
    });
    data = out;
  }

  function rows(g, all) {
    var o = data[g] || {}, r = Object.keys(o).map(function (k) { return [k, o[k]]; });
    r.sort(g === 'date' ? function (a, b) { return a[0].localeCompare(b[0]); } : function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); });
    if (all) return r;
    return g === 'date' ? r.slice(-12) : r.slice(0, g === 'district' ? 10 : 8);
  }
  function draw() {
    var c = $('smCv'), x = c.getContext('2d'), narrow = window.innerWidth < 700;
    var W = narrow ? 720 : 1400, M = 32, G = 20, full = W - M * 2, half = narrow ? full : (full - G) / 2;
    function text(t, px, py, size, color, bold, align) {
      x.font = (bold ? '700 ' : '') + size + 'px system-ui,sans-serif'; x.fillStyle = color || '#1f2a37'; x.textAlign = align || 'left'; x.fillText(t, px, py);
    }
    function fit(t, max, size, bold) {
      x.font = (bold ? '700 ' : '') + size + 'px system-ui,sans-serif';
      if (x.measureText(t).width <= max) return t;
      while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
      return t + '…';
    }
    function box(px, py, w, h, fill) {
      x.fillStyle = fill; x.strokeStyle = '#e2e8f0'; x.lineWidth = 2; x.beginPath();
      if (x.roundRect) x.roundRect(px, py, w, h, 14); else x.rect(px, py, w, h);
      x.fill(); x.stroke();
    }
    /* panel-এর জায়গা আগে হিসাব, তারপর আঁকা */
    var y = narrow ? 420 : 290, col = 0, rowH = 0, plan = [];
    GROUPS.forEach(function (g) {
      var wide = narrow || g[0] === 'district' || g[0] === 'date';
      var h = Math.max(type === 'pie' ? 340 : 160, 84 + rows(g[0]).length * 36);
      if (wide && col) { y += rowH + G; col = 0; rowH = 0; }
      plan.push({ g: g, x: M + col * (half + G), y: y, w: wide ? full : half, h: h });
      if (wide) y += h + G;
      else if (col) { y += Math.max(rowH, h) + G; col = 0; rowH = 0; }
      else { col = 1; rowH = h; }
    });
    if (col) y += rowH + G;
    var H = y + 40;
    c.width = W; c.height = H;
    x.fillStyle = '#f6f8fb'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#14324d'; x.fillRect(0, 0, W, 112);
    text('StudyMap Studio: Export Report', M, 52, narrow ? 32 : 40, '#fff', true);
    text((src === 'all' ? 'All users' : 'This device') + ' · ' + RANGES[range] + ' · ' + new Date().toLocaleString('en-GB'), M, 90, 21, '#c7d6e5');
    var sum = rows('format', true).reduce(function (s, r) { return s + r[1]; }, 0);
    var life = range === 'life' && src === 'all' && totals, top = rows('district')[0];
    var cards = [['Visits', life ? totals.visits || 0 : (data.visit || {}).all || 0], ['Exports', life ? totals.exports || 0 : sum],
      ['Exports with details', sum], ['Top district', top ? top[0] : 'No data']];
    var per = narrow ? 2 : 4, cw = (full - G * (per - 1)) / per;
    cards.forEach(function (k, i) {
      var px = M + (i % per) * (cw + G), py = 132 + Math.floor(i / per) * 140;
      box(px, py, cw, 120, '#fff'); x.fillStyle = COLORS[i]; x.fillRect(px + 16, py + 20, 6, 80);
      text(k[0], px + 36, py + 46, 21, '#64748b');
      text(fit(String(k[1]), cw - 52, 40, true), px + 36, py + 96, 40, '#14324d', true);
    });
    plan.forEach(function (p) {
      var id = p.g[0], r = rows(id), px = p.x, py = p.y;
      var t = rows(id, true).reduce(function (s, v) { return s + v[1]; }, 0), max = Math.max.apply(null, r.map(function (v) { return v[1]; }).concat(1));
      box(px, py, p.w, p.h, '#fff');
      text(p.g[1], px + 22, py + 40, 25, '#14324d', true);
      if (!t) return text('No data yet', px + p.w / 2, py + p.h / 2 + 20, 22, '#94a3b8', false, 'center');
      var angle = -Math.PI / 2, lw = Math.min(250, p.w * 0.36), bar = p.w - lw - 180;
      r.forEach(function (v, i) {
        var yy = py + 84 + i * 36, pct = Math.round(v[1] * 100 / t) + '%', val = v[1] + ' (' + pct + ')', color = COLORS[i % COLORS.length];
        if (type === 'bar') {
          text(fit(v[0], lw - 10, 20), px + 22, yy, 20);
          x.fillStyle = '#eef2f7'; x.fillRect(px + 22 + lw, yy - 18, bar, 22);
          x.fillStyle = id === 'date' ? '#0f766e' : color; x.fillRect(px + 22 + lw, yy - 18, bar * v[1] / max, 22);
          text(val, px + p.w - 22, yy, 19, '#334155', false, 'right');
        } else {
          var next = angle + 2 * Math.PI * v[1] / rows(id).reduce(function (s, u) { return s + u[1]; }, 0);
          var cx = px + 145, cy = py + 195;
          x.fillStyle = color; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, 115, angle, next); x.closePath(); x.fill(); angle = next;
          x.fillRect(px + 290, yy - 16, 18, 18);
          text(fit(v[0] + ': ' + val, p.w - 340, 20), px + 318, yy, 20);
        }
      });
    });
    text('© 2026 Anindo Paul Sourav', W - M, H - 18, 18, '#94a3b8', false, 'right');
  }
  function show(note) {
    pick(); draw();
    if (!note && denied) note = 'Firebase rules হিসাব save করতে দিচ্ছে না। rules-এ studymap/stats/report যোগ করুন।';
    if (!note && rows('format').length && !rows('district').length) note = 'জেলা ভিত্তিক হিসাব এই update-এর পরের export থেকে জমা হবে।';
    if (!note && !rows('format').length) note = 'এই সময়ে কোনো export গোনা হয়নি। নতুন update-এর পরের export-ই শুধু এখানে আসে।';
    $('smNote').textContent = note || '';
  }
  async function load() {
    var my = ++ask, db = online();
    raw = src === 'me' ? local() : {}; totals = null;
    if (src === 'me') return show();
    show('Load হচ্ছে…');
    if (!db) return show('Online server-এর সাথে connect হয়নি। “এই ডিভাইস” দেখুন।');
    var get = function (k) { return db.ref('studymap/stats/' + k).once('value').then(function (s) { return s.val(); }); };
    try {
      var t = await Promise.all([get('visits'), get('exports')]);
      if (my !== ask) return;
      totals = { visits: t[0], exports: t[1] };
      var r = await get('report');
      if (my !== ask) return;
      raw = r || {}; show();
    } catch (e) { if (my === ask) show('Firebase rules report পড়তে দিচ্ছে না। rules-এ studymap/stats/report যোগ করুন।'); }
  }
  function save(href, name) { var a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); }
  $('smReport').onclick = function () { $('smRep').showModal(); load(); };
  $('smClose').onclick = function () { $('smRep').close(); };
  /* বাইরে click করলেও বন্ধ হবে */
  $('smRep').addEventListener('click', function (e) { if (e.target === this) this.close(); });
  window.addEventListener('resize', function () { if ($('smRep').open) draw(); });
  $('smRep').querySelectorAll('[data-src],[data-type],[data-range]').forEach(function (b) {
    b.onclick = function () {
      var key = b.dataset.src ? 'src' : b.dataset.range ? 'range' : 'type';
      $('smRep').querySelectorAll('[data-' + key + ']').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
      if (key === 'src') { src = b.dataset.src; load(); }
      else if (key === 'range') { range = b.dataset.range; show(); }
      else { type = b.dataset.type; draw(); }
    };
  });
  $('smPng').onclick = function () { save($('smCv').toDataURL('image/png'), 'studymap_report_' + range + '.png'); };
  $('smCsv').onclick = function () {
    var out = ['Group,Item,Exports'];
    GROUPS.forEach(function (g) { rows(g[0], true).forEach(function (r) { out.push([g[1], '"' + r[0].replace(/"/g, '""') + '"', r[1]].join(',')); }); });
    save('data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + out.join('\n')), 'studymap_report_' + range + '.csv');
  };

  /* নামে click করলে portfolio নয়, ছোট পরিচিতি */
  document.querySelectorAll('.me, .know').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); $('smAbout').showModal(); });
  });
})();
