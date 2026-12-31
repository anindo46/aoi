/* StudyMap Studio: export report. © 2026 Anindo Paul Sourav */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var GROUPS = [['format', 'File format'], ['dpi', 'DPI'], ['panels', 'Panels'], ['layout', 'Layout'], ['month', 'Month']];
  var COLORS = ['#14324d', '#a8322a', '#0f766e', '#e0975a', '#6d3fc0', '#1565c0', '#a35a00', '#2e7d32'];
  var src = 'all', type = 'bar', data = {}, totals = null, ask = 0;
  var online = function () { return window.firebase && firebase.apps.length ? firebase.database() : null; };
  var local = function () { try { return JSON.parse(localStorage.getItem('studymap.report')) || {}; } catch (e) { return {}; } };

  /* প্রতিটা ডাউনলোডের ধরন গোনা */
  document.addEventListener('click', function (e) {
    var a = e.target;
    if (a.tagName !== 'A' || !a.hasAttribute('download') || a.href.indexOf('blob:') !== 0) return;
    var f = a.download, on = document.querySelector('#panels button.on'), lay = $('layout'), dpi = f.match(/_(\d+)dpi\./), d = new Date();
    var rec = {
      format: f.split('.').pop().toUpperCase(), dpi: dpi && dpi[1], panels: on && on.dataset.n,
      layout: lay.selectedIndex >= 0 && lay.options[lay.selectedIndex].text,
      month: d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2)
    };
    var mine = local(), db = online();
    Object.keys(rec).forEach(function (g) {
      if (!rec[g]) return;
      var k = String(rec[g]).replace(/[.#$\/\[\]]/g, ' ').slice(0, 40);
      (mine[g] = mine[g] || {})[k] = (mine[g][k] || 0) + 1;
      if (db) db.ref('studymap/stats/report/' + g + '/' + k).set(firebase.database.ServerValue.increment(1)).catch(function () {});
    });
    try { localStorage.setItem('studymap.report', JSON.stringify(mine)); } catch (err) {}
  }, true);

  function rows(g) {
    var o = data[g] || {}, r = Object.keys(o).map(function (k) { return [k, o[k]]; });
    r.sort(g === 'month' ? function (a, b) { return a[0].localeCompare(b[0]); } : function (a, b) { return b[1] - a[1]; });
    return g === 'month' ? r.slice(-8) : r.slice(0, 8);
  }
  function draw() {
    var c = $('smCv'), x = c.getContext('2d'), W = 1400, H = 1390;
    c.width = W; c.height = H;
    function text(t, px, py, size, color, bold, align) {
      x.font = (bold ? '700 ' : '') + size + 'px system-ui,sans-serif'; x.fillStyle = color || '#222'; x.textAlign = align || 'left'; x.fillText(t, px, py);
    }
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    text('StudyMap Studio: Export Report', 40, 62, 42, '#14324d', true);
    text((src === 'all' ? 'All users' : 'This device') + ' · ' + new Date().toLocaleString('en-GB'), 40, 100, 24, '#666');
    var sum = rows('format').reduce(function (s, r) { return s + r[1]; }, 0);
    var cards = [['Visits (all time)', src === 'all' && totals ? totals.visits || 0 : '–'], ['Exports (all time)', src === 'all' && totals ? totals.exports || 0 : sum], ['Exports with details', sum]];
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
  async function load() {
    var my = ++ask, db = online(), note = '';
    data = src === 'me' ? local() : {}; draw();
    if (src === 'all') {
      $('smNote').textContent = 'Load হচ্ছে…';
      try {
        if (!db) throw new Error('offline');
        var s = await Promise.all(['visits', 'exports', 'report'].map(function (k) { return db.ref('studymap/stats/' + k).once('value'); }));
        if (my !== ask) return;
        totals = { visits: s[0].val(), exports: s[1].val() }; data = s[2].val() || {};
      } catch (e) { if (my !== ask) return; totals = null; note = 'Online data পড়া যাচ্ছে না। “এই ডিভাইস” দেখুন।'; }
    }
    $('smNote').textContent = note; draw();
  }
  function save(href, name) { var a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); }
  $('smReport').onclick = function () { $('smRep').showModal(); load(); };
  $('smClose').onclick = function () { $('smRep').close(); };
  $('smRep').querySelectorAll('[data-src],[data-type]').forEach(function (b) {
    b.onclick = function () {
      var key = b.dataset.src ? 'src' : 'type';
      $('smRep').querySelectorAll('[data-' + key + ']').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
      if (key === 'src') { src = b.dataset.src; load(); } else { type = b.dataset.type; draw(); }
    };
  });
  $('smPng').onclick = function () { save($('smCv').toDataURL('image/png'), 'studymap_report.png'); };
  $('smCsv').onclick = function () {
    var out = ['Group,Item,Exports'];
    GROUPS.forEach(function (g) { rows(g[0]).forEach(function (r) { out.push([g[1], '"' + r[0].replace(/"/g, '""') + '"', r[1]].join(',')); }); });
    save('data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeff' + out.join('\n')), 'studymap_report.csv');
  };

  /* নামে click করলে portfolio নয়, ছোট পরিচিতি */
  document.querySelectorAll('.me, .know').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); $('smAbout').showModal(); });
  });
})();
