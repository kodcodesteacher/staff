/* אנשי חוץ וזימונים. הגיליון המשותף הוא המקור: כל שינוי מוצג מיד ונשמר אליו ברקע (sync.js). */
(function () {
  'use strict';
  if (window.top !== window.self) { document.body.textContent = 'הדף לא נפתח בתוך אתר אחר.'; return; } // נגד הטמעה בדף זר
  var S = null, shown = '', card = null, msgTimer, pillTimer, week = null, tab = 'Cal', sel = {}, changed = false;
  var OPEN = 'לא זומן', WAIT = 'בהמתנה', YES = 'זומן', NO = 'בוטל';
  var STAT = {}; STAT[OPEN] = ['לזמן', 'todo']; STAT[WAIT] = ['בהמתנה', 'wait']; STAT[YES] = ['זומן', 'yes']; STAT[NO] = ['בוטל', 'no'];
  var phone = window.matchMedia('(max-width:760px)'), mode = phone.matches ? 'month' : 'week', day = null; // בטלפון נפתח חודש, במחשב שבוע
  var MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  var F = { status: '', subj: '', ana: 'all' }, NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function el(id) { return document.getElementById(id); }
  function node(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function put(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function btn(text, fn, cls) { var b = node('button', text, cls); b.type = 'button'; b.onclick = fn; return b; }
  function parse(d) { var p = d.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); }
  function shift(d, n) { var x = parse(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function dow(d) { return parse(d).getUTCDay(); }
  function dm(d) { var x = parse(d); return x.getUTCDate() + '/' + (x.getUTCMonth() + 1); }
  function away(d) { var n = Math.round((parse(d) - parse(S.today)) / 864e5); return n === 0 ? 'היום' : n === 1 ? 'מחר' : n === 2 ? 'מחרתיים' : 'בעוד ' + n + ' ימים'; }
  function sunday(d) { return shift(d, -dow(d)); }
  function has(v) { return v && v !== '—' && v !== '-' ? v : ''; }
  function gone(i) { return open_(i) && i.date && i.date < S.today; } // היום עבר והזימון לא יצא
  function stat(i) { return gone(i) ? ['לא זומן', 'gone'] : STAT[i.status] || [i.status || 'בלי סטטוס', 'todo']; }
  function tagged(n, r) { n.dataset.id = r.id; return n; }
  function tagOf(i) { return node('span', stat(i)[0], 'tag t-' + stat(i)[1]); }
  function open_(i) { return i.status !== YES && i.status !== NO; }
  function get(kind, id) { return S[kind].filter(function (r) { return r.id === id; })[0]; }
  function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
  function many(n, one, more) { return n === 1 ? one : n + ' ' + more; }
  function say(text, bad, undo) {
    var m = el('msg'); m.textContent = text; m.className = bad ? 'bad' : ''; if (undo) m.appendChild(btn('ביטול', function () { m.style.display = 'none'; undo(); }));
    m.style.bottom = el('dlg').open ? '96px' : ''; m.style.display = 'block'; try { m.hidePopover(); } catch (e) {} try { m.showPopover(); } catch (e) {} // גם מעל חלון פתוח
    clearTimeout(msgTimer); msgTimer = setTimeout(function () { m.style.display = 'none'; try { m.hidePopover(); } catch (e) {} }, bad ? 9000 : undo ? 5000 : 3500);
  }
  function fail(e) { el('loading').hidden = true; say(e.message || String(e), true); }

  var auth = Auth({
    el: el, fail: fail, hide: ['loading', 'app', 'links'],
    text: 'כאן צוות הקורס מנהל את אנשי החוץ והזימונים שלהם. נכנסים עם חשבון Google שאושר.',
    back: function () { if (S) { el('app').hidden = false; el('links').hidden = false; } else el('loading').hidden = false; },
  });

  // ---------- שמירה ברקע ----------
  var sync = Sync({ call: auth.call, keep: function (b) { auth.cache.set('external', b); }, change: changed_, blank: { name: '', phone: '', by: '', type: '', status: '', subject: '', date: '', notes: '', how: '', gender: '', subjects: '', when: '', about: '' } });

  function load(quiet) {
    if (!sync.idle()) { if (!quiet) say('יש שינויים שעוד נשמרים. אפשר לרענן כשזה יסתיים'); return; }
    sync.load(function () { if (quiet === false) say('עודכן מהגיליון'); }, quiet === true ? function () {} : fail);
  }

  /** נקרא אחרי כל שינוי שלי ואחרי כל תשובה מהשרת. מציירים מחדש רק אם יש מה, ולא באמצע בחירה מרשימה. */
  function changed_(saved) {
    if (!sync.ready()) return;
    S = sync.view(); if (!day) at(dow(S.today) > 4 ? shift(sunday(S.today), 7) : S.today);
    var sig = JSON.stringify([S.invites, S.people, S.topics, S.statuses, S.inviters, S.today], function (k, v) { return k === 'n' || k === 'was' || k === 'pend' ? undefined : v; });
    if (sig !== shown) {
      var a = document.activeElement, draw = function () { shown = sig; render(); };
      if (saved !== undefined && a && a.tagName === 'SELECT' && a.dataset.k) a.addEventListener('blur', function () { changed_(); }, { once: true }); else draw();
    }
    mark(); pill(saved);
  }
  function mark() { // "שומר..." ליד כל שורה שעוד לא אושרה, בלי לצייר מחדש
    var P = {}; ['invites', 'people'].forEach(function (k) { S[k].forEach(function (r) { if (r.pend) P[r.id] = 1; }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-id]'), function (n) { n.classList.toggle('pend', !!P[n.dataset.id]); });
  }
  function clock(t) { var d = new Date(t); return d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  function pill(saved) {
    var p = el('sync'), st = sync.state(), n = sync.count(), show = function (cls) { p.className = cls; p.style.display = 'block'; try { p.hidePopover(); } catch (e) {} try { p.showPopover(); } catch (e) {} };
    var hide = function () { p.style.display = 'none'; try { p.hidePopover(); } catch (e) {} };
    clearTimeout(pillTimer); el('stamp').textContent = st === 'ok' ? 'הכול שמור. מעודכן ל-' + clock(sync.savedAt()) : st === 'fail' ? 'יש שינוי שלא נשמר' : st === 'offline' ? 'ממתין לחיבור' : 'שומר...';
    el('stamp').className = st; p.textContent = '';
    if (st === 'saving') { p.textContent = n === 1 ? 'שומר...' : 'שומר ' + n + ' שינויים...'; show('saving'); }
    else if (st === 'offline') { put(p, node('span', many(n, 'שינוי אחד עוד לא נשמר', 'שינויים עוד לא נשמרו') + ': אין חיבור לשרת. ננסה שוב לבד, ואל תסגרו את הדף. '), btn('לנסות עכשיו', sync.now)); show('offline'); }
    else if (st === 'fail') {
      sync.fails.forEach(function (f) {
        var can = sync.can(f), row = node('div', null, 'failed'); row.appendChild(node('div', 'לא נשמר: ' + f.op.label + '. ' + (!can ? 'השורה כבר לא נמצאת בגיליון, או שהשתנתה לגמרי.' : f.conflict ? 'מישהו שינה את זה בגיליון בינתיים, ועכשיו מוצג מה שכתוב שם.' : f.error)));
        if (can) row.appendChild(btn(f.conflict ? 'לשמור את שלי בכל זאת' : 'ניסיון נוסף', function () { sync.again(f); }));
        row.appendChild(btn(can ? 'לוותר על השינוי' : 'הבנתי', function () { sync.drop(f); })); p.appendChild(row);
      }); show('fail');
    } else if (saved) { p.textContent = '✓ נשמר בגיליון'; show('ok'); pillTimer = setTimeout(hide, 2200); }
    else if (saved === undefined || !p.classList.contains('ok')) hide();
  }
  function keepFocus(fn) {
    var a = document.activeElement, k = a && a.dataset && a.dataset.k; fn();
    if (k) { var same = Array.prototype.filter.call(document.querySelectorAll('[data-k]'), function (n) { return n.dataset.k === k; })[0]; if (same) same.focus({ preventScroll: true }); }
  }
  function setStatus(list, status, text) {
    var was = {}; list = list.filter(function (i) { return i.status !== status; }); if (!list.length) return;
    list.forEach(function (i) { (was[i.status] = was[i.status] || []).push(i.id); });
    var name = STAT[status] ? STAT[status][0] : status, who = list.length === 1 ? list[0].name + (list[0].date ? ' ב-' + dm(list[0].date) : '') : list.length + ' זימונים';
    sync.set('invites', list.map(function (i) { return i.id; }), { status: status }, 'סטטוס "' + name + '" של ' + who);
    say(who + ': ' + name, false, function () { Object.keys(was).forEach(function (s) { sync.set('invites', was[s], { status: s }, 'ביטול הסטטוס של ' + who); }); });
  }
  /** עריכה: נשלח רק מה שהשתנה. אם מישהו שינה את אותו שדה בזמן שהחלון היה פתוח, שואלים. */
  function edit(kind, was, c, label) {
    var now = get(kind, was.id); if (!now) { say('השורה הזאת כבר נמחקה', true); return false; }
    var both = Object.keys(c).filter(function (k) { return now[k] !== was[k] && now[k] !== c[k]; });
    if (both.length && !confirm('בזמן שערכת, מישהו שינה את אותו פרט ל: ' + both.map(function (k) { return now[k] || 'ריק'; }).join(', ') + '. לשמור את שלך במקומו?')) return false;
    sync.set(kind, [was.id], c, label); return true;
  }

  // ---------- קישור בין זימון לאיש חוץ: לפי טלפון, ואם אין, לפי שם ----------
  function digits(p) { return String(p || '').replace(/\D/g, '').replace(/^972/, '0'); }
  function personOf(i) {
    var d = digits(i.phone), first = i.name.split(' ')[0], a = d.length > 8 ? S.people.filter(function (p) { return digits(p.phone) === d; }) : [];
    return a.filter(function (p) { return p.name === i.name; })[0] || a.filter(function (p) { return p.name.split(' ')[0] === first; })[0] || a[0] || S.people.filter(function (p) { return p.name === i.name; })[0] || null;
  }
  function invitesOf(p) { return S.invites.filter(function (i) { var o = personOf(i); return !!o && o.id === p.id; }).sort(byDate); }
  function byDate(a, b) { return (a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : a.n - b.n; }
  function topic(d) { return S.topics.filter(function (t) { return t.date === d; })[0]; }

  function render() { keepFocus(render_); if (card && el('dlg').open) again(card); }
  function render_() {
    el('loading').hidden = true; el('login').hidden = true; el('app').hidden = false; el('links').hidden = false;
    auth.menu('external.html', true, S.owner, [['הגיליון', S.sheet], ['רענון', function () { load(false); }]]);
    options('iBy', 'כולם', S.inviters.concat(S.invites.map(function (i) { return i.by; }))); options('iType', 'הכול', S.types.concat(S.invites.map(function (i) { return i.type; })));
    drawCal(); drawInv(); drawPeo(); drawAna();
    ['howCal', 'howInv'].forEach(function (id) { el(id).textContent = ''; put(el(id), howBanner()); });
  }
  function options(id, all, list) {
    var s = el(id), v = s.value; s.textContent = ''; put(s, new Option(all, ''));
    uniq(list).forEach(function (x) { s.appendChild(new Option(x, x)); }); s.value = v; if (s.selectedIndex < 0) s.value = '';
  }

  // ---------- יומן ----------
  function at(d) { day = d; week = sunday(d); }
  function pad(s) { return s.slice(0, 7); }
  function step(n) { // חץ: שבוע או חודש. בחודש הנוכחי נבחר היום, ובאחרים היום הראשון שיש בו מישהו
    if (mode === 'week') { at(shift(week, 7 * n)); drawCal(); return; }
    var x = parse(pad(day) + '-01'); x.setUTCMonth(x.getUTCMonth() + n); var m = x.toISOString().slice(0, 7), first = S.invites.filter(function (i) { return pad(i.date) === m && i.status !== NO; }).sort(byDate)[0];
    at(m === pad(S.today) ? S.today : first ? first.date : m + '-01'); drawCal();
  }
  function drawCal() {
    ['week', 'month'].forEach(function (m) { el(m === 'week' ? 'mWeek' : 'mMonth').setAttribute('aria-pressed', String(mode === m)); });
    el('days').hidden = mode !== 'week'; el('month').hidden = mode !== 'month'; el('wAdd').hidden = mode === 'month' && phone.matches; // בחודש יש כפתור ביום שנבחר
    if (mode === 'month') drawMonth(); else drawWeek();
  }
  function summary(list, none) {
    var yes = count(list, YES), todo = list.filter(function (i) { return open_(i) && i.date >= S.today; }), sum = el('wSum');
    sum.textContent = !list.length ? none : many(yes, 'זימון אחד יצא', 'זימונים יצאו') + (todo.length ? '. ' : '.'); sum.className = '';
    if (todo.length) { sum.className = 'need'; put(sum, node('b', many(todo.length, 'זימון אחד עוד לא סגור', 'עוד לא סגורים') + '.'), btn('לטיפול', function () { F.status = 'open'; el('iWhen').value = 'next'; go('Inv'); drawInv(); }, 'link')); }
  }
  function drawMonth(focus) {
    var m = pad(day), list = S.invites.filter(function (i) { return pad(i.date) === m; }), box = el('month'), grid = node('div', null, 'grid'), d, x = parse(m + '-01'), end;
    x.setUTCMonth(x.getUTCMonth() + 1); end = shift(x.toISOString().slice(0, 10), -1);
    var from = sunday(m + '-01'), last = shift(sunday(end), 6), full = S.invites.some(function (i) { return i.date >= from && i.date <= last && dow(i.date) > 4; }) || dow(day) > 4;
    el('wTitle').textContent = MONTHS[+m.slice(5) - 1] + ' ' + m.slice(0, 4); el('wNow').hidden = day === S.today;
    el('wPrev').setAttribute('aria-label', 'החודש הקודם'); el('wNext').setAttribute('aria-label', 'החודש הבא');
    summary(list, 'אין זימונים בחודש הזה.');
    if (!full && dow(m + '-01') > 4) from = shift(from, 7); // שבוע שכולו מהחודש הקודם
    box.textContent = ''; grid.style.setProperty('--n', full ? 7 : 5); NAMES.slice(0, full ? 7 : 5).forEach(function (n) { grid.appendChild(node('span', n, 'dow')); });
    for (d = from; d <= end || dow(d) !== 0; d = shift(d, 1)) if (full || dow(d) < 5) grid.appendChild(cell(d, m));
    put(box, grid, put(node('div', null, 'legend'), put(node('span'), node('i', null, 'c1'), document.createTextNode('זומנו')), put(node('span'), node('i', null, 'c2'), document.createTextNode('עוד לא סגורים'))), dayCard(day, S.invites));
    if (focus) { var on = grid.querySelector('[aria-pressed=true]'); if (on) on.focus({ preventScroll: true }); var c = box.lastChild.getBoundingClientRect(), hidden = Math.min(c.bottom + 12 - innerHeight, c.top - 12); if (hidden > 0) window.scrollBy({ top: hidden, behavior: 'smooth' }); }
  }
  function cell(d, m) {
    var mine = S.invites.filter(function (i) { return i.date === d; }), yes = count(mine, YES), todo = mine.filter(function (i) { return open_(i) && !gone(i); }).length, t = topic(d), text = t && t.text;
    var b = btn(null, function () { at(d); drawMonth(true); }, 'cell' + (pad(d) !== m ? ' out' : '') + (d < S.today ? ' past' : '') + (d === S.today ? ' now' : '')), marks = node('span', null, 'marks');
    if (yes) marks.appendChild(node('i', yes, 'c1')); if (todo) marks.appendChild(node('i', todo, 'c2'));
    b.setAttribute('aria-pressed', String(d === day)); b.setAttribute('aria-label', 'יום ' + NAMES[dow(d)] + ' ' + dm(d) + (text ? ', ' + text : '') + (yes ? ', זומנו ' + yes : '') + (todo ? ', עוד לא סגורים ' + todo : '') + (!yes && !todo ? ', אף אחד' : ''));
    var small = node('small', text || ''); small.dir = 'auto'; return put(b, node('b', String(+d.slice(8))), marks, small);
  }
  function drawWeek() {
    var end = shift(week, 6), list = S.invites.filter(function (i) { return i.date >= week && i.date <= end; }), box = el('days'), n = 5, d;
    for (d = 6; d > 4; d--) if (list.some(function (i) { return i.date === shift(week, d); })) { n = d + 1; break; }
    var now = sunday(S.today);
    el('wTitle').textContent = (week === now ? 'השבוע, ' : week === shift(now, 7) ? 'שבוע הבא, ' : '') + dm(week) + ' עד ' + dm(shift(week, n - 1));
    el('wNow').hidden = week === now; el('wPrev').setAttribute('aria-label', 'השבוע הקודם'); el('wNext').setAttribute('aria-label', 'השבוע הבא');
    summary(list, 'אין זימונים בשבוע הזה.');
    box.textContent = ''; box.className = 'days' + (n === 6 ? ' six' : n === 7 ? ' seven' : '');
    for (d = 0; d < n; d++) box.appendChild(dayCard(shift(week, d), list));
    pastButton(box);
  }
  function pastButton(box) { // בטלפון הימים שעברו מקופלים, כדי שהיום יהיה למעלה
    var n = box.querySelectorAll('.past').length; box.classList.toggle('fold', week === sunday(S.today) && n > 0 && n < box.children.length);
    if (box.classList.contains('fold')) box.insertBefore(btn('הימים שעברו השבוע (' + n + ')', function () { box.classList.remove('fold'); this.remove(); }, 'unfold'), box.firstChild);
  }
  function dayCard(d, list) {
    var c = node('section', null, 'day' + (d < S.today ? ' past' : d === S.today ? ' today' : '')), b = node('div'), t = topic(d), mine = list.filter(function (i) { return i.date === d; });
    put(c, put(node('div', null, 'band'), node('span', (d === S.today ? 'היום, ' : '') + NAMES[dow(d)]), node('small', dm(d))), b);
    if (t) b.appendChild(btn(t.text || 'הוספת נושא', function () { topicForm(t); }, 'topic' + (t.text ? '' : ' none')));
    var rank = {}; rank[YES] = 0; rank[NO] = 3;
    mine.sort(function (x, y) { return (rank[x.status] === undefined ? 1 : rank[x.status]) - (rank[y.status] === undefined ? 1 : rank[y.status]) || x.n - y.n; }).forEach(function (i) {
      var w = btn(null, function () { inviteForm(i); }, 'who s-' + stat(i)[1]); tagged(w, i); put(w, node('b', i.name), tagOf(i));
      var x = [i.subject && i.subject !== (t || {}).text ? i.subject : '', i.type && i.type !== "מיל'" ? i.type : '', i.by ? 'מזמן: ' + i.by : 'בלי מזמן', t && t.text ? i.notes.split(' · ').filter(function (s) { return s !== t.text; }).join(' · ') : i.notes].filter(String);
      w.appendChild(node('small', x.join(' · '))); b.appendChild(w);
    });
    if (!mine.length) b.appendChild(node('p', 'אף אחד', 'hint'));
    var plus = btn('+ זימון', function () { inviteForm(null, { date: d }); }, 'add'); plus.setAttribute('aria-label', 'זימון חדש ליום ' + NAMES[dow(d)] + ' ' + dm(d)); b.appendChild(plus);
    return c;
  }
  function topicForm(t) {
    var days = t.group ? S.topics.filter(function (x) { return x.group === t.group; }).map(function (x) { return x.date; }).sort() : [t.date], f = form('נושא היום', function (v, b) {
      shut(); if (v.text !== t.text) sync.topic(t.date, v.text, 'נושא יום ' + dm(t.date));
    });
    f.text('text', 'נושא', t.text, 'w', 100);
    f.note(days.length > 1 ? 'בגיליון הנושא הזה משותף ל-' + days.length + ' ימים, ' + dm(days[0]) + ' עד ' + dm(days[days.length - 1]) + ', והשינוי יחול על כולם.' : 'יום ' + NAMES[dow(t.date)] + ' ' + dm(t.date) + '. הנושא נשמר גם ביומן שבגיליון.'); f.show();
  }

  // ---------- זימונים ----------
  function filtered() {
    var q = el('iFind').value.trim().toLowerCase(), w = el('iWhen').value, by = el('iBy').value, type = el('iType').value;
    return S.invites.filter(function (i) {
      return (w === 'all' || !i.date || (w === 'next' ? i.date >= S.today : i.date < S.today)) && (!by || i.by === by) && (!type || i.type === type) &&
        (!q || [i.name, i.subject, i.notes, i.how, i.phone].join(' ').toLowerCase().indexOf(q) >= 0);
    }).sort(byDate);
  }
  function match(i) { return !F.status || (F.status === 'open' ? open_(i) : i.status === F.status); }
  function drawInv() {
    var base = filtered(), list = base.filter(match), C = el('iStatus'), box = el('iList'), last = null, past = el('iWhen').value === 'past'; if (past) list.reverse();
    C.textContent = '';
    [['', 'הכול'], ['open', 'עוד לא סגורים']].concat(statuses().map(function (s) { return [s, STAT[s] ? STAT[s][0] : s]; })).forEach(function (x) {
      var n = base.filter(function (i) { var was = F.status; F.status = x[0]; var m = match(i); F.status = was; return m; }).length;
      var b = btn(x[1] + ' (' + n + ')', function () { F.status = x[0]; drawInv(); }); b.setAttribute('aria-pressed', String(F.status === x[0])); C.appendChild(b);
    });
    var keep = {}; list.forEach(function (i) { if (sel[i.id]) keep[i.n] = i; }); sel = keep;
    el('iSum').textContent = list.length ? many(list.length, 'זימון אחד', 'זימונים') + ', ' + many(uniq(list.map(function (i) { var p = personOf(i); return p ? 'p' + p.id : i.name; })).length, 'איש חוץ אחד', 'אנשי חוץ') : 'לא נמצאו זימונים.';
    el('iAll').hidden = !list.length; el('iAll').textContent = list.length && list.every(function (i) { return sel[i.id]; }) ? 'ניקוי הסימון' : 'סימון הכול';
    el('iAll').onclick = function () { var all = list.every(function (i) { return sel[i.id]; }); sel = {}; if (!all) list.forEach(function (i) { sel[i.id] = i; }); drawInv(); };
    box.textContent = '';
    list.forEach(function (i) {
      if (i.date !== last) { last = i.date; var h = node('h3', i.date ? 'יום ' + NAMES[dow(i.date)] + ' ' + dm(i.date) + ' ' : 'בלי תאריך תקין', 'date'), t = i.date && topic(i.date); if (t && t.text) h.appendChild(node('small', t.text)); box.appendChild(h); }
      var r = tagged(node('div', null, 'row s-' + stat(i)[1]), i), c = node('input'), w = btn(null, function () { inviteForm(i); }, 'what'), s = node('select');
      c.type = 'checkbox'; c.checked = !!sel[i.id]; c.setAttribute('aria-label', 'סימון ' + i.name + (i.date ? ' ' + dm(i.date) : '')); c.onchange = function () { if (c.checked) sel[i.id] = i; else delete sel[i.id]; bulk(); };
      put(w, node('b', i.name), node('small', [i.subject, i.type, i.by ? 'מזמן: ' + i.by : 'בלי מזמן', i.notes, i.how].filter(String).join(' · ')));
      statuses(i.status).forEach(function (x) { s.appendChild(new Option(STAT[x] ? STAT[x][0] : x || 'בלי סטטוס', x)); }); s.value = i.status; s.setAttribute('aria-label', 'סטטוס של ' + i.name);
      s.dataset.k = 'row' + i.id; s.onchange = function () { setStatus([get('invites', i.id) || i], s.value); };
      box.appendChild(put(r, c, w, s));
    });
    bulk();
  }
  function statuses(extra) { return uniq(S.statuses.length ? S.statuses.concat(extra || '') : [OPEN, YES]).concat(extra === '' ? [''] : []); }
  function bulk() {
    var b = el('bulk'), list = Object.keys(sel).map(function (k) { return sel[k]; }); b.hidden = !list.length; b.textContent = ''; if (!list.length) return;
    b.appendChild(node('span', many(list.length, 'נבחר אחד', 'נבחרו')));
    statuses().forEach(function (s) { b.appendChild(btn(STAT[s] ? STAT[s][0] : s, function () { sel = {}; setStatus(list, s); drawInv(); })); });
  }
  function inviteForm(i, preset) {
    var x = i || Object.assign({ name: '', phone: '', by: '', type: S.types[0] || '', status: OPEN, subject: '', notes: '', date: S.today }, preset || {}), P;
    var f = form(i ? 'זימון של ' + i.name : 'זימון חדש', function (v, b) {
      var show = function (d) { if (d) { at(d); drawCal(); } };
      if (i) { delete v.to; var c = diff(v, i); if (!Object.keys(c).length) { shut(); return; } if (edit('invites', i, c, 'הזימון של ' + i.name + (i.date ? ' ב-' + dm(i.date) : ''))) { shut(); show(c.date); } return; }
      var to = v.to || v.date, days = [], d; delete v.to;
      if (!v.date) { say('חסר תאריך', true); return; }
      if (to < v.date) { say('תאריך הסיום לפני תאריך ההתחלה', true); return; }
      for (d = v.date; d <= to && days.length < 61; d = shift(d, 1)) if (v.date === to || dow(d) < 5) days.push(d);
      if (!days.length || days.length > 60) { say(days.length ? 'הטווח ארוך מדי. אפשר עד 60 ימים' : 'בטווח הזה יש רק שישי ושבת', true); return; }
      var twice = days.filter(function (q) { return S.invites.some(function (o) { return o.date === q && o.status !== NO && (o.name === v.name || (P && (personOf(o) || {}).id === P.id)); }); });
      if (twice.length && !confirm(v.name + ' כבר מופיע ב-' + twice.map(dm).join(', ') + '. להוסיף בכל זאת?')) return;
      shut(); sync.add('invites', days.map(function (q) { return Object.assign({}, v, { date: q }); }), many(days.length, 'זימון חדש', 'זימונים חדשים') + ' של ' + v.name); show(days[0]);
    });
    var name = f.text('name', 'שם', x.name, i ? '' : 'w', 200, S.people.map(function (p) { return p.name; })), info = node('div', null, 'info w'); name.required = true;
    f.box.appendChild(info);
    f.text('phone', 'טלפון', has(x.phone), '', 200, null, 'tel');
    f.text('date', i ? 'תאריך' : 'מתאריך', x.date, '', 0, null, 'date'); if (!i) { f.text('to', 'עד תאריך (לא חובה)', '', '', 0, null, 'date'); }
    f.pick('status', 'סטטוס', statuses(x.status).map(function (s) { return [s, STAT[s] ? STAT[s][0] : s]; }), x.status);
    f.pick('by', 'מזמן', [['', 'לא נבחר']].concat(uniq(S.inviters.concat(x.by)).map(two)), x.by); f.pick('type', 'סוג', [['', 'לא נבחר']].concat(uniq(S.types.concat(x.type)).map(two)), x.type);
    f.text('subject', 'מקצוע', x.subject, '', 200, subjects());
    f.area('notes', 'הערות', x.notes); if (i) f.area('how', 'איך היה', x.how);
    if (!i) f.note('בטווח ימים נוצר זימון לכל יום, ראשון עד חמישי.');
    var look = function (first) {
      P = S.people.filter(function (p) { return p.name === name.value.trim(); })[0] || (i && name.value.trim() === i.name ? personOf(i) : null); info.hidden = !P; if (!P) return;
      var others = invitesOf(P).filter(function (o) { return o !== i && o.date >= S.today; }), more = [has(P.subjects) && 'מקצועות: ' + P.subjects, has(P.about)].filter(Boolean).join('\n');
      info.textContent = ''; info.appendChild(availability(P, others)); if (more) info.appendChild(node('p', more));
      if (others.length) { var dt = node('details'); dt.appendChild(node('summary', (i ? 'שאר הזימונים שלו' : 'הזימונים הנוכחיים שלו') + ' (' + others.length + ')')); others.forEach(function (o) { put(dt, put(node('div', null, 'line'), node('span', [dayName(o), o.subject, o.by && 'מזמן: ' + o.by, o.notes].filter(Boolean).join(' · ')), tagOf(o))); }); info.appendChild(dt); }
      if (first !== true) f.get('phone').value = has(P.phone);
    };
    name.oninput = look; look(true); if (preset && preset.name) look();
    if (i) {
      var p = personOf(i); f.foot(btn('מחיקה', function () { if (confirm('למחוק את הזימון של ' + i.name + (i.date ? ' ב-' + dm(i.date) : '') + '?')) remove('Invite', i); }, 'del'));
      if (i.date >= S.today && i.status !== NO) f.foot(btn('הודעה', function () { if (leave()) messageForm(p || i, i); }));
      if (canAsk(i)) f.foot(btn('בקשה ל' + S.desk.NAME, function () { if (leave()) requestForm(p || i, i); }));
      if (p) f.foot(btn('לכרטיס שלו', function () { if (leave()) personCard(p); }));
    }
    f.show();
  }
  function two(x) { return [x, x]; }
  function diff(v, was) { var o = {}; Object.keys(v).forEach(function (k) { if (v[k] !== has(was[k]) && v[k] !== was[k]) o[k] = v[k]; }); return o; }
  /** מחיקה עם אפשרות ביטול מיידית. בגיליון השורה נשמרת בלשונית "ארכיון". */
  function remove(kind, r) {
    var o = {}; ['name', 'phone', 'by', 'type', 'status', 'subject', 'date', 'notes', 'how', 'gender', 'subjects', 'when', 'about'].forEach(function (k) { if (r[k]) o[k] = r[k]; });
    var k = kind === 'Person' ? 'people' : 'invites'; sync.del(k, [r.id], 'המחיקה של ' + r.name); shut();
    say(r.name + ' נמחק.', false, (k === 'people' || r.date) && function () { sync.add(k, [o], 'השחזור של ' + r.name); });
  }

  // ---------- אנשים ----------
  function split(s) { return has(s).split(/\s*[,،]\s*/).filter(String); }
  function subjects() {
    var c = {}; S.people.forEach(function (p) { split(p.subjects).forEach(function (x) { c[x] = (c[x] || 0) + 1; }); });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
  }
  function drawPeo() {
    var q = el('pFind').value.trim().toLowerCase(), C = el('pSubj'), box = el('pList'), all = subjects(); C.textContent = '';
    if (F.subj && all.indexOf(F.subj) < 0) F.subj = '';
    all.forEach(function (x) { var b = btn(x, function () { F.subj = F.subj === x ? '' : x; drawPeo(); }); b.setAttribute('aria-pressed', String(F.subj === x)); C.appendChild(b); });
    var list = S.people.filter(function (p) { return (!F.subj || split(p.subjects).indexOf(F.subj) >= 0 || split(p.subjects).indexOf('כל המקצועות') >= 0) && (!q || [p.name, p.phone, p.subjects, p.when, p.about].join(' ').toLowerCase().indexOf(q) >= 0); });
    el('pSum').textContent = list.length ? many(list.length, 'איש חוץ אחד', 'אנשי חוץ') : 'לא נמצא אף אחד.'; box.textContent = '';
    list.forEach(function (p) {
      var b = btn(null, function () { personCard(p); }, 'person'), next = invitesOf(p).filter(function (i) { return i.date >= S.today && i.status !== NO; });
      tagged(b, p); put(b, node('b', p.name), node('span', has(p.subjects) || 'בלי מקצוע רשום'), has(p.when) && node('span', 'זמינות: ' + p.when), has(p.about) && node('small', p.about), next.length && node('span', 'זימון קרוב: ' + dm(next[0].date) + ', ' + stat(next[0])[0] + (next.length > 1 ? ', ועוד ' + (next.length - 1) : '')));
      box.appendChild(b);
    });
  }
  function count(list, status) { return list.filter(function (i) { return i.status === status; }).length; }
  function dayName(i) { return i.date ? 'יום ' + NAMES[dow(i.date)] + ' ' + dm(i.date) : 'בלי תאריך'; }
  /** מתי הוא יכול, ומתי הוא כבר תפוס. */
  function availability(p, list) {
    var b = node('div', null, 'avail'), next = list.filter(function (i) { return i.date >= S.today && i.status !== NO; });
    var part = function (status, text) { var l = next.filter(status); if (l.length) put(b, put(node('div'), node('b', text + ' '), document.createTextNode(l.map(function (i) { return NAMES[dow(i.date)] + ' ' + dm(i.date); }).join(', ')))); };
    put(b, put(node('div'), node('b', 'זמינות: '), document.createTextNode(has(p.when) || 'לא רשומה')));
    part(function (i) { return i.status === YES; }, 'זומן ל:'); part(open_, 'עוד לא סגור:');
    return b;
  }
  /** זימון מלא בכרטיס, עם שינוי סטטוס במקום. */
  function inviteRow(i, p) {
    var r = tagged(node('div', null, 'inv s-' + stat(i)[1]), i), s = node('select'), t = i.date && topic(i.date), dl = node('dl');
    statuses(i.status).forEach(function (x) { s.appendChild(new Option(STAT[x] ? STAT[x][0] : x || 'בלי סטטוס', x)); }); s.value = i.status; s.setAttribute('aria-label', 'סטטוס, ' + dayName(i));
    s.dataset.k = 'card' + i.id; s.onchange = function () { setStatus([get('invites', i.id) || i], s.value); };
    [['נושא היום', t && t.text], ['מקצוע', i.subject], ['מזמן', i.by || 'לא נבחר'], ['סוג', i.type], ['הערות', i.notes], ['איך היה', i.how]].forEach(function (x) { if (x[1]) put(dl, put(node('div'), node('dt', x[0] + ':'), node('dd', x[1]))); });
    return put(r, put(node('div', null, 'inv-top'), node('b', dayName(i)), s), dl, put(node('div', null, 'inv-acts'), btn('עריכת הזימון', function () { inviteForm(i); }, 'link'), i.date >= S.today && i.status !== NO && btn('הודעת WhatsApp', function () { messageForm(p, i); }, 'link'), canAsk(i) && btn('בקשה ל' + S.desk.NAME, function () { requestForm(p, i); }, 'link')));
  }
  function again(id) { // הכרטיס הפתוח נבנה מחדש מהנתונים העדכניים
    var q = get('people', id), open = el('dlgBody').querySelector('details[open]'), y = el('dlg').scrollTop;
    if (!q) { shut(); return; }
    keepFocus(function () { personCard(q); if (open) { var d = el('dlgBody').querySelector('details'); if (d) d.open = true; } el('dlg').scrollTop = y; });
  }
  function personCard(p) {
    var D = sheet(p.name); card = p.id; var d = digits(p.phone), dl = node('dl'), list = invitesOf(p);
    if (d.length >= 9) { var c = node('div', null, 'contact'), tel = node('a', 'חיוג ' + p.phone), wa = btn('הודעת WhatsApp', function () { messageForm(p); }); tel.href = 'tel:' + d; D.appendChild(put(c, tel, wa)); }
    D.appendChild(availability(p, list));
    var now = list.filter(function (i) { return !i.date || i.date >= S.today; }), old = list.filter(function (i) { return i.date && i.date < S.today; }).reverse();
    put(D, node('h3', 'זימונים נוכחיים' + (now.length ? ' (' + now.length + ')' : '')));
    if (!now.length) D.appendChild(node('p', 'אין לו זימונים מהיום והלאה.', 'hint'));
    now.forEach(function (i) { D.appendChild(inviteRow(i, p)); });
    if (old.length) {
      var o = node('details'); put(o, node('summary', 'זימונים שעברו (' + old.length + ', ' + count(old, YES) + ' זומנו)')); old.forEach(function (i) { o.appendChild(inviteRow(i, p)); }); D.appendChild(o);
    }
    [['מקצועות', p.subjects], ['רקע והערות', p.about], ['בן/בת', p.gender], ['טלפון', d.length >= 9 ? '' : p.phone]].forEach(function (x) { if (has(x[1])) put(dl, node('dt', x[0]), node('dd', x[1])); });
    if (dl.children.length) put(D, node('h3', 'פרטים'), dl);
    D.appendChild(put(node('div', null, 'foot'), btn('זימון', function () { var l = list[list.length - 1] || {}; inviteForm(null, { name: p.name, type: l.type || S.types[0] || '', by: l.by || '' }); }, 'main'), btn('עריכה', function () { personForm(p); }), btn('סגירה', shut),
      btn('מחיקה', function () { if (confirm('למחוק את ' + p.name + ' מרשימת אנשי החוץ?' + (list.length ? ' הזימונים שלו יישארו.' : ''))) remove('Person', p); }, 'del')));
    showDlg();
  }
  function personForm(p) {
    var x = p || {}, f = form(p ? 'עריכת ' + p.name : 'איש חוץ חדש', function (v, b) {
      var same = !p && S.people.filter(function (o) { return o.name === v.name || (digits(v.phone).length > 8 && digits(o.phone) === digits(v.phone)); })[0];
      if (same && !confirm('כבר יש ברשימה את ' + same.name + '. להוסיף בכל זאת?')) return;
      if (p) { var c = diff(v, p); if (!Object.keys(c).length) { shut(); return; } if (edit('people', p, c, 'הפרטים של ' + p.name)) shut(); }
      else { shut(); sync.add('people', [v], 'ההוספה של ' + v.name); }
    });
    f.text('name', 'שם', x.name, 'w', 200).required = true; f.text('phone', 'טלפון', has(x.phone), '', 200, null, 'tel');
    f.pick('gender', 'בן/בת', [['', 'לא נבחר'], two('בן'), two('בת')], has(x.gender)); f.text('subjects', 'מקצועות, מופרדים בפסיק', has(x.subjects), 'w', 200); f.text('when', 'זמינות', has(x.when), 'w', 200); f.area('about', 'רקע והערות', has(x.about)); f.show();
  }

  // ---------- הודעת WhatsApp ----------
  function messageForm(p, only) {
    var name = p.name, d = digits(p.phone), all = (only && !personOf(only) ? [only] : invitesOf(p)).filter(function (i) { return i.date >= S.today && i.status !== NO; }), typed = false;
    if (only && !all.some(function (i) { return i.id === only.id; })) all = [only].concat(all);
    var D = sheet('הודעה אל ' + name), box = node('div', null, 'f'), kind = node('select'), days = node('div', null, 'w'), text = node('textarea'), wait = node('input'), waitRow = node('label', null, 'check w'), go_ = node('a', 'פתיחה ב-WhatsApp', 'main'), picks = {};
    [['ask', 'בדיקה אם מתאים להגיע'], ['remind', 'תזכורת לפני ההגעה']].forEach(function (x) { kind.appendChild(new Option(x[1], x[0])); });
    kind.value = (only ? [only] : all).some(open_) || !all.length ? 'ask' : 'remind';
    var chosen = function () { return all.filter(function (i) { return picks[i.id].checked; }); };
    var preset = function () { all.forEach(function (i) { picks[i.id].checked = only ? i.id === only.id : kind.value === 'ask' ? open_(i) : i.status === YES; }); };
    var write = function () {
      var l = chosen(), what = function (i) { var t = i.subject || (topic(i.date) || {}).text; return 'יום ' + NAMES[dow(i.date)] + ' ' + dm(i.date) + (t ? ' (' + t + ')' : ''); }, hi = 'היי ' + name.split(' ')[0] + ', ', one = l.length === 1, list = one ? 'ב' + what(l[0]) : 'בימים:\n' + l.map(function (i) { return '• ' + what(i); }).join('\n') + '\n';
      if (!typed) text.value = !l.length ? hi : kind.value === 'ask' ? hi + 'נשמח לראות אותך בקורס ' + list + (one ? '. ' : '') + 'מתאים לך?' : hi + 'רק מזכירים שמחכים לך בקורס ' + list + (one ? '. ' : '') + 'נתראה!';
      waitRow.hidden = kind.value !== 'ask' || !l.some(function (i) { return i.status === OPEN; }) || statuses().indexOf(WAIT) < 0;
      if (d.length >= 9) go_.href = 'https://wa.me/972' + d.replace(/^0/, '') + '?text=' + encodeURIComponent(text.value);
    };
    put(days, node('div', all.length ? 'על אילו ימים?' : 'אין זימונים קרובים. אפשר לכתוב הודעה חופשית.', 'lab'));
    all.forEach(function (i) { var c = picks[i.id] = node('input'), l = node('label', null, 'check'); c.type = 'checkbox'; c.onchange = write; days.appendChild(put(l, c, node('span', dayName(i)), tagOf(i))); });
    text.rows = 6; text.oninput = function () { typed = true; changed = true; write(); }; kind.onchange = function () { typed = false; preset(); write(); };
    wait.type = 'checkbox'; put(waitRow, wait, node('span', 'לסמן את הימים האלה כ"בהמתנה"'));
    put(box, put(node('label', 'סוג ההודעה', 'w'), kind), days, put(node('label', 'ההודעה (אפשר לערוך)', 'w'), text), waitRow); D.appendChild(box);
    var after = function () { var l = chosen().filter(function (i) { return i.status === OPEN; }), mark_ = wait.checked && !waitRow.hidden && l.length; shut(); if (mark_) setStatus(l, WAIT); };
    go_.target = '_blank'; go_.rel = 'noopener noreferrer'; go_.onclick = function () { setTimeout(after, 0); };
    var foot = node('div', null, 'foot'); if (d.length >= 9) foot.appendChild(go_); else D.insertBefore(node('p', 'אין מספר טלפון תקין, אז אפשר רק להעתיק את ההודעה.', 'hint'), box);
    put(foot, btn('העתקה', function () { navigator.clipboard.writeText(text.value).then(function () { say('ההודעה הועתקה'); }, function () { say('לא הצלחנו להעתיק. אפשר לסמן את הטקסט ולהעתיק', true); }); }), btn('ביטול', function () { shut(); }));
    D.appendChild(foot); preset(); write(); showDlg();
  }

  // ---------- בקשה למי שמטפל בזימונים מול המערכות ----------
  // האיש ממלא את הפרטים האישיים ב-WhatsApp. הם לא נשלחים לשרת ולא נשמרים באתר.
  function canAsk(i) { return !!S.desk && i.date >= S.today && i.status !== NO; }
  function waLink(phone, text) { var d = digits(phone); return d.length >= 9 ? 'https://wa.me/972' + d.replace(/^0/, '') + '?text=' + encodeURIComponent(text) : ''; }
  /** "12/1/2027 עד 14/1/2027, 20/1/2027": ימים רצופים מתקצרים לטווח. */
  function ranges(days) {
    var full = function (d) { return dm(d) + '/' + d.slice(0, 4); }, G = [];
    uniq(days.slice().sort()).forEach(function (d) { var g = G[G.length - 1]; if (g && shift(g[1], 1) === d) g[1] = d; else G.push([d, d]); });
    return G.map(function (g) { return g[0] === g[1] ? full(g[0]) : full(g[0]) + ' עד ' + full(g[1]); }).join(', ');
  }
  function requestForm(p, only) {
    var R = S.desk, all = (personOf(only) ? invitesOf(p) : [only]).filter(function (i) { return i.date >= S.today && i.status !== NO; }), typed = false, picks = {};
    if (!all.some(function (i) { return i.id === only.id; })) all = [only].concat(all);
    var D = sheet('בקשה ל' + R.NAME + ': ' + p.name), box = node('div', null, 'f'), kind = node('select'), days = node('div', null, 'w'), text = node('textarea'), him = node('a', 'למילוי אצל ' + p.name.split(' ')[0]), her = node('a', 'שליחה ל' + R.NAME), foot = node('div', null, 'foot');
    [['RESERVE', 'איש מילואים'], ['UNIT', 'איש חוץ מהיחידות'], ['ENTRY', 'אישור כניסה']].forEach(function (x) { kind.appendChild(new Option(x[1], x[0])); });
    kind.value = only.type === 'סדיר' ? 'UNIT' : 'RESERVE';
    var write = function () {
      var l = all.filter(function (i) { return picks[i.id].checked; }), v = { 'שם': p.name, 'טלפון': has(p.phone) || has(only.phone), 'מקצוע': uniq(l.map(function (i) { return i.subject; })).join(', '), 'תאריכים': ranges(l.map(function (i) { return i.date; })) };
      if (!typed) text.value = R[kind.value].replace(/\{(שם|טלפון|מקצוע|תאריכים)\}/g, function (m, k) { return v[k]; });
      him.href = waLink(p.phone || only.phone, 'היי ' + p.name.split(' ')[0] + ', כדי לסדר את ההגעה לקורס צריך למלא את הפרטים כאן ולהחזיר לי. תודה!\n\n' + text.value) || '#'; her.href = waLink(R.PHONE, text.value) || '#';
      him.hidden = him.getAttribute('href') === '#' || kind.value === 'UNIT'; her.hidden = her.getAttribute('href') === '#'; her.className = him.hidden ? 'main' : 'plain'; him.className = 'main';
      how.textContent = kind.value === 'UNIT' ? 'את הבקשה הזאת ממלאים כאן, ושולחים ל' + R.NAME + '.' : (him.hidden ? 'אין מספר טלפון תקין, אז אפשר רק להעתיק ולשלוח לו למילוי. ' : 'קודם שולחים לו למילוי. ') + 'כשהוא מחזיר, מעבירים את ההודעה שלו ל' + R.NAME + '. הפרטים האישיים לא נשמרים באתר.';
    }, how = node('p', '', 'hint');
    put(days, node('div', 'על אילו ימים?', 'lab'));
    all.forEach(function (i) { var c = picks[i.id] = node('input'); c.type = 'checkbox'; c.checked = i.id === only.id || (open_(i) && open_(only)); c.onchange = write; days.appendChild(put(node('label', null, 'check'), c, node('span', dayName(i)), tagOf(i))); });
    text.rows = 11; text.oninput = function () { typed = changed = true; write(); };
    kind.onchange = function () { if (typed && !confirm('להחליף תבנית? מה שכתבת כאן יימחק.')) { kind.value = kind.dataset.was; return; } kind.dataset.was = kind.value; typed = changed = false; write(); }; kind.dataset.was = kind.value;
    [him, her].forEach(function (a) { a.target = '_blank'; a.rel = 'noopener noreferrer'; a.onclick = function () { changed = false; }; });
    put(box, put(node('label', 'סוג הבקשה', 'w'), kind), days, put(node('label', 'הבקשה (אפשר לערוך)', 'w'), text)); put(D, how, box);
    put(foot, him, her, btn('העתקה', function () { navigator.clipboard.writeText(text.value).then(function () { changed = false; say('הבקשה הועתקה'); }, function () { say('לא הצלחנו להעתיק. אפשר לסמן את הטקסט ולהעתיק', true); }); }), btn('סגירה', function () { if (leave()) shut(); }));
    D.appendChild(foot); write(); showDlg();
  }

  // ---------- איך היה ----------
  function silent() { return S.invites.filter(function (i) { return i.date && i.date < S.today && i.status === YES && !i.how; }).sort(byDate); }
  function howBanner() {
    var n = silent().length; if (!n) return null;
    return put(node('p', null, 'how'), node('span', many(n, 'יום הגעה אחד שעבר בלי תיעוד', 'ימי הגעה שעברו בלי תיעוד') + ' של איך היה. '), btn('לתיעוד', howForm, 'link'));
  }
  function howForm() {
    var D = sheet('איך היה?'), G = [], left = 0; D.appendChild(node('p', 'התיעוד נשמר בעמודה "פירוט איך היה", ויופיע בכרטיס של כל אחד בפעם הבאה שמזמינים אותו.', 'hint'));
    silent().forEach(function (i) { var p = personOf(i), k = p ? p.id : i.name, g = G.filter(function (x) { return x.k === k; })[0]; if (!g) G.push(g = { k: k, name: p ? p.name : i.name, list: [] }); g.list.push(i); });
    left = G.length;
    G.forEach(function (g) {
      var b = node('section', null, 'inv'), t = node('textarea'), chips = node('div', null, 'chips'), ok = btn('שמירה', function () {
        var v = t.value.trim(); if (!v) { say('עוד לא נכתב כלום', true); t.focus(); return; }
        sync.set('invites', g.list.map(function (i) { return i.id; }), { how: v }, 'התיעוד של ' + g.name); b.remove(); left--; changed = Array.prototype.some.call(D.querySelectorAll('textarea'), function (x) { return x.value.trim(); }); if (!left) { shut(); say('הכול מתועד, תודה'); }
      }, 'main');
      t.maxLength = 2000; t.placeholder = 'מה עשה, איך היה, כדאי להזמין שוב?'; t.setAttribute('aria-label', 'איך היה עם ' + g.name); t.oninput = function () { changed = true; };
      ['היה מצוין', 'היה טוב', 'לא להזמין שוב', 'לא הגיע'].forEach(function (x) { chips.appendChild(btn(x, function () { t.value = t.value.trim() ? t.value.trim() + ', ' + x : x; changed = true; })); });
      D.appendChild(put(b, node('b', g.name), node('div', g.list.map(function (i) { return dayName(i) + (i.subject ? ' (' + i.subject + ')' : ''); }).join(', '), 'hint'), chips, t, ok));
    });
    D.appendChild(put(node('div', null, 'foot'), btn('סגירה', function () { if (leave()) shut(); }))); showDlg();
  }

  // ---------- חלונות ----------
  function sheet(title) { var D = el('dlgBody'); D.textContent = ''; changed = false; card = null; D.appendChild(put(node('div', null, 'head'), node('h2', title))); return D; }
  function showDlg() { var d = el('dlg'); if (!d.open) d.showModal(); d.scrollTop = 0; }
  function shut() { changed = false; card = null; if (el('dlg').open) el('dlg').close(); }
  function leave() { return !changed || confirm('יש שינויים שלא נשמרו. לסגור בלי לשמור?'); }
  function form(title, ok) {
    var D = sheet(title), f = node('form', null, ''), box = node('div', null, 'f'), foot = node('div', null, 'foot'), I = {}, b = node('button', 'שמירה', 'main'), seq = 0; b.type = 'submit'; f.noValidate = true;
    put(foot, b, btn('ביטול', function () { if (leave()) shut(); })); put(f, box, foot); D.appendChild(f); f.oninput = function () { changed = true; };
    f.onsubmit = function (e) { e.preventDefault(); var v = {}; Object.keys(I).forEach(function (k) { v[k] = I[k].value.trim(); }); if ('name' in v && !v.name) { say('חסר שם', true); I.name.focus(); return; } ok(v, b); };
    function add(k, text, input, cls) { I[k] = input; box.appendChild(put(node('label', text, cls || ''), input)); return input; }
    return {
      box: box, get: function (k) { return I[k]; }, show: showDlg, foot: function (x) { foot.appendChild(x); }, note: function (t) { box.appendChild(node('p', t, 'hint w')); },
      text: function (k, t, v, cls, max, list, type) {
        var i = node('input'); i.type = type || 'text'; i.value = v || ''; if (max) i.maxLength = max; i.autocomplete = 'off';
        if (list) { var dl = node('datalist'); dl.id = 'dl' + (seq++); list.forEach(function (x) { dl.appendChild(new Option('', x)); }); box.appendChild(dl); i.setAttribute('list', dl.id); }
        return add(k, t, i, cls);
      },
      area: function (k, t, v) { var i = node('textarea'); i.value = v || ''; i.maxLength = 2000; return add(k, t, i, 'w'); },
      pick: function (k, t, list, v) { var s = node('select'); list.forEach(function (x) { s.appendChild(new Option(x[1] || 'בלי', x[0])); }); s.value = v || ''; return add(k, t, s); },
    };
  }

  // ---------- ניתוחים ----------
  function drawAna() {
    var C = el('aWhen'), box = el('aBody'); C.textContent = ''; box.textContent = '';
    [['all', 'כל התקופה'], ['past', 'עד אתמול'], ['next', 'מהיום']].forEach(function (x) { var b = btn(x[1], function () { F.ana = x[0]; drawAna(); }); b.setAttribute('aria-pressed', String(F.ana === x[0])); C.appendChild(b); });
    var list = S.invites.filter(function (i) { return i.date && (F.ana === 'all' || (F.ana === 'past' ? i.date < S.today : i.date >= S.today)); }), live = list.filter(function (i) { return i.status !== NO; }), yes = live.filter(function (i) { return i.status === YES; });
    var who = function (i) { var p = personOf(i); return p ? p.name : i.name; }, T = node('div', null, 'tiles'), G = node('div', null, 'an');
    [['זומנו', yes.length, 'ימי הגעה'], ['לא זומנו', live.length - yes.length, 'ימי הגעה'], ['אנשי חוץ', uniq(yes.map(who)).length, 'שזומנו']].forEach(function (x) { T.appendChild(put(node('div', null, 'tile'), node('span', x[0]), node('b', x[1]), node('small', x[2]))); });
    put(box, T, G);
    var card = function (title, full) { var c = node('section', null, 'card' + (full ? ' full' : '')); c.appendChild(node('h2', title)); G.appendChild(c); return c; };
    var bars = function (title, key, order, full, note) {
      var c = card(title, full), g = {}, names; live.forEach(function (i) { var k = key(i) || 'לא צוין'; g[k] = g[k] || [0, 0]; g[k][i.status === YES ? 0 : 1]++; });
      names = Object.keys(g).sort(order || function (a, b) { return (a === 'לא צוין') - (b === 'לא צוין') || g[b][0] + g[b][1] - g[a][0] - g[a][1]; }); if (note) c.appendChild(node('p', note, 'hint'));
      if (!names.length) { c.appendChild(node('p', 'אין נתונים בתקופה הזאת.', 'hint')); return; }
      var max = Math.max.apply(null, names.map(function (k) { return g[k][0] + g[k][1]; }));
      c.appendChild(put(node('div', null, 'legend'), put(node('span'), node('i', null, 'c1'), document.createTextNode('זומנו')), put(node('span'), node('i', null, 'c2'), document.createTextNode('לא זומנו'))));
      names.forEach(function (k) {
        var tr = node('div', null, 'track'), r = put(node('div', null, 'hb'), node('span', order ? 'שבוע ' + dm(k) : k), tr, node('b', g[k][0] + g[k][1])); r.title = 'זומנו: ' + g[k][0] + ', לא זומנו: ' + g[k][1];
        [0, 1].forEach(function (j) { if (g[k][j]) { var i = node('i', null, 'c' + (j + 1)); i.style.width = g[k][j] / max * 100 + '%'; tr.appendChild(i); } }); r.setAttribute('role', 'img'); r.setAttribute('aria-label', (order ? 'שבוע ' + dm(k) : k) + '. ' + r.title); c.appendChild(r);
      });
    };
    if (F.ana !== 'past') {
      var gap = [], d, end = S.invites.reduce(function (m, i) { return i.date > m && i.status !== NO ? i.date : m; }, ''); // עד הזימון האחרון שלא בוטל
      for (d = S.today; d <= end; d = shift(d, 1)) if (dow(d) < 5 && !S.invites.some(function (i) { return i.date === d && i.status === YES; })) gap.push(d);
      var c = card('ימים קרובים בלי אף אחד שזומן', true); c.appendChild(node('p', end < S.today ? 'אין זימונים מהיום והלאה.' : gap.length ? 'מהיום עד הזימון האחרון, יום ' + NAMES[dow(end)] + ' ' + dm(end) + ' (' + away(end) + '), בלי שישי ושבת. לחיצה פותחת את היום ביומן.' : 'בכל הימים עד הזימון האחרון, יום ' + NAMES[dow(end)] + ' ' + dm(end) + ' (' + away(end) + '), יש מישהו שזומן.', 'hint'));
      var ch = node('div', null, 'gaps'), chips = function (all) { ch.textContent = ''; (all ? gap : gap.slice(0, 30)).forEach(function (x) { var n = S.invites.filter(function (i) { return i.date === x && open_(i); }).length, t = topic(x); ch.appendChild(put(btn(null, function () { at(x); drawCal(); go('Cal'); }, 'gap'), node('b', 'יום ' + NAMES[dow(x)] + ' ' + dm(x)), node('span', away(x)), node('small', [t && t.text, n ? many(n, 'זימון אחד לא סגור', 'זימונים לא סגורים') : 'אין זימונים'].filter(Boolean).join(' · ')))); }); if (!all && gap.length > 30) ch.appendChild(btn('עוד ' + (gap.length - 30) + ' ימים', function () { chips(true); }, 'link')); }; chips(false); c.appendChild(ch);
    }
    bars('עומס לפי שבוע', function (i) { return sunday(i.date); }, function (a, b) { return a < b ? -1 : 1; }, true);
    bars('ימים לכל אדם', who); bars('לפי מזמן', function (i) { return i.by; }); bars('לפי מקצוע', function (i) { return i.subject; }, null, false, 'רק מה שנרשם בעמודת "מקצוע" של הזימון.'); bars('לפי סוג', function (i) { return i.type; });
    if (S.weekly) {
      var w = card('מייל שבועי לצוות', true); w.appendChild(node('p', S.weekly.ready ? 'נשלח לצוות בכל יום ' + NAMES[S.weekly.day] + ' בסביבות ' + S.weekly.hour + ':00: מי מגיע בשבוע הבא, מה עוד לא סגור ובאילו ימים אין אף אחד.' : 'המייל עוד לא פעיל. כדי להפעיל אותו, בעל המערכת לוחץ על "הפעלת העדכון" באתר המשוב.', 'hint'));
      w.appendChild(btn('תצוגה מקדימה למייל שלי', function () { var b = this; b.disabled = true; b.textContent = 'שולח...'; auth.call('previewExternal', [], function () { b.disabled = false; b.textContent = 'תצוגה מקדימה למייל שלי'; say('נשלח אליך למייל'); }, function (e) { b.disabled = false; b.textContent = 'תצוגה מקדימה למייל שלי'; fail(e); }, 60000); }));
    }
  }

  // ---------- ניווט ----------
  var VIEWS = ['Cal', 'Inv', 'Peo', 'Ana'];
  function view(name) { tab = name; VIEWS.forEach(function (v) { el('view' + v).hidden = v !== name; el('tab' + v).setAttribute('aria-selected', String(v === name)); el('tab' + v).tabIndex = v === name ? 0 : -1; }); }
  function go(name) { if (name === tab) return; view(name); history.pushState({ v: name }, ''); window.scrollTo(0, 0); }
  window.addEventListener('popstate', function (e) { shut(); view((e.state && e.state.v) || 'Cal'); });
  VIEWS.forEach(function (v, i) {
    el('tab' + v).onclick = function () { go(v); };
    el('tab' + v).onkeydown = function (e) { var d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; if (!d) return; e.preventDefault(); var n = VIEWS[(i + d + 4) % 4]; go(n); el('tab' + n).focus(); };
  });
  el('wPrev').onclick = function () { step(-1); }; el('wNext').onclick = function () { step(1); }; el('wNow').onclick = function () { at(S.today); drawCal(); };
  [['mWeek', 'week'], ['mMonth', 'month']].forEach(function (x) { el(x[0]).onclick = function () { mode = x[1]; drawCal(); }; });
  (function () { // החלקה הצידה בטלפון, כמו ביומן רגיל. מימין לשמאל: משמאל ימינה מתקדמים
    var x0 = null, y0 = 0, area = el('viewCal');
    area.addEventListener('touchstart', function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
    area.addEventListener('touchend', function (e) { if (x0 === null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx > 0 ? 1 : -1); }, { passive: true });
  })();
  el('iMore').onclick = function () { var on = el('iFilters').classList.toggle('all'); this.setAttribute('aria-expanded', String(on)); this.textContent = on ? 'פחות סינון' : 'עוד סינון'; };
  el('wAdd').onclick = function () { inviteForm(null, { date: mode === 'month' ? day : week > S.today ? week : S.today }); }; el('iAdd').onclick = function () { inviteForm(null); }; el('pAdd').onclick = function () { personForm(null); };
  ['iFind', 'iWhen', 'iBy', 'iType'].forEach(function (id) { el(id).oninput = drawInv; }); el('pFind').oninput = drawPeo;
  el('dlg').addEventListener('cancel', function (e) { if (!leave()) e.preventDefault(); else changed = false; });
  window.addEventListener('beforeunload', function (e) { if (changed || !sync.idle() || sync.fails.length) e.preventDefault(); });
  var stamp = '';
  auth.watch(function () { // אנשים אחרים עורכים את הגיליון: אם הוא השתנה הדף מתעדכן לבד, אבל לא באמצע עבודה
    var free = function () { return S && sync.idle() && !el('dlg').open && !Object.keys(sel).length && !el('app').hidden && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)); };
    if (free()) auth.quiet('pulse', [true], function (x) { if (x.ext === stamp || !free()) return; stamp = x.ext; load(true); });
  });
  (function () {
    var c = auth.cache.get('external'), get = function () { sync.load(function () { auth.checking(0); }, function (e) { if (S) auth.checking(c.t, function () { auth.checking(c.t); get(); }); else fail(e); }); };
    if (c) { c.v.today = auth.today(); sync.seed(c.v, c.t); auth.checking(c.t); }
    get();
  })();
})();
