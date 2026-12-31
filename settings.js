/* ההגדרות של האתר, למנהלים בלבד. השרת בודק את ההרשאה בכל פעולה. */
(function () {
  'use strict';
  if (window.top !== window.self) { document.body.textContent = 'הדף לא נפתח בתוך אתר אחר.'; return; } // נגד הטמעה בדף זר
  var S = null, busy = false, msgTimer, dirty = {}, team = [], DAYS = [['SUNDAY', 'ראשון'], ['MONDAY', 'שני'], ['TUESDAY', 'שלישי'], ['WEDNESDAY', 'רביעי'], ['THURSDAY', 'חמישי'], ['FRIDAY', 'שישי'], ['SATURDAY', 'שבת']];
  function el(id) { return document.getElementById(id); }
  function node(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function btn(text, fn, cls) { var b = node('button', text, cls); b.type = 'button'; b.onclick = fn; return b; }
  function parse(d) { var p = d.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); }
  function say(text, bad) { var m = el('msg'); m.textContent = text; m.className = bad ? 'bad' : ''; m.style.display = 'block'; clearTimeout(msgTimer); msgTimer = setTimeout(function () { m.style.display = 'none'; }, bad ? 9000 : 3500); }
  function fail(e) { el('loading').hidden = true; say(e.message || String(e), true); }
  function names(id) { return el(id).value.split('\n').map(function (x) { return x.trim(); }).filter(String); }

  var auth = Auth({
    el: el, fail: fail, hide: ['loading', 'app', 'links'], text: 'ההגדרות פתוחות למנהלים בלבד. נכנסים עם חשבון Google שאושר.',
    back: function () { if (S) { el('app').hidden = false; el('links').hidden = false; } else el('loading').hidden = false; },
    moved: function () { el('back').hidden = false; },
  }), call = auth.call;

  /** פעולה בשרת. part = החלק בדף שנשמר, ורק הוא נטען מחדש. מה שלא נשמר בשאר הדף נשאר. */
  function run(button, part, fn, args, done) {
    if (busy) return; busy = true; var text = button.textContent; button.disabled = true; button.textContent = 'רגע...';
    var back = function () { busy = false; button.disabled = false; button.textContent = text; };
    call(fn, args, function (s) { back(); if (part) dirty[part] = false; if (part === 'all') dirty = {}; if (s && s.team) { S = s; render(); } done(s); }, function (e) { back(); fail(e); });
  }

  function render() {
    el('loading').hidden = true; el('login').hidden = true; el('app').hidden = false; el('links').hidden = false; el('update').hidden = S.ready && !S.needsUpdate;
    auth.menu('settings.html', S.links.external, true, [['גיליון הנתונים', S.links.data], ['עריכת הטופס', S.links.form]]);
    if (!dirty.team) { team = S.team.map(function (t) { return Object.assign({}, t); }); drawTeam(); }
    if (!dirty.roster) { el('roster').value = S.roster.join('\n'); el('cohort').value = S.cohort; count(); }
    if (!dirty.config) drawFields();
    var C = el('cycles'); C.textContent = ''; el('past').hidden = !S.cycles.length;
    S.cycles.slice().reverse().forEach(function (c) {
      var d = node('div', null, 'item'), t = node('div'); t.appendChild(node('b', c.name)); var s = node('small', 'עד ' + when(c.until)); t.appendChild(s); d.appendChild(t); var l = node('div', null, 'links');
      [['משובים', c.data], ['טופס', c.form], ['אנשי חוץ', c.external]].forEach(function (x) { if (!x[1]) return; var a = node('a', x[0]); a.href = x[1]; a.target = '_blank'; a.rel = 'noopener'; l.appendChild(a); }); d.appendChild(l); C.appendChild(d);
    });
    el('account').textContent = 'המערכת רצה מהחשבון ' + S.account + '. הטפסים והגיליונות נוצרים בו, והמיילים נשלחים ממנו.';
  }

  // ---------- צוות ----------
  function drawTeam(focus) {
    var T = el('team'); T.textContent = '';
    team.forEach(function (t) {
      var r = node('div', null, 'mem'), own = t.email === S.account, me = t.email === S.me, input;
      if (t.fresh) { input = node('input'); input.type = 'email'; input.value = t.email; input.placeholder = 'name@gmail.com'; input.setAttribute('aria-label', 'כתובת המייל של איש הצוות החדש'); input.oninput = function () { t.email = input.value.trim(); dirty.team = true; }; r.appendChild(input); }
      else r.appendChild(node('bdi', t.email + (me ? ' (אתה)' : own ? ' (מריץ את המערכת)' : '')));
      [['admin', 'מנהל', own || me], ['mail', 'מקבל סיכומים', false]].forEach(function (x) {
        var l = node('label'), c = node('input'); c.type = 'checkbox'; c.checked = !!t[x[0]]; c.disabled = x[2]; c.onchange = function () { t[x[0]] = c.checked; dirty.team = true; }; l.appendChild(c); l.appendChild(node('span', x[1])); r.appendChild(l);
      });
      if (own || me) r.appendChild(node('span')); else { var b = btn('✕', function () { team.splice(team.indexOf(t), 1); dirty.team = true; drawTeam(); }); b.setAttribute('aria-label', 'הסרת ' + (t.email || 'השורה')); r.appendChild(b); }
      T.appendChild(r); if (focus && t === team[team.length - 1]) input.focus();
    });
  }
  el('addMem').onclick = function () { team.push({ email: '', admin: false, mail: true, fresh: true }); dirty.team = true; drawTeam(true); };
  el('saveTeam').onclick = function () {
    var gone = S.team.filter(function (t) { return !team.some(function (x) { return x.email.toLowerCase() === t.email; }); });
    if (gone.length && !confirm('להסיר את ' + gone.map(function (t) { return t.email; }).join(', ') + '? הגישה לאתר תיחסם מיד.')) return;
    run(this, 'team', 'saveTeam', [team.map(function (t) { return { email: t.email, admin: t.admin, mail: t.mail }; })], function () { say('הצוות נשמר'); });
  };

  // ---------- חניכים ----------
  function count() { var n = names('roster').length; el('count').textContent = n ? '(' + n + ')' : ''; }
  el('roster').oninput = function () { dirty.roster = true; count(); }; el('cohort').oninput = function () { dirty.roster = true; };
  el('saveRoster').onclick = function () {
    var gone = S.roster.filter(function (x) { return names('roster').indexOf(x) < 0; });
    if (gone.length && !confirm('השמות האלה ירדו מהטופס: ' + gone.join(', ') + '. התשובות שלהם נשארות. להמשיך?')) return;
    run(this, 'roster', 'saveRoster', [names('roster'), el('cohort').value], function () { say('החניכים נשמרו והטופס עודכן'); });
  };

  // ---------- הגדרות ----------
  var F = {};
  // שדה שתלוי בסימון אחר מופיע רק כשהסימון פעיל
  var NEEDS = { MORNING_HOUR: 'SEND_MORNING_IF_INCOMPLETE', WEEKLY_DAY: 'SEND_WEEKLY', WEEKLY_HOUR: 'SEND_WEEKLY', EXTERNAL_WEEKLY_DAY: 'EXTERNAL_WEEKLY', EXTERNAL_WEEKLY_HOUR: 'EXTERNAL_WEEKLY', PUBLISH_HOUR: 'AUTO_PUBLISH', OPEN_HOUR: 'OPEN_BY_HOUR' };
  function fitFields() { Object.keys(NEEDS).forEach(function (k) { if (F[k] && F[NEEDS[k]]) F[k][1].parentNode.hidden = !F[NEEDS[k]][1].checked; }); }
  function drawFields() {
    F = {}; Array.prototype.forEach.call(document.querySelectorAll('[data-group]'), function (box) {
      box.textContent = '';
      S.fields.filter(function (f) { return f.group === box.dataset.group; }).forEach(function (f) {
        var l = node('label', null, 'fld' + (f.kind === 'sheet' || f.kind === 'text' || f.kind === 'long' ? ' wide' : '')), t = node('span', f.label), i; if (f.hint) t.appendChild(node('small', f.hint));
        if (f.kind === 'bool') { i = node('input'); i.type = 'checkbox'; i.checked = f.value; }
        else if (f.kind === 'hour' || f.kind === 'day') { i = node('select'); if (f.kind === 'day') DAYS.forEach(function (d) { i.appendChild(new Option(d[1], d[0])); }); else for (var h = 0; h < 24; h++) i.appendChild(new Option(h + ':00', h)); i.value = f.value; }
        else if (f.kind === 'long') { i = node('textarea'); i.value = f.value; i.rows = f.value.split('\n').length + 1; i.maxLength = 1200; }
        else { i = node('input'); i.type = 'text'; i.value = f.value == null ? '' : f.value; if (f.kind === 'count' || f.kind === 'rating') i.inputMode = 'numeric'; if (f.kind === 'sheet' || f.kind === 'phone') i.dir = 'ltr'; }
        i.onchange = i.oninput = function () { dirty.config = true; fitFields(); }; F[f.key] = [f, i]; l.appendChild(t); l.appendChild(i); box.appendChild(l);
      });
    });
    fitFields();
  }
  el('saveConfig').onclick = function () {
    var v = {}; Object.keys(F).forEach(function (k) { var f = F[k][0], i = F[k][1], x = f.kind === 'bool' ? i.checked : f.kind === 'hour' ? Number(i.value) : i.value.trim(); if (String(x) !== String(f.value == null ? '' : f.value).trim()) v[k] = x; });
    if (!Object.keys(v).length) { dirty.config = false; say('אין מה לשמור, שום דבר לא השתנה'); return; }
    run(this, 'config', 'saveConfig', [v], function () { say('ההגדרות נשמרו ופועלות מעכשיו'); });
  };

  // ---------- מחזור חדש והעברה ----------
  el('newCycle').onclick = function () {
    var n = el('cName').value.trim(), b = this; if (!n) { say('חסר שם למחזור החדש', true); el('cName').focus(); return; }
    if (!confirm('לפתוח את "' + n + '"? הטופס של "' + (S.cohort || 'המחזור הנוכחי') + '" ייסגר, ולחניכים החדשים יהיה קישור חדש.')) return;
    run(b, 'all', 'newCycle', [{ name: n, start: el('cStart').value, roster: names('cRoster'), keepPeople: el('cPeople').checked }], function () { ['cName', 'cStart', 'cRoster'].forEach(function (id) { el(id).value = ''; }); window.scrollTo(0, 0); say('המחזור החדש נפתח'); });
  };
  el('handOver').onclick = function () {
    var u = el('toUrl').value.trim(); if (!u) { say('חסרה כתובת', true); return; }
    if (!confirm('המיילים והעדכונים כאן ייכבו, וכל מי שייכנס לכתובת הזאת יופנה אל ' + u + '. להמשיך?')) return;
    run(this, null, 'handOver', [u], function () { dirty = {}; say('הועבר. עכשיו מפעילים את המערכת החדשה'); });
  };
  el('back').onclick = function () { if (!confirm('להחזיר את המיילים והעדכונים לכתובת הזאת? אם המערכת החדשה פועלת, צריך לכבות אותה כדי שלא יישלח הכול פעמיים.')) return; run(this, null, 'takeBack', [], function () { el('back').hidden = true; say('המערכת חזרה לכאן'); }); };
  el('doUpdate').onclick = function () { run(this, null, 'install', [], function () { say('העדכון פועל'); }); };
  el('doOut').onclick = function () { if (confirm('לנתק את כל המכשירים, שלך ושל הצוות? כולם יצטרכו להיכנס שוב עם Google.')) run(this, null, 'disconnectAll', [], function () { location.reload(); }); };
  el('security').addEventListener('toggle', function () { if (this.open) loadSecurity(); });
  window.addEventListener('beforeunload', function (e) { if (dirty.team || dirty.roster || dirty.config) e.preventDefault(); });

  // ---------- אבטחה ----------
  function when(t) { return t ? parse(t.slice(0, 10)).getUTCDate() + '/' + (parse(t.slice(0, 10)).getUTCMonth() + 1) + (t.length > 10 ? ' בשעה ' + t.slice(11, 16) : '') : ''; }
  function item(title, parts, button) { // bdi: כתובות באנגלית לא מערבבות את סדר השורה
    var d = node('div', null, 'item'), t = node('div'), s = node('small'); t.appendChild(node('bdi', title));
    parts.filter(String).forEach(function (p, i) { if (i) s.appendChild(document.createTextNode(' · ')); s.appendChild(node('bdi', p)); });
    t.appendChild(s); d.appendChild(t); if (button) d.appendChild(button); return d;
  }
  function loadSecurity() {
    el('secSum').textContent = 'טוען...'; el('secBody').hidden = true;
    call('getSecurity', [], showSecurity, function (e) { el('secSum').textContent = 'הטעינה נכשלה. אפשר לסגור ולפתוח שוב.'; fail(e); });
  }
  function showSecurity(x) {
    var KINDS = [['session', 'חיבור שפג או לא מוכר'], ['token', 'אישור Google לא תקף'], ['account', 'חשבון שלא ברשימה'], ['bad', 'בקשה לא תקינה']];
    var total = function (d) { return KINDS.reduce(function (n, k) { return n + (d[k[0]] || 0); }, 0); }, n = total(x.rejects[x.today] || {});
    el('secBody').hidden = false;
    el('secSum').textContent = (x.devices.length === 1 ? 'מכשיר אחד מחובר' : x.devices.length + ' מכשירים מחוברים') + '. היום ' + (n === 0 ? 'לא נדחו ניסיונות כניסה.' : n === 1 ? 'נדחה ניסיון כניסה אחד.' : 'נדחו ' + n + ' ניסיונות כניסה.');
    var D = el('secDevices'); D.textContent = '';
    x.devices.forEach(function (d) {
      var name = d.device || 'מכשיר שנכנס לפני הפעלת הניטור', b = d.here ? null : btn('ניתוק', function () {
        if (!confirm('לנתק את המכשיר של ' + d.email + '?')) return;
        b.disabled = true; call('disconnectDevice', [d.id], function (r) { showSecurity(r); say('המכשיר נותק'); }, function (e) { b.disabled = false; fail(e); });
      });
      if (b) b.setAttribute('aria-label', 'ניתוק ' + d.email + ', ' + name);
      D.appendChild(item(d.email, [name, d.here ? 'המכשיר הזה' : '', d.since ? 'נכנס ב-' + when(d.since) : '', 'פעיל לאחרונה ' + (d.last === x.today ? 'היום' : 'ב-' + when(d.last))], b));
    });
    var E = el('secEvents'), draw = function (all) {
      E.textContent = '';
      x.events.slice(0, all ? 100 : 10).forEach(function (r) { E.appendChild(item(r[2], [when(r[0]), r[1], r[3]])); });
      if (!x.events.length) E.appendChild(node('p', 'עוד לא נרשם כלום.', 'hint'));
      if (!all && x.events.length > 10) E.appendChild(btn('הצגת עוד', function () { draw(true); }, 'link'));
    };
    draw(false);
    var R = el('secRejects'), days = Object.keys(x.rejects).sort().reverse(); R.textContent = '';
    days.forEach(function (d) { R.appendChild(item((total(x.rejects[d]) === 1 ? 'דחייה אחת' : total(x.rejects[d]) + ' דחיות') + ' ב-' + when(d), KINDS.filter(function (k) { return x.rejects[d][k[0]]; }).map(function (k) { return k[1] + ': ' + x.rejects[d][k[0]]; }))); });
    if (!days.length) R.appendChild(node('p', 'לא נדחו ניסיונות.', 'hint'));
    el('secNote').textContent = 'הניטור פועל מאז ' + when(x.since) + ', והדחיות נשמרות 30 יום. דחיות בודדות הן בדרך כלל חיבור שפג.' + (x.alertAt ? ' מ-' + x.alertAt + ' דחיות בשעה נשלחת אליך התראה.' : '');
  }

  call('getSettings', [], function (s) { S = s; render(); });
})();
