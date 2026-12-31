/* StudyMap Studio: export report. © 2026 Anindo Paul Sourav */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var GROUPS = [['format', 'File format'], ['dpi', 'DPI'], ['panels', 'Panels'], ['layout', 'Layout'], ['date', 'Date']];
  var COLORS = ['#14324d', '#a8322a', '#0f766e', '#e0975a', '#6d3fc0', '#1565c0', '#a35a00', '#2e7d32'];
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
    count({ format: f.split('.').pop().toUpperCase(), dpi: dpi && dpi[1], panels: on && on.dataset.n,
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

  function rows(g) {
    var o = data[g] || {}, r = Object.keys(o).map(function (k) { return [k, o[k]]; });
    r.sort(g === 'date' ? function (a, b) { return a[0].localeCompare(b[0]); } : function (a, b) { return b[1] - a[1]; });
    return g === 'date' ? r.slice(-8) : r.slice(0, 8);
  }
  function draw() {
    var c = $('smCv'), x = c.getContext('2d'), W = 1400, H = 1390;
    c.width = W; c.height = H;
    function text(t, px, py, size, color, bold, align) {
      x.font = (bold ? '700 ' : '') + size + 'px system-ui,sans-serif'; x.fillStyle = color || '#222'; x.textAlign = align || 'left'; x.fillText(t, px, py);
    }
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    text('StudyMap Studio: Export Report', 40, 62, 42, '#14324d', true);
    text((src === 'all' ? 'All users' : 'This device') + ' · ' + RANGES[range] + ' · ' + new Date().toLocaleString('en-GB'), 40, 100, 24, '#666');
    var sum = rows('format').reduce(function (s, r) { return s + r[1]; }, 0);
    var life = range === 'life' && src === 'all' && totals;
    var cards = [['Visits', life ? totals.visits || 0 : (data.visit || {}).all || 0], ['Exports', life ? totals.exports || 0 : sum], ['Exports with details', sum]];
    cards.forEach(function (k, i) {
      var px = 40 + i * 445; x.fillStyle = COLORS[i]; x.fillRect(px, 125, 430, 120);
      text(k[0], px + 20, 165, 24, '#fff'); text(String(k[1]), px + 20, 220, 48, '#fff', true);
    });
    GROUPS.forEach(function (g, n) {
      var px = 40 + (n % 2) * 670, py = 285 + Math.floor(n / 2) * 365, r = rows(g[0]);
      var t = r.reduce(function (s, v) { return s + v[1]; }, 0), max = Math.max.apply(null, r.map(function (v) { return v[1]; }).concat(1));
      x.strokeStyle = '#ddd'; x.lineWidth = 2; x.strokeRect(px, py, 650, 345);
      text(g[1], px + 20, py + 38, 28, '#14324d', true);
      if (!t) return text('No data yet', px + 325, py + 185, 24, '#888', false, 'center');
      var angle = -Math.PI / 2;
      r.forEach(function (v, i) {
        var y = py + 68 + i * 34, label = v[0].length > 20 ? v[0].slice(0, 19) + '…' : v[0], pct = Math.round(v[1] * 100 / t) + '%';
        x.fillStyle = COLORS[i];
        if (type === 'bar') {
          x.fillRect(px + 260, y - 18, 270 * v[1] / max, 24);
          text(label, px + 20, y, 21); text(v[1] + ' (' + pct + ')', px + 270 + 270 * v[1] / max, y, 19);
        } else {
          var next = angle + 2 * Math.PI * v[1] / t;
          x.beginPath(); x.moveTo(px + 160, py + 195); x.arc(px + 160, py + 195, 125, angle, next); x.closePath(); x.fill(); angle = next;
          x.fillStyle = COLORS[i]; x.fillRect(px + 320, y - 17, 20, 20);
          text(label + ': ' + v[1] + ' (' + pct + ')', px + 350, y, 21);
        }
      });
    });
    text('© 2026 Anindo Paul Sourav', W - 40, H - 25, 20, '#888', false, 'right');
  }
  function show(note) {
    pick(); draw();
    if (!note && denied) note = 'Firebase rules হিসাব save করতে দিচ্ছে না। rules-এ studymap/stats/report যোগ করুন।';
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
    GROUPS.forEach(function (g) { rows(g[0]).forEach(function (r) { out.push([g[1], '"' + r[0].replace(/"/g, '""') + '"', r[1]].join(',')); }); });
    save('data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + out.join('\n')), 'studymap_report_' + range + '.csv');
  };

  /* নামে click করলে portfolio নয়, ছোট পরিচিতি */
  document.querySelectorAll('.me, .know').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); $('smAbout').showModal(); });
  });
})();
