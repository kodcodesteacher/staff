(function () {
  'use strict';
  if (window.top !== window.self) { document.body.textContent = 'הדף לא נפתח בתוך אתר אחר.'; return; } // נגד הטמעה בדף זר
  var S = null, sel = null, dirty = false, formDirty = false, busy = false, loadedAt = 0, msgTimer;
  var MARK = '{מופע}';
  var NAMES = ['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
  function el(id) { return document.getElementById(id); }
  function node(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function btn(text, fn, cls) { var b = node('button', text, cls); b.type = 'button'; b.onclick = fn; return b; }
  function parse(d) { var p = d.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); }
  function shift(d, n) { var x = parse(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function label(d) { var x = parse(d); return 'יום ' + NAMES[x.getUTCDay()] + ' ' + x.getUTCDate() + '/' + (x.getUTCMonth() + 1); }
  function lines(id) { return el(id).value.split('\n'); }
  function grow(t) { t.style.height = 'auto'; if (t.scrollHeight) t.style.height = t.scrollHeight + 2 + 'px'; }
  function say(text, bad) { var m = el('msg'); m.textContent = text; m.className = bad ? 'bad' : ''; m.style.display = 'block'; clearTimeout(msgTimer); msgTimer = setTimeout(function () { m.style.display = 'none'; }, bad ? 9000 : 3500); }
  function fail(e) { el('loading').hidden = true; say(e.message || String(e), true); }

  var auth = Auth({
    el: el, fail: fail, hide: ['loading', 'app', 'install', 'update', 'links'],
    text: 'כאן צוות הקורס מזין את הלו"ז היומי ורואה את המשובים של החניכים. נכנסים עם חשבון Google שאושר.',
    back: function () { if (S) { el('app').hidden = !S.ready; el('links').hidden = !S.ready; } else el('loading').hidden = false; },
  }), call = auth.call;

  /** פעולה שמשנה משהו בשרת. העריכה ננעלת עד לתשובה, כדי שלא יאבד מה שמקלידים בינתיים. */
  function run(button, fn) {
    if (busy) return;
    var args = Array.prototype.slice.call(arguments, 2), text = button.textContent; busy = true;
    button.disabled = true; button.textContent = 'רגע...';
    var sets = ['planEdit', 'formSet'], was = sets.map(function (id) { return el(id).disabled; });
    sets.forEach(function (id) { el(id).disabled = true; });
    var back = function () { busy = false; button.disabled = false; button.textContent = text; sets.forEach(function (id, i) { el(id).disabled = was[i]; }); };
    call(fn, args, function (s) {
      back();
      if (fn === 'saveDay') dirty = false; if (fn === 'saveForm') formDirty = false;
      apply(s);
      say(fn === 'saveForm' ? (S.current ? 'הטופס עודכן' : 'השאלות נשמרו') : fn === 'saveDay' ? (args[3] ? 'הטופס עודכן' + (S.current && S.current.why === 'wait' ? ', וייפתח לתשובות ב-' + S.openHour + ':00' : '') : 'הלו"ז נשמר') : fn === 'setFormOpen' ? (args[0] ? 'הטופס פתוח לתשובות' : 'הטופס סגור לתשובות') : fn.indexOf('preview') === 0 ? 'הסיכום נשלח אליך במייל' : 'בוצע');
    }, function (e) { back(); status(); formStatus(); fail(e); });
  }

  /** מצב חדש מהשרת. מה שעוד לא נשמר בדף נשאר כמו שהוא. */
  function apply(s) {
    if (S && s.today !== S.today && sel === S.today && !dirty) sel = s.today; // הדף נשאר פתוח מאתמול
    S = s; loadedAt = Date.now(); render(dirty);
  }
  function refresh(quiet) { call('getState', [], function (s) { apply(s); if (quiet !== true) say('עודכן'); }, quiet === true ? function () {} : fail); }

  function render(keepEditor) {
    el('loading').hidden = true; el('install').hidden = S.ready; el('app').hidden = !S.ready; el('links').hidden = !S.ready; el('update').hidden = !S.ready || !S.needsUpdate;
    if (!S.ready) return;
    if (!sel) sel = S.today;
    auth.menu('./', S.external, S.owner, [['פתיחת הטופס', S.links.form], ['גיליון הנתונים', S.links.sheet]]);
    renderLive(); renderHow();
    if (!formDirty) loadForm(); else formStatus();
    renderWeek();
    if (!keepEditor) loadDay(); else status();
  }

  /** התשובה ל"מה קורה עכשיו". */
  function renderLive() {
    var live = el('live'), c = S.current, today = S.schedule[S.today], shown = null; live.textContent = '';
    var p = function (text, cls) { live.appendChild(node('p', text, cls)); }, head = function (t) { live.appendChild(node('p')).appendChild(node('b', t)); };
    var count = function (x) { return x.complete ? 'כולם ענו' : 'ענו ' + x.answered.length + ' מתוך ' + x.total; };
    var bar = function (x) {
      p(count(x)); var m = node('div', null, 'meter'), i = node('i'); i.style.width = Math.min(100, x.total ? x.answered.length / x.total * 100 : 0) + '%'; m.appendChild(i); live.appendChild(m);
      if (x.repeats && x.repeats.length) p('נשלח יותר מפעם אחת: ' + x.repeats.map(function (r) { return r[0] + ' (' + r[1] + ' פעמים)'; }).join(', ') + '. מוצגת התשובה האחרונה.', 'miss');
      if (!x.complete && x.missing.length) p('עוד לא ענו: ' + x.missing.join(', '), 'miss');
    };
    if (!S.roster.length) head(S.owner ? 'כדי להתחיל, צריך למלא את רשימת החניכים בעמוד ההגדרות.' : 'מנהל צריך למלא את רשימת החניכים.');
    else if (c && c.date === S.today) { head(c.open !== false ? 'הטופס פתוח: ' + label(c.date) : c.why === 'wait' ? 'הטופס של היום מוכן, וייפתח לתשובות ב-' + S.openHour + ':00.' : c.why === 'done' ? 'כולם ענו, והטופס נסגר: ' + label(c.date) : 'הטופס סגור לתשובות: ' + label(c.date)); if (c.why !== 'done') bar(c); shown = c.date; }
    else {
      head(!today || !today.events.length ? 'אין עדיין לו"ז להיום.' : S.old && S.old.date === S.today ? 'היום החניכים עונים על הטופס הישן.' : S.autoPublish && S.hour < S.publishHour ? 'הלו"ז של היום שמור. הטופס יתעדכן לבד בסביבות ' + S.publishHour + ':00.' : 'הלו"ז של היום שמור, אבל עוד לא בטופס.');
      if (c) { p('בטופס עדיין: ' + label(c.date) + ', ' + count(c) + (c.open === false ? ', סגור לתשובות' : '') + '.', 'miss'); shown = c.date; }
    }
    if (S.old) { p('מהטופס הישן: ' + label(S.old.date)); bar(S.old); if (!shown || S.old.date > shown) shown = S.old.date; }
    if (S.authUrl) {
      var ask = node('p', 'חסרה הרשאה לקריאת הטפסים הישנים. '), go = node('a', 'אישור ההרשאה'); go.href = S.authUrl; go.target = '_blank'; go.rel = 'noopener'; ask.appendChild(go); live.appendChild(ask);
    } else if (S.oldError) p('קריאת הטפסים הישנים נכשלה: ' + S.oldError, 'miss');
    if (S.roster.length && lacks(today)) {
      var need = node('p', 'חסרה שאלה יומית להיום.', 'need'); need.appendChild(btn('להוספה', function () {
        if (sel !== S.today) go(S.today); if (sel !== S.today) return;
        el('askBox').scrollIntoView({ block: 'center' }); el('question').focus({ preventScroll: true });
      }, 'link')); live.appendChild(need);
    }
    var acts = node('div', null, 'acts');
    if (shown) acts.appendChild(btn('לדוח המלא', function () { reports.open(shown, shown, []); }));
    if (c && S.links.form) acts.appendChild(btn('העתקת קישור', function () {
      var bad = function () { say('לא הצלחנו להעתיק. אפשר להעתיק מ"פתיחת הטופס" למעלה', true); };
      if (navigator.clipboard) navigator.clipboard.writeText(S.links.form).then(function () { say('הקישור הועתק'); }, bad); else bad();
    }));
    if (c && c.open !== undefined) acts.appendChild(btn(c.open ? 'סגירת הטופס' : 'פתיחת הטופס עכשיו', function () { run(this, 'setFormOpen', !c.open); }));
    acts.appendChild(S.oldError || S.authUrl ? btn('בדיקה חוזרת', function () { run(this, 'retryOldForms'); }) : btn('רענון', refresh));
    live.appendChild(acts);
  }

  function renderHow() {
    var ol = el('how'); ol.textContent = '';
    ['מזינים את המופעים ואת השאלה היומית ושומרים.', S.autoPublish ? 'בסביבות ' + S.publishHour + ':00 הטופס מתעדכן לבד. אפשר גם לעדכן מיד.' : 'לוחצים על עדכון הטופס.', 'החניכים ממלאים תמיד באותו קישור.' + (S.openHour != null ? ' אפשר לענות מ-' + S.openHour + ':00.' : '') + (S.closeWhenDone ? ' כשכולם ענו הטופס נסגר עד הטופס הבא.' : ''), 'התשובות מופיעות בלשונית דוחות.'].forEach(function (t) { ol.appendChild(node('li', t)); });
  }

  function renderWeek() {
    var w = el('week'), start = shift(sel, -parse(sel).getUTCDay()); w.textContent = '';
    var prev = btn('‹', function () { go(shift(sel, -7)); }, 'nav'); prev.setAttribute('aria-label', 'שבוע קודם'); w.appendChild(prev);
    for (var i = 0; i < 7; i++) (function (d, i) {
      var day = S.schedule[d], b = btn(null, function () { go(d); }, 'day' + (day && day.events.length ? ' has' : '') + (d >= S.today && lacks(day) ? ' noq' : '') + (d === sel ? ' on' : '') + (d === S.today ? ' today' : ''));
      b.appendChild(node('span', "אבגדהוש"[i] + "׳")); b.appendChild(node('small', parse(d).getUTCDate() + '/' + (parse(d).getUTCMonth() + 1))); b.appendChild(node('span', '', 'dot'));
      b.setAttribute('aria-label', label(d) + (day && day.events.length ? ', יש לו"ז' : '') + (d >= S.today && lacks(day) ? ', חסרה שאלה יומית' : '')); if (d === sel) b.setAttribute('aria-current', 'date'); b.dataset.k = 'day' + i; w.appendChild(b);
    })(shift(start, i), i);
    var next = btn('›', function () { go(shift(sel, 7)); }, 'nav'); next.setAttribute('aria-label', 'שבוע הבא');
    var home = btn(sel === S.today ? 'היום' : 'חזרה להיום', function () { go(S.today); }, 'home' + (sel === S.today ? ' here' : '')); home.disabled = sel === S.today; w.appendChild(home); w.appendChild(next);
  }

  function go(d) {
    if (dirty && !confirm('יש שינויים שלא נשמרו. לעבור בלי לשמור?')) return;
    dirty = false; keepFocus(function () { sel = d; renderWeek(); loadDay(); });
  }

  /** ציור מחדש של כפתורים לא מאבד את המקום של מי שעובד עם מקלדת. */
  function keepFocus(fn) {
    var k = document.activeElement && document.activeElement.dataset.k; fn();
    if (k) { var same = Array.prototype.filter.call(document.querySelectorAll('[data-k]'), function (n) { return n.dataset.k === k; })[0]; if (same) same.focus({ preventScroll: true }); }
  }

  /** יש לו"ז, אבל אין שאלה יומית ולא נבחר במפורש יום בלי שאלה. */
  function lacks(day) { return !!day && day.events.length > 0 && !day.question && !day.noQuestion; }
  function askMissing() { return values().length > 0 && !el('question').value.trim() && !el('noQuestion').checked; }
  function isLive() { return !!S.current && S.current.date === sel; }
  function saved() { return S.schedule[sel] || { events: [], question: '', extras: [], published: '', mailed: '' }; }
  function loadDay() {
    var day = saved(), past = sel < S.today && !isLive(); dirty = false;
    el('dayTitle').textContent = 'לו"ז ' + label(sel);
    el('dayReport').hidden = !day.published || sel > S.today;
    el('planEdit').hidden = past; el('planBar').hidden = past; el('planRead').hidden = !past;
    el('events').textContent = '';
    (day.events.length ? day.events : ['']).forEach(function (e) { addRow(e); });
    el('question').value = day.question; el('noQuestion').checked = !!day.noQuestion; dayExtras = questions(el('dayExtras'), day.extras || [], { changed: touch });
    var n = (day.extras || []).length;
    el('dayQ').open = n > 0; el('dayQSum').textContent = 'שאלות נוספות ליום הזה ' + (n ? '(' + n + ')' : '(לא חובה)');
    if (past) {
      var box = el('planRead'); box.textContent = '';
      if (day.events.length) { var ul = node('ul'); day.events.forEach(function (e) { ul.appendChild(node('li', e)); }); box.appendChild(ul); }
      [day.question].concat((day.extras || []).map(function (x) { return x.q; })).filter(String).forEach(function (q) { box.appendChild(node('p', 'שאלה: ' + q)); });
      box.appendChild(node('p', (day.events.length ? 'היום הזה כבר עבר, אי אפשר לשנות אותו.' : 'לא היה לו"ז ביום הזה.') + (day.mailed ? ' סיכום נשלח: ' + day.mailed + '.' : ''), 'hint'));
    }
    var mail = el('mailActs'); mail.textContent = '';
    if (day.published && sel <= S.today) mail.appendChild(btn('שליחת הסיכום של היום הזה אליי במייל', function () { run(this, 'previewSummary', sel); }));
    if (sel <= S.today) mail.appendChild(btn('שליחת הסיכום השבועי אליי במייל', function () { run(this, 'previewWeekly', sel); }));
    el('moreActs').hidden = !mail.children.length;
    status();
  }
  function touch() { dirty = true; status(); }

  function save(button, publish) {
    var list = values(), problem = dayExtras.check();
    if (!list.length && (isLive() || publish)) problem = 'צריך להוסיף לפחות מופע אחד.';
    if (!problem && askMissing()) { say('חסרה שאלה יומית. אפשר לכתוב אחת, או לסמן "בלי שאלה יומית ביום הזה"', true); el('askBox').scrollIntoView({ block: 'center' }); el('question').focus({ preventScroll: true }); return; }
    if (problem) { if (dayExtras.check()) el('dayQ').open = true; say(problem, true); return; }
    run(button, 'saveDay', sel, list, el('noQuestion').checked ? '' : el('question').value, publish, dayExtras(), el('noQuestion').checked);
  }

  /** שורת המצב, כפתורי השמירה וההצעות, לפי מה שכתוב עכשיו בדף. */
  function status() {
    if (busy) return;
    var day = saved(), today = sel === S.today, auto = S.autoPublish, at = ' בסביבות ' + S.publishHour + ':00.', early = today && !isLive() && auto && S.hour < S.publishHour, acts = el('acts'), have = values();
    var miss = askMissing(); el('askBox').className = miss ? 'miss' : ''; el('askHint').hidden = !miss; el('question').disabled = el('noQuestion').checked;
    var text = dirty ? 'יש שינויים שלא נשמרו' + (miss ? ', וחסרה שאלה יומית' : '') : miss ? (isLive() ? 'הטופס פתוח, אבל חסרה בו שאלה יומית.' : 'נשמר, אבל חסרה שאלה יומית.') : isLive() ? 'הטופס מעודכן. תשובות שכבר נשלחו נשמרות.' : !day.events.length ? 'עוד לא הוזן לו"ז ליום הזה.' :
      today ? (early ? 'נשמר. הטופס יתעדכן לבד היום' + at : 'נשמר, אבל עוד לא בטופס.') : auto ? 'נשמר. הטופס יתעדכן לבד ב' + label(sel) + at : 'נשמר. ביום עצמו צריך ללחוץ על עדכון הטופס.';
    el('planStatus').textContent = text; el('planStatus').className = dirty || miss ? 'warn' : '';
    el('planBar').classList.toggle('idle', isLive() && !dirty && !miss);
    acts.textContent = '';
    if (isLive() || today) acts.appendChild(btn(early ? 'שמירה ועדכון הטופס עכשיו' : 'שמירה ועדכון הטופס', function () { save(this, true); }, 'main'));
    if (early || !(isLive() || today)) { var only = btn(early ? 'שמירה בלבד' : 'שמירה', function () { save(this, false); }, early ? '' : 'main'); only.disabled = !dirty; acts.appendChild(only); }

    var last = lastDay(), chips = el('chips'), rest = S.recent.filter(function (e) { return have.indexOf(e) < 0; });
    el('copy').hidden = !last || have.length > 0; if (last) el('copy').textContent = 'העתקת הלו"ז מ' + label(last);
    chips.textContent = ''; el('chipsLab').hidden = !rest.length;
    rest.slice(0, moreChips ? rest.length : 6).forEach(function (e) { chips.appendChild(btn('+ ' + e, function () { putEvent(e); })); });
    if (rest.length > 6 && !moreChips) chips.appendChild(btn('עוד', function () { moreChips = true; status(); }));
  }
  var moreChips = false;

  function lastDay() { return Object.keys(S.schedule).filter(function (d) { return d < sel && S.schedule[d].events.length; }).sort().pop(); }
  function copyLast() { el('events').textContent = ''; S.schedule[lastDay()].events.forEach(function (e) { addRow(e); }); touch(); }
  function inputs() { return Array.prototype.slice.call(el('events').querySelectorAll('input')); }
  function values() { return inputs().map(function (i) { return i.value.trim(); }).filter(String); }
  function putEvent(e) {
    if (values().indexOf(e) >= 0) return;
    var empty = inputs().filter(function (i) { return !i.value.trim(); })[0];
    if (empty) empty.value = e; else addRow(e);
    touch();
  }

  function addRow(value, focus, after) {
    var row = node('div', null, 'ev'), input = node('input'); input.type = 'text'; input.value = value; input.maxLength = 120;
    input.placeholder = 'שם המופע, למשל: הרצאה ד׳'; input.setAttribute('aria-label', 'מופע');
    input.oninput = touch;
    input.onkeydown = function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addRow('', true, row); }
      if (e.key === 'Backspace' && !input.value && inputs().length > 1) { e.preventDefault(); var p = row.previousElementSibling || row.nextElementSibling; row.remove(); touch(); p.querySelector('input').focus(); }
    };
    input.onpaste = function (e) { // הדבקת כמה שורות יוצרת כמה מופעים
      var parts = (e.clipboardData.getData('text') || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(String);
      if (parts.length < 2) return;
      e.preventDefault();
      if (!input.value.trim()) input.value = parts.shift();
      var at = row; parts.forEach(function (p) { at = addRow(p, false, at); }); touch();
    };
    var up = btn('↑', function () { if (row.previousElementSibling) { row.parentNode.insertBefore(row, row.previousElementSibling); touch(); up.focus(); } }); up.setAttribute('aria-label', 'הזזה למעלה');
    var del = btn('✕', function () { row.remove(); if (!inputs().length) addRow(''); touch(); }); del.setAttribute('aria-label', 'הסרה');
    row.appendChild(input); row.appendChild(up); row.appendChild(del);
    el('events').insertBefore(row, after ? after.nextSibling : null);
    if (focus) input.focus();
    return row;
  }

  // ---------- עריכת שאלות ----------
  var KINDS = [['text', 'תשובה חופשית'], ['rating', 'דירוג בכוכבים'], ['choice', 'בחירה אחת'], ['multi', 'כמה בחירות']];
  function kindName(k) { return KINDS.filter(function (p) { return p[0] === k; })[0][1]; }
  function field(text, input) { var l = node('label', text); l.appendChild(input); return l; }

  /** רשימת שאלות: כל שאלה נראית כמו בטופס, ונפתחת לעריכה בלחיצה. o.perEvent = שאלות על מופע. מחזיר פונקציה שקוראת את הרשימה. */
  function questions(box, list, o) {
    var items = list.map(function (x) { return { q: x.q, kind: x.kind, options: x.options.slice(), required: x.required, short: x.short || '', id: x.id }; }), open = null;
    var full = function (x) { return o.perEvent && x.q.indexOf(MARK) < 0 ? MARK + ' - ' + x.q : x.q; };
    var problem = function (x) { return !x.q.replace(MARK, '').replace(/[\s"?:\-ב]/g, '') ? 'יש שאלה בלי נוסח.' : (x.kind === 'choice' || x.kind === 'multi') && x.options.length < 2 ? 'צריך לכתוב לפחות שתי אפשרויות.' : ''; };
    function draw(focus) {
      box.textContent = '';
      items.forEach(function (x, i) { box.appendChild(x === open ? editor(x, i) : closed(x)); });
      box.appendChild(btn('הוספת שאלה', function () { open = { q: o.perEvent ? ' ב"' + MARK + '"?' : '', kind: 'text', options: [], required: false, short: '' }; items.push(open); o.changed(); draw(true); }));
      var t = box.querySelector('textarea'); if (t) { Array.prototype.forEach.call(box.querySelectorAll('textarea:not(.opts)'), grow); if (focus) { t.focus(); t.setSelectionRange(o.perEvent && open.q[0] === ' ' ? 0 : t.value.length, o.perEvent && open.q[0] === ' ' ? 0 : t.value.length); } }
    }
    function closed(x) {
      var w = node('div', null, 'q'), m = node('div', null, 'meta'), e = btn('עריכה', function () { open = x; draw(true); }, 'link'); w.appendChild(node('p', full(x).split(MARK).join(S.recent[0] || 'הרצאה')));
      m.appendChild(node('span', kindName(x.kind) + (x.options.length ? ': ' + x.options.join(', ') : '') + (x.required ? ', חובה' : ''))); e.setAttribute('aria-label', 'עריכת השאלה: ' + x.q); m.appendChild(e); w.appendChild(m); return w;
    }
    function editor(x, i) {
      var w = node('div', null, 'q'), q = node('textarea'), k = node('select'), opts = node('textarea', null, 'opts'), brief = node('input'), need = node('input'), lab = node('label', null, 'check'), acts = node('div', null, 'acts');
      q.rows = 1; q.maxLength = 300; q.value = x.q; q.oninput = function () { x.q = q.value.replace(/\n/g, ' '); grow(q); o.changed(); };
      KINDS.forEach(function (p) { k.appendChild(new Option(p[1], p[0])); }); k.value = x.kind;
      opts.value = x.options.join('\n'); opts.placeholder = 'אפשרות אחת בכל שורה'; opts.oninput = function () { x.options = opts.value.split('\n').map(function (s) { return s.trim(); }).filter(String); o.changed(); };
      brief.type = 'text'; brief.maxLength = 30; brief.value = x.short; brief.placeholder = 'למשל: אהבתי'; brief.oninput = function () { x.short = brief.value.trim(); o.changed(); };
      need.type = 'checkbox'; need.checked = x.required; need.onchange = function () { x.required = need.checked; o.changed(); }; lab.appendChild(need); lab.appendChild(document.createTextNode('חובה לענות'));
      var fo = field('אפשרויות', opts), fb = field('כותרת קצרה בדוחות', brief), fit = function () { fo.hidden = x.kind !== 'choice' && x.kind !== 'multi'; if (fo.hidden) x.options = []; fb.hidden = !o.perEvent || x.kind !== 'text'; };
      k.onchange = function () { x.kind = k.value; fit(); if (!fo.hidden) opts.oninput(); o.changed(); }; fit();
      w.appendChild(field('השאלה', q)); if (o.perEvent) w.appendChild(node('p', 'במקום ' + MARK + ' יופיע שם המופע.', 'hint'));
      [field('סוג התשובה', k), fo, fb, lab].forEach(function (n) { w.appendChild(n); });
      acts.appendChild(btn('סיום', function () { var p = problem(x); if (p) { say(p, true); return; } open = null; draw(); }));
      if (i) acts.appendChild(btn('הזזה למעלה', function () { items.splice(i, 1); items.splice(i - 1, 0, x); o.changed(); draw(); }));
      acts.appendChild(btn('הסרה', function () {
        var main = o.perEvent && items.filter(function (y) { return y.kind === 'rating'; })[0] === x;
        if (main && !confirm('זו השאלה שממנה מחושבים הממוצעים. להסיר אותה?')) return;
        items.splice(i, 1); open = null; o.changed(); draw();
      }));
      w.appendChild(acts); return w;
    }
    draw();
    var read = function () { return items.map(function (x) { return { q: x.q.trim(), kind: x.kind, options: x.options, required: x.required, id: x.id, short: x.kind === 'text' ? x.short : '' }; }); };
    read.check = function () {
      var bad = items.filter(problem)[0]; if (bad) { open = bad; draw(true); return problem(bad); }
      return o.perEvent && !items.some(function (x) { return x.kind === 'rating'; }) ? 'צריך לפחות שאלת דירוג אחת על כל מופע, כי ממנה מחושבים הממוצעים.' : '';
    };
    return read;
  }

  // ---------- לשונית השאלות ----------
  var none = function () { return []; }, dayExtras = none, every = none, perEvent = none;
  function touchForm() { formDirty = true; formStatus(); }
  function formStatus() {
    el('formStatus').textContent = formDirty ? 'יש שינויים שלא נשמרו' : S.current ? 'אין שינויים. שינוי ייכנס מיד לטופס של ' + label(S.current.date) + ', ומי שכבר ענה לא יתבקש למלא שוב.' : 'אין שינויים. שינוי ייכנס בעדכון הבא של הטופס.';
    el('formStatus').className = formDirty ? 'warn' : ''; if (!busy) { el('doForm').disabled = !formDirty; el('undoForm').hidden = !formDirty; }
    el('formBar').classList.toggle('idle', !formDirty);
  }
  function loadForm() {
    var F = S.form, box = el('fixedBox'); formDirty = false;
    every = questions(el('everyBox'), F.extras, { changed: touchForm }); perEvent = questions(el('eventBox'), F.events, { changed: touchForm, perEvent: true }); box.textContent = '';
    F.fixed.forEach(function (f) {
      var w = node('div', null, 'fx'), t = node('textarea'), l = node('label', null, 'check'), on = node('input'); t.rows = 1; t.maxLength = 300; t.value = f.title; t.setAttribute('aria-label', 'ניסוח השאלה');
      on.type = 'checkbox'; on.checked = f.on; l.appendChild(on); l.appendChild(document.createTextNode('מופיעה בטופס')); w.appendChild(t); w.appendChild(l);
      t.oninput = function () { grow(t); touchForm(); }; on.onchange = touchForm; w.read = function () { return { key: f.key, title: t.value.replace(/\n/g, ' '), on: on.checked }; }; box.appendChild(w); grow(t);
    });
    formStatus();
  }
  el('eventReset').onclick = function () {
    if (!confirm('להחזיר את שלוש השאלות המקוריות? השאלות שהוספת על כל מופע יוסרו.')) return;
    perEvent = questions(el('eventBox'), S.form.original, { changed: touchForm, perEvent: true }); touchForm();
  };
  el('undoForm').onclick = function () { if (confirm('לבטל את כל השינויים שלא נשמרו?')) loadForm(); };
  el('doForm').onclick = function () {
    var problem = perEvent.check() || every.check(); if (problem) { say(problem, true); return; }
    run(this, 'saveForm', { events: perEvent(), extras: every(), fixed: Array.prototype.map.call(el('fixedBox').children, function (w) { return w.read(); }) });
  };

  // ---------- מעבר בין לשוניות ----------
  var VIEWS = ['Plan', 'Reports', 'Events', 'Trends', 'Form'];
  // כפתור "חזרה" של הטלפון מחזיר למסך הקודם. שמות וסינונים נשמרים רק בזיכרון, ולא בהיסטוריה של הדפדפן
  var trail = [{ view: 'Plan', y: 0 }], at = 0; history.scrollRestoration = 'manual'; history.replaceState({ i: 0 }, '');
  function leave() { trail[at].y = window.scrollY; trail[at].snap = reports.snap(); }
  function go2(name, change) {
    if (!change && trail[at].view === name) { window.scrollTo(0, 0); return; }
    leave(); if (change) change();
    trail = trail.slice(0, at + 1); trail.push({ view: name, y: 0 }); at++; history.pushState({ i: at }, '');
    view(name); window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', function (e) {
    var i = e.state && e.state.i; if (!S || i == null) return;
    leave(); at = trail[i] ? i : 0; var t = trail[at]; if (t.snap) reports.restore(t.snap); view(t.view); window.scrollTo(0, t.y);
  });
  function view(name) {
    VIEWS.forEach(function (v) { el('view' + v).hidden = v !== name; el('tab' + v).setAttribute('aria-selected', String(v === name)); el('tab' + v).tabIndex = v === name ? 0 : -1; });
    el('msg').style.bottom = name === 'Plan' || name === 'Form' ? '' : '18px';
    if (name === 'Form') Array.prototype.forEach.call(document.querySelectorAll('#viewForm textarea:not(.opts)'), grow);
    reports.show();
  }
  VIEWS.forEach(function (v, i) {
    el('tab' + v).onclick = function () { go2(v); };
    el('tab' + v).onkeydown = function (e) { var d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; if (!d) return; e.preventDefault(); var n = VIEWS[(i + d + 5) % 5]; go2(n); el('tab' + n).focus(); };
  });
  function rate(value) {
    var n = Number(value);
    return node('span', value || '-', 'rate' + (n > 0 ? (n <= S.lowRating ? ' low' : n < S.maxRating - 1 ? ' mid' : '') : ' none'));
  }
  var reports = Reports({ el: el, node: node, btn: btn, label: label, shift: shift, parse: parse, call: call, fail: fail, say: say, rate: rate, go: go2, keepFocus: keepFocus, refresh: function () { refresh(true); }, names: NAMES, state: function () { return S; } });

  el('question').oninput = touch; el('noQuestion').onchange = touch;
  el('dayReport').onclick = function () { reports.open(sel, sel, []); };
  el('doInstall').onclick = function () { run(this, 'setup'); };
  el('doUpdate').onclick = function () { run(this, 'setup'); };
  el('addEvent').onclick = function () { addRow('', true); };
  el('copy').onclick = copyLast;
  window.addEventListener('beforeunload', function (e) { if (dirty || formDirty) e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { // חזרה לדף אחרי זמן מה: המצב מתעדכן בשקט, בלי לגעת במה שלא נשמר
    if (document.visibilityState === 'visible' && S && S.ready && auth.active() && !busy && !el('app').hidden && !el('viewPlan').hidden && Date.now() - loadedAt > 5 * 60000) refresh(true);
  });
  function start() { el('loading').hidden = false; call('getState', [], apply); }
  start();
})();
