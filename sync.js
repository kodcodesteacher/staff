/*
 * שמירה ברקע. כל שינוי מוצג מיד ונכנס לתור, והתור נשלח לשרת בלי לעצור את מי שעובד.
 * base הוא מה שהשרת אישר, ops הם שינויים שעוד לא אושרו, ומה שמוצג הוא base ועליו ops.
 * שינוי שנכשל יורד מהתצוגה ונשאר ב-fails, עד שמחליטים אם לנסות שוב או לוותר. מה שהשרת אישר נשמר בדפדפן לחודש, כדי שהדף ייפתח מיד.
 */
function Sync(H) {
  'use strict';
  var base = null, ops = [], fails = [], sending = 0, offline = false, savedAt = 0, gen = 0, timer = null, wait = 3000, seq = 0;
  var prefix = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return (b + 256).toString(16).slice(1); }).join('');
  function uid() { return prefix + '-' + (++seq); }
  function find(list, id) { return list.filter(function (r) { return r.id === id; })[0]; }

  /** לכל שורה יש מזהה קבוע בדף, גם אם מספר השורה בגיליון משתנה. named: מזהה -> מספר שורה, מהשרת. */
  function adopt(kind, rows, named) {
    var old = base ? base[kind].slice() : [], byN = {}, key = function (r) { return r.was.join('\u0001'); };
    Object.keys(named || {}).forEach(function (id) { byN[named[id]] = id; old = old.filter(function (r) { return r.id !== id; }); });
    var take = function (r, test) { var hit = old.filter(test), o = hit.filter(function (x) { return x.n === r.n; })[0] || hit[0]; if (o) { r.id = o.id; old.splice(old.indexOf(o), 1); } };
    rows.forEach(function (r) { if (byN[r.n]) r.id = byN[r.n]; });
    rows.forEach(function (r) { if (!r.id) take(r, function (o) { return key(o) === key(r); }); });
    rows.forEach(function (r) { if (!r.id) take(r, function (o) { return o.n === r.n && o.name === r.name; }); }); // מישהו ערך אותה בגיליון
    rows.forEach(function (r) { if (!r.id) r.id = uid(); });
    return rows;
  }

  function view() {
    var v = Object.assign({}, base); ['invites', 'people', 'topics'].forEach(function (k) { v[k] = base[k].map(function (r) { return Object.assign({}, r); }); });
    ops.forEach(function (o) {
      if (o.op === 'topic') { var t = v.topics.filter(function (x) { return x.date === o.date; })[0]; if (t) v.topics.forEach(function (x) { if (x === t || (t.group && x.group === t.group)) { x.text = o.text; x.pend = true; } }); return; }
      if (o.op === 'add') o.rows.forEach(function (r, i) { v[o.kind].push(Object.assign({}, H.blank, r.values, { id: r.id, n: 1e6 + i, pend: true })); });
      if (o.op === 'set') o.ids.forEach(function (id) { var r = find(v[o.kind], id); if (r) Object.assign(r, o.values, { pend: true }); });
      if (o.op === 'del') v[o.kind] = v[o.kind].filter(function (r) { return o.ids.indexOf(r.id) < 0; });
    });
    return v;
  }

  function wire(o) {
    var x = { id: o.id, op: o.op, kind: o.kind };
    if (o.op === 'topic') { var t = base.topics.filter(function (y) { return y.date === o.date; })[0]; x.date = o.date; x.text = o.text; x.was = t ? t.text : ''; ops.some(function (p) { if (p === o) return true; if (p.op === 'topic' && (p.date === o.date || (t && t.group && base.topics.some(function (y) { return y.date === p.date && y.group === t.group; })))) x.was = p.text; }); }
    if (o.op === 'add') x.rows = o.rows.map(function (r) { return Object.assign({}, r.values, { id: r.id }); });
    if (o.ids) x.refs = o.ids.map(function (id) { var r = find(base[o.kind], id); return r ? { id: id, n: r.n, was: r.was } : { id: id }; });
    if (o.values) x.values = o.values;
    return x;
  }

  function push(o) { o.id = uid(); ops.push(o); H.change(); pump(); return o; }

  function pump() {
    if (sending || !ops.length || !base) return;
    clearTimeout(timer); timer = null;
    var batch = ops.slice(0, 50); sending = batch.length; gen++;
    H.call('applyExternal', [batch.map(wire)], function (r) {
      sending = 0; offline = false; wait = 3000; gen++;
      ['invites', 'people'].forEach(function (k) { if (r[k]) base[k] = adopt(k, r[k], r.ids[k]); }); if (r.topics) base.topics = r.topics; if (H.keep) H.keep(base);
      ops = ops.slice(batch.length);
      r.results.forEach(function (x, i) { if (x.error) fails.push({ op: batch[i], error: x.error, conflict: !!x.conflict }); });
      savedAt = Date.now(); H.change(r.results.some(function (x) { return !x.error; })); pump();
    }, function (e) {
      sending = 0;
      if (e.retry) { offline = true; H.change(); timer = setTimeout(pump, wait); wait = Math.min(wait * 2, 30000); return; } // אותם מזהים, ולכן שליחה חוזרת לא תכפיל
      ops = ops.slice(batch.length); batch.forEach(function (o) { fails.push({ op: o, error: e.message }); }); H.change(); load(function () { pump(); }, function () { pump(); });
    }, 60000);
  }

  /** טעינה מלאה. תשובה שיצאה לפני שמירה כבר לא עדכנית, ולכן מתעלמים ממנה. */
  function load(ok, bad) {
    var g = gen;
    H.call('getExternal', [], function (s) {
      if (g !== gen) { if (ok) ok(false); return; }
      var x = Object.assign({}, s); ['invites', 'people'].forEach(function (k) { x[k] = adopt(k, s[k]); }); base = x; if (H.keep) H.keep(base); savedAt = Date.now(); H.change(); if (ok) ok(true);
    }, bad, 60000);
  }

  window.addEventListener('online', function () { if (offline) { offline = false; pump(); H.change(); } });
  return {
    /** מצב מביקור קודם, עד שהטעינה מסתיימת. השרת בודק התנגשות לפי מה שכתוב בגיליון, ולכן אפשר כבר לעבוד. */
    seed: function (x, t) { ['invites', 'people'].forEach(function (k) { x[k].forEach(function (r) { delete r.id; }); x[k] = adopt(k, x[k]); }); base = x; savedAt = t; H.change(); },
    view: view, load: load, uid: uid, ready: function () { return !!base; }, idle: function () { return !ops.length; }, fails: fails, savedAt: function () { return savedAt; },
    state: function () { return fails.length ? 'fail' : offline ? 'offline' : ops.length ? 'saving' : 'ok'; }, count: function () { return ops.length; },
    now: function () { offline = false; pump(); H.change(); },
    set: function (kind, ids, values, label) { return push({ op: 'set', kind: kind, ids: ids, values: values, label: label }); },
    add: function (kind, list, label) { return push({ op: 'add', kind: kind, rows: list.map(function (v) { return { id: uid(), values: v }; }), label: label }); },
    del: function (kind, ids, label) { return push({ op: 'del', kind: kind, ids: ids, label: label }); },
    topic: function (date, text, label) { return push({ op: 'topic', date: date, text: text, label: label }); },
    /** true אם אפשר לנסות שוב: השורה עוד קיימת. */
    can: function (f) { return !f.op.ids || f.op.ids.every(function (id) { return find(base[f.op.kind], id); }); },
    again: function (f) { fails.splice(fails.indexOf(f), 1); push(Object.assign({}, f.op)); },
    drop: function (f) { fails.splice(fails.indexOf(f), 1); H.change(); },
  };
}
