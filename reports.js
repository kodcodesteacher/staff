/* דוחות, מופעים ומגמות. כל החישובים נעשים כאן, על התשובות שהשרת החזיר למי שמחובר. עותק של הנתונים נשמר בדפדפן לחודש, ראו auth.js. */
function Reports(H) {
  'use strict';
  var el = H.el, node = H.node, btn = H.btn, label = H.label, shift = H.shift, parse = H.parse;
  var D = null, loadedAt = 0, loading = false, PAGE = 30, SLOTS = ['#257de0', '#f47230', '#00b894'], GROUP = '#56675d';
  var R = { preset: 'last', from: '', to: '', names: [], mine: false, ev: '', shown: PAGE, by: 'topic', below: 0 }, T = { preset: 'all', from: '', to: '', picks: {} }, failed = false;

  // ---------- נתונים ----------
  // הנתונים נטענים פעם אחת ונשארים בזיכרון של הדף בלבד, עד לחיצה על רענון או עד 9:00 בבוקר
  function current() { return ['Reports', 'Trends'].filter(function (v) { return !el('view' + v).hidden; })[0]; }
  function stale() {
    var hour = H.state().morningHour, nine = new Date(); nine.setHours(hour == null ? 9 : hour, 0, 0, 0);
    return !D || (loadedAt < nine.getTime() && Date.now() >= nine.getTime());
  }
  function load(force) {
    if (!D && !force) { // המצב מהביקור הקודם: מוצג מיד, ונטען מחדש רק אם משהו השתנה מאז
      var c = H.cache.get('data'); if (c) { raw = JSON.stringify(c.v.x); D = index(c.v.x); D.rev = c.v.rev; loadedAt = c.t; fit(R); fit(T); bar(); if (c.v.rev !== part(H.state().rev)) old = part(H.state().rev); }
    }
    if (!force && D) { draw(); if (!old && stale()) old = D.rev; if (old) update(); return; }
    if (loading) return;
    var rev = part(H.state().rev); loading = true; failed = false; bar();
    H.call('getData', [], function (x) {
      loading = false; old = false; raw = JSON.stringify(x); D = index(x); D.rev = rev; H.cache.set('data', { rev: rev, x: x }); fit(R); fit(T); loadedAt = Date.now(); bar(); draw();
      if (force) H.refresh(); // גם שורת "ענו X מתוך Y"
    }, function (e) { loading = false; failed = true; bar(); if (D) draw(); H.fail(e); });
  }
  // ---------- עדכון ברקע ----------
  var raw = '', old = false, updating = false;
  /** הדף בדק מול השרת. rev = הסימון הנוכחי של הנתונים. */
  function part(rev) { return String(rev || '').split('|')[0]; } // בלי השעה, שמשנה את מצב הטופס ולא את התשובות
  function check(rev) {
    if (!D) return; rev = part(rev);
    if (D.rev === rev && !old) { loadedAt = Date.now(); bar(); return; }
    old = rev || 'x'; if (current()) update();
  }
  function update() {
    if (updating || loading) return; updating = true; var rev = old;
    H.quiet('getData', [], function (x) {
      updating = false; var now = JSON.stringify(x), a = document.activeElement;
      if (now !== raw) {
        if (a && a.tagName === 'INPUT' && a.closest('.pan') && a.id !== 'rFind') return; // באמצע הקלדה בסינון. ננסה בבדיקה הבאה
        raw = now; D = index(x); fit(R); fit(T); if (current()) steady(draw);
      }
      D.rev = rev; old = false; H.cache.set('data', { rev: rev, x: x }); loadedAt = Date.now(); bar();
    }, function () { updating = false; });
  }
  /** ציור מחדש בלי שמה שקוראים עכשיו יזוז, ובלי לסגור מה שפתוח. */
  function steady(fn) {
    var box = el('view' + current()), all = function () { return Array.prototype.slice.call(box.querySelectorAll('.ans, h3, h4, .tile, tr')); }, key = function (n) { return n.className + n.textContent; };
    var seen = all().filter(function (n) { return n.getBoundingClientRect().bottom > 60; }).slice(0, 12).map(function (n) { return [key(n), n.getBoundingClientRect().top]; }), y = window.scrollY;
    var opens = {}; Array.prototype.forEach.call(box.querySelectorAll('details'), function (d) { opens[d.firstChild.textContent] = d.open; });
    H.keepFocus(fn);
    Array.prototype.forEach.call(box.querySelectorAll('details'), function (d) { var t = d.firstChild.textContent; if (t in opens) d.open = opens[t]; });
    window.scrollTo(0, y); if (y < 80) return;
    var after = all(); seen.some(function (s) { var n = after.filter(function (x) { return key(x) === s[0]; })[0]; if (!n) return false; window.scrollBy(0, n.getBoundingClientRect().top - s[1]); return true; });
  }

  function bar() {
    var t = new Date(loadedAt), two = function (n) { return (n < 10 ? '0' : '') + n; }, b = el('dataRefresh');
    el('dataBar').hidden = !current() || !!D; b.hidden = !failed;
    document.body.classList.toggle('nodata', !D);
    el('dataTime').textContent = failed ? 'לא הצלחנו לטעון את התשובות.' : 'טוען את התשובות...';
    var fresh = !D ? '' : 'רענון. התשובות נכונות ל-' + two(t.getHours()) + ':' + two(t.getMinutes()) + (t.toDateString() === new Date().toDateString() ? '' : ', ' + t.getDate() + '/' + (t.getMonth() + 1));
    Array.prototype.forEach.call(document.querySelectorAll('.fresh'), function (f) { f.disabled = loading; f.title = fresh; f.setAttribute('aria-label', fresh || 'רענון'); });
  }
  function draw() {
    var name = current(); if (!name) return;
    if (name === 'Reports') { drawReportFilters(); drawReport(); }
    if (name === 'Trends') { drawTrendFilters(); drawTrends(); }
  }

  /** כל תשובה הופכת לשורה אחת: יום, חניך, כותרת, דירוג, טקסט. כך כל סינון עובד אותו דבר על הכול. */
  function index(x) {
    var items = [], filled = {}, first = {}, names = [];
    x.events.forEach(function (r) { items.push({ d: r[0], n: r[1], t: r[2], r: Number(r[3]) || 0, raw: r[3], x: r[4], ev: true }); });
    x.daily.forEach(function (r) {
      filled[r[0] + '|' + r[1]] = true;
      if (!first[r[1]] || r[0] < first[r[1]]) first[r[1]] = r[0];
      if (names.indexOf(r[1]) < 0) names.push(r[1]);
      [['איך היה היום', r[2]], ['מה היה עוזר', r[3]], ['פערים לוגיסטיים', r[4]], [r[5] ? 'שאלה יומית: ' + r[5] : '', r[6]]].forEach(function (p) {
        if (p[0] && p[1]) items.push({ d: r[0], n: r[1], t: p[0], r: 0, x: p[1] });
      });
    });
    x.extra.forEach(function (r) {
      var rate = r[3] === 'rating';
      items.push({ d: r[0], n: r[1], t: r[2], r: rate ? Number(r[4]) || 0 : 0, raw: rate ? r[4] : '', x: rate ? '' : r[4].split('\n').join(r[3] === 'multi' ? ', ' : '\n'), k: r[3], a: r[4] });
    });
    var others = {}; // סכום הדירוגים של כל מופע בכל יום, כדי להשוות חניך לשאר הקבוצה
    items.forEach(function (i) { if (i.ev && i.r) { var k = i.d + '|' + i.t, o = others[k] = others[k] || [0, 0]; o[0] += i.r; o[1]++; } });
    var days = x.days.slice(); items.forEach(function (i) { if (days.indexOf(i.d) < 0) days.push(i.d); }); days.sort();
    return { items: items, filled: filled, first: first, names: names, days: days, others: others };
  }

  function avg(list) { return list.length ? list.reduce(function (a, b) { return a + b; }, 0) / list.length : null; }
  function f1(n) { return n == null ? '-' : n.toFixed(1); }
  function signed(n) { if (n == null) return '-'; var r = Math.round(n * 10) / 10; return r === 0 ? '0' : '\u200e' + (r > 0 ? '+' : '−') + Math.abs(r).toFixed(1); }
  function rated(items) { return items.filter(function (i) { return i.ev && i.r; }); }
  function mean(items) { return avg(rated(items).map(function (i) { return i.r; })); }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }
  function by(items, key) { var m = {}; items.forEach(function (i) { (m[i[key]] = m[i[key]] || []).push(i); }); return m; }
  function within(from, to) { return D.items.filter(function (i) { return i.d >= from && i.d <= to; }); }
  function daysIn(from, to) { return D.days.filter(function (d) { return d >= from && d <= to; }); }
  function has(d, n) { return !!D.filled[d + '|' + n]; }
  function plain(s) { return String(s).replace(/["״׳'”“’]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function isLow(i) { return i.r > 0 && i.r <= H.state().lowRating; }
  function everyone() { var act = H.state().roster; return act.concat(D.names.filter(function (n) { return act.indexOf(n) < 0; }).sort()); }
  function short(d) { var x = parse(d); return x.getUTCDate() + '/' + (x.getUTCMonth() + 1); }
  function range(a, b) { return a === b ? label(a) : short(a) + ' עד ' + short(b); }

  /** הפער של חניך משאר הקבוצה, על אותם מופעים בדיוק. מנטרל ימים שהיו קשים או טובים לכולם. */
  function gap(items) {
    return avg(rated(items).map(function (i) { var o = D.others[i.d + '|' + i.t]; return o[1] > 1 ? i.r - (o[0] - i.r) / (o[1] - 1) : null; }).filter(function (x) { return x != null; }));
  }
  /** חמשת הימים האחרונים שמילא מול הימים שלפניהם. מתחת לשמונה ימים אין מספיק נתונים. */
  function move(items) {
    var m = by(rated(items), 'd'), days = Object.keys(m).sort();
    if (days.length < 8) return null;
    var val = function (list) { return avg(list.map(function (d) { return mean(m[d]); })); };
    return val(days.slice(-5)) - val(days.slice(0, -5));
  }
  function missedDays(n, from, to) {
    var today = H.state().today, active = H.state().roster.indexOf(n) >= 0;
    return !active || !D.first[n] ? [] : daysIn(from, to).filter(function (d) { return d >= D.first[n] && d < today && !has(d, n); });
  }

  // ---------- רכיבים ----------
  /** wide = ממספר העמודה הזה והלאה מוסתר בטלפון. */
  function table(heads, rows, wide) {
    var wrap = node('div', null, 'scroll'), t = node('table'), tr = node('tr');
    heads.forEach(function (h, i) { tr.appendChild(node('th', h, i >= wide ? 'wide' : '')); });
    t.appendChild(node('thead')).appendChild(tr);
    var tb = t.appendChild(node('tbody'));
    rows.forEach(function (r) {
      var x = tb.appendChild(node('tr'));
      r.forEach(function (c, i) { var td = x.appendChild(node('td', null, i >= wide ? 'wide' : '')); if (c instanceof Node) td.appendChild(c); else td.textContent = c == null ? '-' : c; });
    });
    wrap.appendChild(t); return wrap;
  }
  function score(n) { return H.rate(n == null ? '' : f1(n)); }
  function link(text, fn) { return btn(text, fn, 'link'); }
  function section(box, title, hint) {
    var c = node('section', null, 'dcard'); c.appendChild(node('h3', title));
    if (hint) c.appendChild(node('p', hint, 'hint first')); box.appendChild(c); return c;
  }
  function tiles(box, list) {
    var w = node('div', null, 'tiles');
    list.forEach(function (x) { var t = x[3] ? btn(null, x[3], 'tile') : node('div', null, 'tile'); t.appendChild(node('span', x[0])); t.appendChild(node('b', x[1])); if (x[2]) t.appendChild(node('small', x[2])); w.appendChild(t); });
    box.appendChild(w);
  }

  /** הטווחים המהירים, יחסית ליום האחרון שיש בו תשובות. */
  function presets() {
    var last = lastDay(), week = shift(last, -parse(last).getUTCDay());
    return { last: ['היום האחרון', last, last], week: ['השבוע', week, last], prev: ['השבוע הקודם', shift(week, -7), shift(week, -1)], month: ['30 יום', shift(last, -29), last], all: ['הכול', D.days[0] || last, last] };
  }
  /** טווח מהיר זז קדימה כשמגיעות תשובות של יום חדש. תאריכים שנבחרו ביד נשארים. */
  function fit(S) { var p = presets()[S.preset]; if (p) { S.from = p[1]; S.to = p[2]; } }

  /** הכיתוב על כפתור התאריך. */
  function dateText(S) { var P = presets()[S.preset]; return S.from === S.to ? label(S.from) : S.preset === 'all' ? 'כל התאריכים' : (P ? P[0] + ': ' : '') + short(S.from) + ' עד ' + short(S.to); }

  // כפתורי הסינון פותחים חלונית אחת בכל פעם, כדי שהתשובות יישארו קרובות לראש העמוד
  var PANS = [['rDate', 'panDate'], ['rWho', 'panWho'], ['rEv', 'panEv'], ['rSearch', 'panFind'], ['tDate', 'panTrend']];
  function pan(id, focus) {
    if (id !== 'rWho' && choosing) { choosing = false; if (D) drawReportFilters(); }
    PANS.forEach(function (p) { var on = p[0] === id && el(p[1]).hidden; if (p[0] === 'rSearch' && id !== p[0] && el('rFind').value.trim()) on = true; el(p[1]).hidden = !on; el(p[0]).setAttribute('aria-expanded', String(on)); });
    if (focus) el(focus).focus({ preventScroll: true });
  }
  PANS.forEach(function (p) { el(p[0]).onclick = function () { pan(p[0]); if (p[0] === 'rSearch' && !el('panFind').hidden) el('rFind').focus(); }; });

  function rangePicker(box, S, change) {
    box.textContent = '';
    var P = presets(), row = node('div', null, 'chips tight'), redo = function () { H.keepFocus(function () { rangePicker(box, S, change); }); };
    var chip = function (key, text, fn) { var x = btn(text, fn); x.dataset.k = box.id + key; x.setAttribute('aria-pressed', String(S.preset === key)); row.appendChild(x); };
    Object.keys(P).forEach(function (k) { chip(k, P[k][0], function () { S.preset = k; fit(S); redo(); change(); pan('', S === R ? 'rDate' : 'tDate'); }); });
    chip('custom', 'תאריכים אחרים', function () { S.preset = 'custom'; redo(); });
    box.appendChild(row);
    if (S.preset !== 'custom') return;
    var a = node('input'), b = node('input'), pick = node('div', null, 'pick');
    [[a, 'מתאריך', 'from'], [b, 'עד תאריך', 'to']].forEach(function (p) {
      var w = node('label', p[1]); p[0].type = 'date'; p[0].value = S[p[2]]; w.appendChild(p[0]); pick.appendChild(w);
      p[0].onchange = function () {
        if (!p[0].value) return;
        S.from = a.value; S.to = b.value; if (S.from > S.to) S[p[2] === 'from' ? 'to' : 'from'] = p[0].value;
        a.value = S.from; b.value = S.to; change();
      };
    });
    box.appendChild(pick);
  }
  function answered() { return uniq(D.items.map(function (i) { return i.d; })).sort(); }
  function lastDay() { var today = H.state().today; return answered().filter(function (d) { return d <= today; }).pop() || today; }

  /** גרף קו עם סמן, חלונית ערכים וטבלה. הזמן מתקדם משמאל לימין. */
  function lineChart(box, dates, series) {
    var NS = 'http://www.w3.org/2000/svg', W = Math.max(280, box.clientWidth - 32), Hh = 220, L = 26, Rr = 22, Tt = 12, B = 26;
    var svg = document.createElementNS(NS, 'svg'), wrap = node('div', null, 'chart'), max = H.state().maxRating;
    var all = []; series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) all.push(v); }); });
    if (!all.length) { box.appendChild(node('p', 'אין דירוגים בטווח הזה.', 'hint')); return; }
    var min = Math.max(1, Math.min(max - 2, Math.floor(Math.min.apply(null, all) - 0.01)));
    var x = function (i) { return dates.length === 1 ? (L + W - Rr) / 2 : L + 6 + i * (W - L - Rr - 6) / (dates.length - 1); };
    var y = function (v) { return Tt + (max - v) * (Hh - Tt - B) / (max - min); };
    var add = function (tag, at, text) { var n = document.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { n.setAttribute(k, at[k]); }); if (text != null) n.textContent = text; svg.appendChild(n); return n; };
    svg.setAttribute('width', W); svg.setAttribute('height', Hh); svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'גרף ממוצעים, ' + series.map(function (s) { return s.name; }).join(', ') + '. הערכים בטבלה שמתחת');
    for (var g = min; g <= max; g++) { add('line', { x1: L, x2: W - Rr, y1: y(g), y2: y(g), stroke: '#dfe7e2', 'stroke-width': 1 }); add('text', { x: L - 8, y: y(g) + 4, 'text-anchor': 'end', 'class': 'axis' }, g); }
    var step = Math.ceil(dates.length / Math.max(2, Math.floor((W - L) / 48)));
    dates.forEach(function (d, i) { if ((dates.length - 1 - i) % step === 0) add('text', { x: x(i), y: Hh - 6, 'text-anchor': 'middle', 'class': 'axis' }, short(d)); });
    var cross = add('line', { y1: Tt, y2: Hh - B, stroke: '#8fa398', 'stroke-width': 1, visibility: 'hidden' });
    series.forEach(function (s) {
      var p = '', pen = false;
      s.values.forEach(function (v, i) { if (v == null) { pen = false; return; } p += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
      add('path', { d: p, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
      s.values.forEach(function (v, i) {
        var alone = v != null && s.values[i - 1] == null && s.values[i + 1] == null;
        if (v != null && (alone || dates.length <= 25)) add('circle', { cx: x(i), cy: y(v), r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2 });
      });
    });
    var tip = node('div', null, 'tip'); tip.hidden = true; var at = -1;
    var show = function (i) {
      at = i; cross.setAttribute('visibility', 'visible'); cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
      tip.textContent = ''; tip.appendChild(node('span', label(dates[i])));
      series.forEach(function (s) { var r = node('div'), k = node('i'); k.style.background = s.color; r.appendChild(k); r.appendChild(node('b', f1(s.values[i]))); r.appendChild(document.createTextNode(' ' + s.name)); tip.appendChild(r); });
      tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) + (x(i) > W / 2 ? -tip.offsetWidth - 10 : 10))) + 'px';
    };
    var hide = function () { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', function (e) {
      var px = e.clientX - svg.getBoundingClientRect().left, best = 0;
      dates.forEach(function (d, i) { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; }); show(best);
    });
    svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide);
    svg.addEventListener('focus', function () { show(at < 0 ? dates.length - 1 : at); });
    svg.addEventListener('keydown', function (e) { var k = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (k) { e.preventDefault(); show(Math.max(0, Math.min(dates.length - 1, at + k))); } });
    if (series.length > 1) {
      var lg = node('div', null, 'legend');
      series.forEach(function (s) { var i = node('span'), k = node('i'); k.style.background = s.color; i.appendChild(k); i.appendChild(document.createTextNode(s.name)); lg.appendChild(i); });
      box.appendChild(lg);
    }
    wrap.appendChild(svg); wrap.appendChild(tip); box.appendChild(wrap);
    var det = node('details', null, 'data'); det.appendChild(node('summary', 'הנתונים בטבלה'));
    det.appendChild(table(['יום'].concat(series.map(function (s) { return s.name; })), dates.map(function (d, i) { return [label(d)].concat(series.map(function (s) { return f1(s.values[i]); })); }).reverse()));
    box.appendChild(det);
  }

  /** סיכום השאלות הנוספות: ממוצע לשאלות דירוג, וספירה לשאלות בחירה. */
  function extraRows(items) {
    var g = by(items.filter(function (i) { return i.k && i.k !== 'text'; }), 't');
    return Object.keys(g).map(function (q) {
      if (g[q][0].k === 'rating') return [q, 'ממוצע ' + f1(avg(g[q].map(function (i) { return i.r; }).filter(Boolean))), g[q].length];
      var c = {}; g[q].forEach(function (i) { i.a.split('\n').forEach(function (a) { if (a) c[a] = (c[a] || 0) + 1; }); });
      return [q, Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (a) { return a + ': ' + c[a]; }).join(' | '), g[q].length];
    });
  }

  // ---------- דוחות ----------
  var choosing = false, met = false; // choosing = בוחרים עכשיו מי החניכים שלי
  function setMine(on) { R.mine = on && H.mine.get().length > 0; R.names = R.mine ? H.mine.get() : []; R.shown = PAGE; if (H.mine.get().length) H.mine.save(H.mine.get(), R.mine); }
  function drawMine(box) {
    var my = H.mine.get();
    box.appendChild(node('p', 'לוחצים על החניכים שלך. הבחירה נשמרת רק בדפדפן הזה.', 'hint first'));
    H.state().roster.forEach(function (n) {
      var on = my.indexOf(n) >= 0, b = box.appendChild(btn(n, function () {
        if (!H.mine.save(on ? my.filter(function (x) { return x !== n; }) : my.concat(n), true)) { H.say('הדפדפן לא מאפשר לשמור. אולי הגלישה פרטית', true); return; }
        H.keepFocus(drawReportFilters);
      })); b.dataset.k = 'my' + n; b.setAttribute('aria-pressed', String(on));
    });
    box.appendChild(btn('סיום', function () { choosing = false; setMine(true); pan('', 'rWho'); drawReportFilters(); drawReport(); }, 'done'));
  }
  function drawReportFilters() {
    if (!met) { met = true; if (!R.names.length && !R.ev && !opened && H.mine.on()) setMine(true); } // מי שעבד עם החניכים שלו ממשיך איתם
    if (R.mine) { R.names = H.mine.get(); R.mine = R.names.length > 0; }
    fit(R);
    rangePicker(el('panDate'), R, function () { R.shown = PAGE; drawReportFilters(); drawReport(); });
    el('rDate').textContent = dateText(R);
    var box = el('rNames'); box.textContent = '';
    var pick = function (names) { if (R.mine) setMine(false); R.names = names; R.shown = PAGE; H.keepFocus(drawReportFilters); drawReport(); };
    var chip = function (text, on, fn) { var b = btn(text, fn); b.dataset.k = 'who' + text; b.setAttribute('aria-pressed', String(on)); box.appendChild(b); return b; };
    if (choosing) drawMine(box); else {
    var my = H.mine.get();
    chip('כולם', !R.names.length || R.mine, function () { pick([]); pan('', 'rWho'); });
    everyone().forEach(function (n) {
      var on = !R.mine && R.names.indexOf(n) >= 0, b = chip(n, on, function () { pick(R.mine ? [n] : on ? R.names.filter(function (x) { return x !== n; }) : R.names.concat(n)); });
      if (H.state().roster.indexOf(n) < 0) b.title = 'חניך קודם';
    });
    box.appendChild(btn(my.length ? 'שינוי החניכים שלי' : 'בחירת החניכים שלי', function () { choosing = true; drawReportFilters(); }, 'link'));
    }
    el('rMine').setAttribute('aria-pressed', String(R.mine));
    el('rWho').textContent = !R.names.length || R.mine ? 'כל החניכים' : R.names.length === 1 ? R.names[0] : R.names.length + ' חניכים'; el('rWho').classList.toggle('set', R.names.length > 0 && !R.mine);
    el('rEv').textContent = R.ev || 'כל המופעים'; el('rEv').classList.toggle('set', !!R.ev);
    drawEventNames(); drawView();
  }
  /** איך מסדרים את התשובות, ואילו דירוגים מציגים. */
  function drawView() {
    var box = el('rBy'), sel = el('rLow'), again = function () { R.shown = PAGE; H.keepFocus(drawView); drawReport(); }; box.textContent = ''; sel.textContent = '';
    [['topic', 'לפי נושא'], ['name', 'לפי חניך']].forEach(function (x) { var b = box.appendChild(btn(x[1], function () { R.by = x[0]; again(); })); b.dataset.k = 'by' + x[0]; b.setAttribute('aria-pressed', String(R.by === x[0])); });
    box.hidden = R.names.length === 1; // חניך אחד תמיד מוצג לפי ימים
    sel.appendChild(new Option('כל הדירוגים', 0)); for (var n = H.state().maxRating - 1; n > 1; n--) sel.appendChild(new Option('רק מתחת ל-' + n, n));
    sel.value = R.below; sel.onchange = function () { R.below = Number(sel.value); again(); };
  }
  function reset() { el('rFind').value = ''; pan(''); R.below = 0; R.shown = PAGE; drawView(); drawReport(); }

  function drawReport(full) {
    var q = el('rFind').value.trim(), low = R.below, one = R.names.length === 1, some = R.names.length > 1, day = R.from === R.to;
    var mode = one ? 'name' : R.by, sum = el('rSum'), body = el('rBody'); sum.textContent = ''; body.textContent = '';
    var base = onlyEvent(within(R.from, R.to)).filter(function (i) { return !R.names.length || R.names.indexOf(i.n) >= 0; });
    var items = base.filter(function (i) { return (!low || (i.r > 0 && i.r < low)) && (!q || i.x.toLowerCase().indexOf(q.toLowerCase()) >= 0); });
    var days = daysIn(R.from, R.to), who = R.mine ? 'החניכים שלי' : !R.names.length ? '' : R.names.length <= 3 ? R.names.join(', ') : R.names.length + ' חניכים';
    el('rTitle').textContent = (R.ev ? R.ev + ', ' : '') + (who ? who + ', ' : day ? '' : 'כל החניכים, ') + range(R.from, R.to); el('rSearch').classList.toggle('set', !!q);
    var latest = lastDay(); el('rNow').hidden = !day || R.from === latest; el('rNow').textContent = latest === H.state().today ? 'חזרה להיום' : 'חזרה ליום האחרון';
    el('rNow').onclick = function () { R.preset = 'last'; fit(R); R.shown = PAGE; drawReportFilters(); drawReport(); };
    var all = answered(); [['rPrev', all.filter(function (d) { return d < R.from; }).pop()], ['rNext', all.filter(function (d) { return d > R.to; })[0]]].forEach(function (p) {
      el(p[0]).hidden = !day; el(p[0]).disabled = !p[1]; el(p[0]).onclick = function () { R.from = R.to = p[1]; R.preset = p[1] === lastDay() ? 'last' : ''; R.shown = PAGE; drawReportFilters(); drawReport(); };
    });
    if (!base.length) { sum.appendChild(node('p', 'אין תשובות בבחירה הזאת.')); return; }

    if (q || low) { // בזמן חיפוש מוצגות רק התוצאות, בלי סיכומים שמתייחסים להכול
      var n = items.length, what = low ? (n === 1 ? 'דירוג אחד' : n + ' דירוגים') + ' מתחת ל-' + low : n === 1 ? 'תשובה אחת' : n + ' תשובות';
      sum.appendChild(node('p', (n ? what : low ? 'אין דירוגים מתחת ל-' + low : 'לא נמצאו תשובות') + (q ? ' עם "' + q + '"' : '') + (R.ev ? ', ' + R.ev : '') + ', ' + range(R.from, R.to) + '.'));
      var acts = node('div', null, 'acts noprint'); acts.style.marginTop = '0';
      if (R.preset !== 'all') acts.appendChild(link(low ? 'הצגה מכל התאריכים' : 'חיפוש בכל התאריכים', function () { R.preset = 'all'; drawReportFilters(); drawReport(); }));
      acts.appendChild(link(low ? 'חזרה לכל התשובות' : 'ניקוי החיפוש', reset)); sum.appendChild(acts);
    } else {
      var people = everyone().filter(function (n) { return base.some(function (i) { return i.n === n; }) || (R.names.length ? R.names.indexOf(n) >= 0 : missedDays(n, R.from, R.to).length); });
      var max = 'מתוך ' + H.state().maxRating, done = uniq(base.map(function (i) { return i.n; })).length, lows = ['נמוכים', String(base.filter(isLow).length), 'דירוג עד ' + H.state().lowRating, base.some(isLow) ? function () { R.below = H.state().lowRating + 1; R.shown = PAGE; drawView(); drawReport(); } : null];
      if (R.ev && !one) {
        tiles(sum, [['ממוצע', f1(mean(base)), max], ['פעמים', String(uniq(base.map(function (i) { return i.d + i.t; })).length), 'עם משוב'], lows]);
      } else if (one) {
        var mine = days.filter(function (d) { return has(d, R.names[0]); }).length, miss = missedDays(R.names[0], R.from, R.to);
        tiles(sum, [['ממוצע', f1(mean(base)), max], ['לעומת הקבוצה', signed(gap(base)), 'באותם מופעים'], lows]);
        if (!day) sum.appendChild(node('p', 'מילא ' + (mine === 1 ? 'יום אחד' : mine + ' ימים') + '.' + (miss.length ? ' לא מילא: ' + miss.map(label).join(', ') + '.' : '')));
      } else {
        if (!some) tiles(sum, [['ממוצע', f1(mean(base)), max], day ? ['ענו', done + '/' + (done + H.state().roster.filter(function (n) { return !has(R.from, n) && D.first[n] && D.first[n] <= R.from; }).length), 'חניכים'] : ['ימים', String(uniq(base.map(function (i) { return i.d; })).length), 'עם משוב'], lows]);
        var d = node('details'); d.open = some || !day; d.className = 'data'; d.appendChild(node('summary', some ? 'השוואה' : 'סיכום לפי חניך'));
        d.appendChild(table(['חניך', 'ממוצע', 'לעומת הקבוצה', 'ימים שמילא', 'דירוגים נמוכים'], people.map(function (n) {
          var mine = base.filter(function (i) { return i.n === n; }), did = days.filter(function (x) { return has(x, n); }).length, miss = missedDays(n, R.from, R.to).length;
          return [link(n, function () { H.go('Reports', function () { R.names = [n]; R.mine = false; R.shown = PAGE; }); }), score(mean(mine)), signed(gap(mine)), did + '/' + (did + miss), mine.filter(isLow).length];
        }), 3));
        sum.appendChild(d);
      }
      var ex = extraRows(base); if (ex.length) sum.appendChild(table(['שאלה נוספת', 'תוצאה', 'ענו'], ex));
    }

    if (R.ev && !q && !low) {
      var ed = uniq(rated(base).map(function (i) { return i.d; })).sort(), em = by(base, 'd');
      if (ed.length > 2) lineChart(section(body, 'הממוצע לאורך זמן'), ed, [{ name: R.ev, color: SLOTS[0], values: ed.map(function (d) { return mean(em[d]); }) }]);
    }
    var cards = mode === 'name' ? byPerson(items, q) : byDay(items, q, low);
    cards.slice(0, full ? cards.length : R.shown).forEach(function (make) { body.appendChild(make()); });
    if (!full && cards.length > R.shown) body.appendChild(btn('עוד ' + Math.min(PAGE, cards.length - R.shown) + ' מתוך ' + (cards.length - R.shown), function () { R.shown += PAGE; drawReport(); }));
  }

  /** טקסט שבו המילה שחיפשו מסומנת. */
  function marked(p, text, q) {
    var low = text.toLowerCase(), k = q ? q.toLowerCase() : '', at = 0, i;
    while (k && (i = low.indexOf(k, at)) >= 0) { p.appendChild(document.createTextNode(text.slice(at, i))); p.appendChild(node('mark', text.slice(i, i + k.length))); at = i + k.length; }
    p.appendChild(document.createTextNode(text.slice(at)));
  }
  /** הכותרת של מה שמדברים עליו עכשיו. נשארת למעלה כל עוד גוללים בתוך התשובות שלו. */
  function band(tag, title, note, other) {
    var h = node(tag, null, 'band' + (other ? ' other' : ''));
    h.appendChild(node('span', title)); var s = node('small'); [].concat(note || []).forEach(function (t) { s.appendChild(node('em', t)); }); if (s.firstChild) h.appendChild(s); return h;
  }
  function labels() { var F = H.state().form; return uniq(F.events.concat(F.original).map(function (x) { return x.short; }).filter(Boolean)); }
  function line(head, i, q) {
    var w = node('div', null, 'ans' + (i.r || i.ev ? '' : ' flat')), b = node('div'); if (i.r || i.ev) w.appendChild(H.rate(i.raw));
    b.appendChild(node('b', head)); w.appendChild(b); if (!i.x) return w;
    if (!i.ev) { var t = b.appendChild(node('span', /[?:]$/.test(head) ? ' ' : ': ')); marked(t, i.x, q); return w; }
    var known = labels(), part = null; // כל שורה שמתחילה בכותרת קצרה, כמו "אהבתי", מקבלת שורה משלה
    i.x.split('\n').forEach(function (row) {
      var l = known.filter(function (k) { return row.indexOf(k + ': ') === 0; })[0];
      if (l || !part) { part = b.appendChild(node('p')); if (l) { part.appendChild(node('span', l + ': ', 'lbl')); row = row.slice(l.length + 2); } } else row = '\n' + row;
      marked(part, row, q);
    });
    return w;
  }
  function byDay(items, q, low) {
    var m = by(items, 'd'), filtered = q || low;
    return Object.keys(m).sort().reverse().map(function (d) {
      return function () {
        var c = node('div', null, 'dcard'), h = node('h3', label(d) + '/' + d.slice(0, 4) + ' '), all = m[d], t = by(all, 't');
        if (!filtered) h.appendChild(node('span', 'ממוצע ' + f1(mean(all)) + ', ענו ' + uniq(all.map(function (i) { return i.n; })).length)); c.appendChild(h);
        if (!filtered && !R.names.length && !R.ev) { var miss = H.state().roster.filter(function (n) { return D.first[n] && D.first[n] <= d && !has(d, n); }); if (miss.length) c.appendChild(node('p', (d === H.state().today ? 'עוד לא ענו: ' : 'לא ענו: ') + miss.join(', '), 'hint first')); }
        uniq(all.map(function (i) { return i.t; })).forEach(function (title) {
          var g = t[title].slice().sort(function (x, y) { return (x.r || 99) - (y.r || 99); }), a = mean(g), s = c.appendChild(node('section', null, 'group'));
          // שאלה ארוכה לא נכנסת לפס שנשאר למעלה, אלא מופיעה במלואה מתחתיו
          var ask = g[0].ev ? '' : title.indexOf('שאלה יומית: ') === 0 ? 'שאלה יומית' : title.length > 60 ? 'שאלה נוספת' : '';
          var note = [label(d)].concat(a == null || filtered ? [] : 'ממוצע ' + f1(a));
          s.appendChild(band('h4', ask || title, note, !g[0].ev)); if (ask) s.appendChild(node('p', title.replace('שאלה יומית: ', ''), 'ask'));
          // מי שלא כתב כלום מרוכז בשורה אחת. דירוג נמוך תמיד מקבל שורה משלו
          var own = g.filter(function (i) { return filtered || i.x || isLow(i); }), rest = g.filter(function (i) { return own.indexOf(i) < 0; });
          own.forEach(function (i) { s.appendChild(line(i.n, i, q)); });
          var gave = rest.filter(function (i) { return i.r; }), not = rest.filter(function (i) { return !i.r; });
          if (gave.length) s.appendChild(node('p', 'בלי הערה: ' + gave.map(function (i) { return i.n + ' ' + i.r; }).join(', '), 'quiet'));
          if (not.length) s.appendChild(node('p', 'לא היו או לא דירגו: ' + not.map(function (i) { return i.n; }).join(', '), 'quiet'));
        });
        return c;
      };
    });
  }
  function byPerson(items, q) {
    var out = [];
    everyone().forEach(function (n) {
      var m = by(items.filter(function (i) { return i.n === n; }), 'd');
      Object.keys(m).sort().reverse().forEach(function (d) {
        out.push(function () {
          var c = node('div', null, 'dcard'), whole = D.items.filter(function (i) { return i.d === d; });
          c.appendChild(band('h3', (R.names.length === 1 ? '' : n + ', ') + label(d), 'ממוצע ' + f1(mean(whole.filter(function (i) { return i.n === n; }))) + ', הקבוצה ' + f1(mean(whole))));
          m[d].forEach(function (i) { c.appendChild(line(i.t, i, q)); }); return c;
        });
      });
    });
    return out;
  }
  function print() {
    drawReport(true); var t = document.title; document.title = 'משוב ' + el('rTitle').textContent.replace(/[/:]/g, '.');
    window.addEventListener('afterprint', function () { document.title = t; drawReport(); }, { once: true });
    window.print();
  }
  var opened = false; // הגיעו לדוח מקישור מסוים, ולכן לא מסננים לבד
  function open(from, to, names, preset) {
    H.go('Reports', function () {
      R.from = from; R.to = to; R.names = names || []; R.mine = false; opened = true; R.ev = ''; R.shown = PAGE; R.preset = preset || (from === to ? '' : 'custom'); el('rFind').value = ''; R.below = 0;
      if (D && from === to && from === lastDay()) R.preset = 'last';
    });
  }

  // ---------- מופעים ----------
  function eventGroups(items) {
    var g = {}; rated(items).forEach(function (i) { var k = plain(i.t); (g[k] = g[k] || { name: i.t, items: [] }).items.push(i); });
    return Object.keys(g).map(function (k) { var x = g[k]; x.days = uniq(x.items.map(function (i) { return i.d; })).sort(); return x; });
  }
  function drawEventNames() {
    var g = eventGroups(D.items).sort(function (a, b) { return b.days.length - a.days.length || (a.name < b.name ? -1 : 1); }), dl = el('evNames'), chips = el('evChips'); dl.textContent = ''; chips.textContent = '';
    var chip = function (text, name) { var b = chips.appendChild(btn(text, function () { setEvent(name); })); b.setAttribute('aria-pressed', String(R.ev === name)); };
    chip('כל המופעים', ''); g.forEach(function (e, i) { dl.appendChild(new Option(e.name)); if (i < 8) chip(e.name, e.name); });
    el('evq').value = R.ev;
  }
  /** שם מלא של מופע, או כל המופעים שהשם שלהם מכיל את מה שנכתב. */
  function onlyEvent(items) {
    var q = plain(R.ev); if (!q) return items;
    var all = D.items.filter(function (i) { return i.ev; }), exact = all.some(function (i) { return plain(i.t) === q; });
    return items.filter(function (i) { return i.ev && (exact ? plain(i.t) === q : plain(i.t).indexOf(q) >= 0); });
  }
  /** מופע נבחר כדי לראות את כל הפעמים שהיה, ולכן יום אחד מתרחב לכל התאריכים. בניקוי חוזרים לטווח שהיה. */
  function setEvent(name) {
    name = name.trim(); if (name === R.ev) { pan('', 'rEv'); return; }
    if (name && !R.ev) { R.was = [R.preset, R.from, R.to]; if (R.from === R.to) R.preset = 'all'; }
    if (!name && R.was) { R.preset = R.was[0]; R.from = R.was[1]; R.to = R.was[2]; R.was = null; }
    R.ev = name; R.shown = PAGE; pan('', 'rEv'); drawReportFilters(); drawReport();
  }
  function openEvent(name) { H.go('Reports', function () { R.was = ['last']; R.preset = 'all'; R.names = []; R.mine = false; opened = true; R.below = 0; R.ev = name; R.shown = PAGE; el('rFind').value = ''; }); }

  // ---------- מגמות ----------
  function drawTrendFilters() { fit(T); el('tMax').textContent = H.state().maxRating; rangePicker(el('panTrend'), T, function () { el('tDate').textContent = dateText(T); drawTrends(); }); el('tDate').textContent = dateText(T); }
  function compareChips(box) {
    box.appendChild(node('p', 'השוואה לחניכים (עד שלושה)', 'lab')); var w = box.appendChild(node('div', null, 'chips tight'));
    everyone().forEach(function (n) {
      var on = T.picks[n] != null, b = btn(n, function () {
        if (on) delete T.picks[n]; else { var used = Object.keys(T.picks).map(function (k) { return T.picks[k]; }), free = [0, 1, 2].filter(function (s) { return used.indexOf(s) < 0; })[0]; if (free == null) { H.say('אפשר להשוות עד שלושה חניכים', true); return; } T.picks[n] = free; }
        var y = window.scrollY; H.keepFocus(drawTrends); window.scrollTo(0, y);
      }); b.dataset.k = 'cmp' + n; b.setAttribute('aria-pressed', String(on)); w.appendChild(b);
    });
  }
  var moreOpen = false;
  function drawTrends() {
    var box = el('tBody'); box.textContent = '';
    var items = within(T.from, T.to), days = uniq(rated(items).map(function (i) { return i.d; })).sort(), m = by(items, 'd');
    if (!days.length) { box.appendChild(node('p', 'אין דירוגים בטווח הזה.', 'hint')); return; }
    var people = everyone().filter(function (n) { return items.some(function (i) { return i.n === n; }); }), P = by(items, 'n');
    var stats = people.map(function (n) {
      var mine = P[n], done = daysIn(T.from, T.to).filter(function (d) { return has(d, n); }).length;
      return { n: n, avg: mean(mine), gap: gap(mine), move: move(mine), done: done, miss: missedDays(n, T.from, T.to).length, low: rated(mine).filter(isLow).length };
    });
    var groups = eventGroups(items).map(function (g) {
      var a = avg(g.items.map(function (i) { return i.r; })), v = avg(g.items.map(function (i) { return (i.r - a) * (i.r - a); }));
      var dm = by(g.items, 'd'), half = Math.floor(g.days.length / 2), side = function (ds) { return avg(ds.map(function (d) { return mean(dm[d]); })); };
      return { name: g.name, days: g.days.length, count: g.items.length, avg: a, sd: Math.sqrt(v), move: g.days.length >= 4 ? side(g.days.slice(-half)) - side(g.days.slice(0, half)) : null };
    });
    var solid = groups.filter(function (g) { return g.count >= 5; }).sort(function (a, b) { return a.avg - b.avg; });

    // מה בולט
    var say = section(box, 'מה בולט'), ul = say.appendChild(node('ul')), tell = function (t) { ul.appendChild(node('li', t)); };
    var moved = stats.filter(function (s) { return s.move != null; }).sort(function (a, b) { return a.move - b.move; });
    var len = Math.round((parse(T.to) - parse(T.from)) / 864e5) + 1, before = mean(within(shift(T.from, -len), shift(T.from, -1)));
    tell('הממוצע בטווח הוא ' + f1(mean(items)) + (before == null ? '.' : ', לעומת ' + f1(before) + ' בתקופה הקודמת באותו אורך.'));
    if (solid.length > 1) { tell('המופע עם הדירוג הגבוה ביותר: ' + solid[solid.length - 1].name + ' (' + f1(solid[solid.length - 1].avg) + '). הנמוך ביותר: ' + solid[0].name + ' (' + f1(solid[0].avg) + ').'); }
    if (moved.length && moved[0].move <= -0.3) tell('הירידה הגדולה ביותר: ' + moved[0].n + ', ' + signed(moved[0].move) + ' בחמשת הימים האחרונים לעומת הימים שלפניהם.');
    if (moved.length && moved[moved.length - 1].move >= 0.3) tell('העלייה הגדולה ביותר: ' + moved[moved.length - 1].n + ', ' + signed(moved[moved.length - 1].move) + ' בחמשת הימים האחרונים לעומת הימים שלפניהם.');
    var absent = stats.slice().sort(function (a, b) { return b.miss - a.miss; })[0]; if (absent && absent.miss > 1) tell('הכי הרבה ימים בלי משוב: ' + absent.n + ', ' + absent.miss + ' ימים.');
    var split = solid.slice().sort(function (a, b) { return b.sd - a.sd; })[0]; if (split && split.sd >= 1) tell('המופע שהכי חילק את הקבוצה: ' + split.name + '. חלק דירגו גבוה וחלק נמוך.');

    // קו זמן
    var picks = Object.keys(T.picks).sort(function (a, b) { return T.picks[a] - T.picks[b]; });
    var last = days[days.length - 1], got = uniq(items.filter(function (i) { return i.d === last; }).map(function (i) { return i.n; })).length, all = H.state().roster.length;
    var cs = section(box, 'הממוצע היומי', last === H.state().today && got < all ? 'היום האחרון עוד חלקי: ענו ' + got + ' מתוך ' + all + '.' : '');
    lineChart(cs, days, [{ name: 'כל הקבוצה', color: GROUP, values: days.map(function (d) { return mean(m[d]); }) }].concat(picks.map(function (n) {
      return { name: n, color: SLOTS[T.picks[n]], values: days.map(function (d) { return mean(m[d].filter(function (i) { return i.n === n; })); }) };
    })));

    compareChips(cs);
    var spot = box.appendChild(node('div')); // טבלת החניכים, לפני מפת החום

    // מפת חום
    var heat = section(box, 'כל חניך בכל יום', 'מהיום האחרון אחורה. אפשר לגלול הצידה לימים קודמים. לחיצה על תא פותחת את הדוח של אותו יום.'), back = days.slice().reverse();
    var ht = table(['חניך'].concat(back.map(short)), people.map(function (n) {
      return [n].concat(back.map(function (d) {
        if (!has(d, n)) return node('span', '·', 'none');
        var a = mean(m[d].filter(function (i) { return i.n === n; })), b = btn(f1(a), function () { open(d, d, [n]); }, H.rate(a == null ? '' : f1(a)).className); b.setAttribute('aria-label', n + ', ' + label(d) + ', ממוצע ' + f1(a)); return b;
      }));
    })); ht.classList.add('heat'); heat.appendChild(ht);
    heat.appendChild(node('p', 'אדום: עד ' + H.state().lowRating + '. צהוב: מתחת ל-' + (H.state().maxRating - 1) + '. ירוק: ' + (H.state().maxRating - 1) + ' ומעלה. נקודה: לא מילא.', 'hint'));

    // חניכים
    var pt = section(spot, 'חניכים, מהירידה הגדולה לעלייה', 'לעומת הקבוצה: \u200e+0.4 אומר שדירג גבוה יותר מהאחרים באותם מופעים. שינוי לאחרונה: חמשת הימים האחרונים לעומת הימים שלפניהם, משמונה ימים ומעלה.');
    pt.appendChild(table(['חניך', 'ממוצע', 'לעומת הקבוצה', 'שינוי לאחרונה', 'ימים שמילא', 'דירוגים נמוכים'], stats.sort(function (a, b) { return (a.move == null ? 9 : a.move) - (b.move == null ? 9 : b.move); }).map(function (s) {
      return [link(s.n, function () { open(T.from, T.to, [s.n], T.preset); }), score(s.avg), signed(s.gap), signed(s.move), s.done + '/' + (s.done + s.miss), s.low];
    }), 4));

    // מופעים
    var more = node('details', null, 'box'); more.appendChild(node('summary', 'עוד על המופעים וימי השבוע')); more.open = moreOpen; more.ontoggle = function () { moreOpen = more.open; }; box.appendChild(more); box = more;
    var rep = groups.filter(function (g) { return g.days >= 3; }).sort(function (a, b) { return b.days - a.days; });
    var name = function (g) { return link(g.name, function () { openEvent(g.name); }); };
    if (rep.length) section(box, 'מופעים שחוזרים', '"שינוי" משווה את המחצית האחרונה של הפעמים לראשונה, מארבע פעמים ומעלה.').appendChild(table(['מופע', 'פעמים', 'ממוצע', 'שינוי'], rep.map(function (g) { return [name(g), g.days, score(g.avg), signed(g.move)]; })));
    if (solid.length > 3) {
      var k = Math.min(5, Math.floor(solid.length / 2)), rows = function (l) { return l.map(function (g) { return [name(g), score(g.avg), g.count]; }); };
      section(box, 'המופעים הגבוהים ביותר', 'רק מופעים עם חמישה דירוגים ומעלה.').appendChild(table(['מופע', 'ממוצע', 'דירוגים'], rows(solid.slice(-k).reverse())));
      section(box, 'המופעים הנמוכים ביותר').appendChild(table(['מופע', 'ממוצע', 'דירוגים'], rows(solid.slice(0, k))));
      var wide = solid.filter(function (g) { return g.sd >= 0.8; }).sort(function (a, b) { return b.sd - a.sd; }).slice(0, 5);
      if (wide.length) section(box, 'מופעים שחילקו את הקבוצה', 'פיזור גדול: חלק אהבו וחלק לא. הממוצע לבדו לא מראה את זה.').appendChild(table(['מופע', 'ממוצע', 'כמה נתנו כל דירוג'], wide.map(function (g) {
        var c = {}; items.forEach(function (i) { if (i.ev && i.r && plain(i.t) === plain(g.name)) c[i.r] = (c[i.r] || 0) + 1; });
        return [name(g), score(g.avg), Object.keys(c).sort().reverse().map(function (r) { return r + ': ' + c[r]; }).join(' | ')];
      })));
    }

    // ימי השבוע
    var wd = {}; days.forEach(function (d) { var k = parse(d).getUTCDay(); (wd[k] = wd[k] || []).push(mean(m[d])); });
    if (Object.keys(wd).length > 1 && days.length >= 6) {
      var ws = section(box, 'לפי יום בשבוע'), max = H.state().maxRating;
      Object.keys(wd).sort().forEach(function (k) {
        var r = node('div', null, 'bar'), track = node('span', null, 'track'), fill = node('i'), a = avg(wd[k]); fill.style.width = a / max * 100 + '%'; track.appendChild(fill);
        r.appendChild(node('span', H.names[k])); r.appendChild(track); r.appendChild(node('b', f1(a))); r.title = wd[k].length === 1 ? 'יום אחד' : wd[k].length + ' ימים'; ws.appendChild(r);
      });
    }
    var ex = extraRows(items); if (ex.length) section(box, 'שאלות נוספות').appendChild(table(['שאלה', 'תוצאה', 'תשובות'], ex));
  }

  el('dataRefresh').onclick = function () { load(true); }; Array.prototype.forEach.call(document.querySelectorAll('.fresh'), function (f) { f.onclick = function () { load(true); }; });
  var tick = function () { if (D && document.visibilityState === 'visible' && !el('app').hidden && current() && stale()) load(false); };
  setInterval(tick, 60000); document.addEventListener('visibilitychange', tick);
  el('rFind').oninput = function () { R.shown = PAGE; drawReport(); };
  el('rMine').onclick = function () { // בפעם הראשונה בוחרים מי הם, ואחר כך הכפתור מדליק ומכבה
    if (!H.mine.get().length) { choosing = true; el('panWho').hidden = true; pan('rWho'); drawReportFilters(); return; }
    setMine(!R.mine); pan(''); drawReportFilters(); drawReport();
  };
  el('rPrint').onclick = el('rPrint2').onclick = print;
  el('evq').onchange = function () { if (D) setEvent(el('evq').value); };
  var wide = window.innerWidth;
  window.addEventListener('resize', function () { if (window.innerWidth === wide || !D) return; wide = window.innerWidth; if (!el('viewTrends').hidden) drawTrends(); else if (!el('viewReports').hidden && R.ev) drawReport(); });

  return {
    open: open, check: check,
    snap: function () { return { R: JSON.parse(JSON.stringify(R)), T: JSON.parse(JSON.stringify(T)), find: el('rFind').value }; },
    restore: function (s) { R = s.R; T = s.T; el('rFind').value = s.find; },
    show: function () { pan(''); bar(); if (current()) load(false); },
  };
}
