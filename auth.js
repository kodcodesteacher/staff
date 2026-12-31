/* הכניסה והתפריט המשותפים לכל הדפים. נכנסים פעם אחת, וכל הדפים מחוברים. */
function Auth(H) {
  'use strict';
  var el = H.el;
  // אחרי הכניסה עם Google השרת נותן למכשיר מפתח, והוא נשמר בדפדפן. חוץ ממנו נשמרים טיוטות, ועותק של המצב האחרון (cache למטה).
  var KEEP = 'daily-feedback-session', session = '';
  try { session = localStorage.getItem(KEEP) || ''; } catch (e) {}
  // המצב האחרון נשמר בדפדפן לחודש, כדי שהאתר ייפתח מיד בזמן שבודקים מול השרת. הוא שייך לחיבור הזה ונמחק ביציאה או כשהחיבור פג
  var CACHE = 'staff-cache-', cache = {
    get: function (name) { try { var x = JSON.parse(localStorage.getItem(CACHE + name) || 'null'); return x && session && x.k === session.slice(0, 12) && Date.now() - x.t < 30 * 864e5 && x.t <= Date.now() ? x : null; } catch (e) { return null; } },
    set: function (name, v) { if (!session) return; try { localStorage.setItem(CACHE + name, JSON.stringify({ k: session.slice(0, 12), t: Date.now(), v: v })); } catch (e) { try { localStorage.removeItem(CACHE + name); } catch (x) {} } },
    clear: function () { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CACHE) === 0) localStorage.removeItem(k); }); } catch (e) {} },
  };
  /** התאריך והשעה בשעון של השרת, כדי שמצב שנשמר אתמול יוצג נכון ביחס להיום. */
  function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); }
  function hour() { return Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false })) % 24; }
  /** השורה "מוצג מה שהיה קודם", עד שהשרת עונה. */
  function checking(t, again) {
    var n = el('checking'); if (!n) return; n.hidden = !t; if (!t) return; var d = new Date(t), same = d.toDateString() === new Date().toDateString();
    n.textContent = (again ? 'אין חיבור לשרת. מוצג מה שהיה ב-' : 'בודק אם משהו השתנה. מוצג מה שהיה ב-') + (same ? '' : d.getDate() + '/' + (d.getMonth() + 1) + ' בשעה ') + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2) + '. ';
    if (again) { var b = document.createElement('button'); b.className = 'link'; b.textContent = 'ניסיון נוסף'; b.onclick = again; n.appendChild(b); }
  }
  function keep(id) { if (!id || id !== session) cache.clear(); session = id; try { if (id) localStorage.setItem(KEEP, id); else localStorage.removeItem(KEEP); } catch (e) {} }
  function send(body, ms) {
    var stop = new AbortController(), t = ms && setTimeout(function () { stop.abort(); }, ms), end = function (x) { clearTimeout(t); return x; };
    return fetch(SETTINGS.API_URL, { method: 'POST', body: JSON.stringify(body), credentials: 'omit', signal: stop.signal }).then(end, function (e) { end(); throw e; });
  }
  function again(text) { var e = new Error(text); e.retry = true; return e; } // תקלת תקשורת, שאפשר לנסות שוב אחריה

  var token = '', email = '', retry = null, buttonReady = false;

  function call(fn, args, ok, bad, ms) {
    bad = bad || H.fail;
    if (!token && !session) { showLogin(function () { call(fn, args, ok, bad, ms); }); return; }
    // טקסט רגיל, כדי שהדפדפן לא ישלח בקשה מקדימה ש-Apps Script לא יודע לענות עליה
    var used = session;
    send(used ? { session: used, device: navigator.userAgent, fn: fn, args: args } : { token: token, keep: true, device: navigator.userAgent, fn: fn, args: args }, ms)
      .then(function (r) { if (!r.ok) throw again('השרת לא זמין כרגע (' + r.status + ')'); return r.json().catch(function () { throw again('השרת לא ענה כמו שצריך'); }); })
      .then(function (r) {
        if (r.session) { keep(r.session); token = ''; }
        if (r.login && used) { if (session === used) keep(''); call(fn, args, ok, bad, ms); } // המפתח פג או בוטל: כניסה מחדש, והפעולה ממשיכה
        else if (r.login) { var who = email; token = ''; showLogin(function () { call(fn, args, ok, bad, ms); }, who); }
        else if (/^המערכת עברה לכתובת חדשה: https:/.test(r.error || '')) moved(r.error);
        else if (r.error) bad(new Error(r.error));
        else ok(r.data);
      })
      .catch(function (e) { bad(e instanceof TypeError || e.name === 'AbortError' ? again('אין חיבור לשרת. כדאי לבדוק את האינטרנט ולנסות שוב') : e); });
  }

  /** בקשה מאחורי הקלעים: לא פותחת מסך כניסה ולא מציגה שגיאה באמצע עבודה. */
  function quiet(fn, args, ok, bad) {
    bad = bad || function () {}; if (!session) { bad(); return; }
    var used = session; send({ session: used, device: navigator.userAgent, fn: fn, args: args }, 60000).then(function (r) { return r.json(); }).then(function (r) { if ('data' in r) ok(r.data); else { if (r.login && session === used) keep(''); bad(r.error); } }, function () { bad(); });
  }

  // מה שנכתב בדף נשמר, והפעולה שנקטעה ממשיכה לבד אחרי ההתחברות
  function showLogin(next, refused) {
    retry = next;
    ['sections'].concat(H.hide).forEach(function (id) { el(id).hidden = true; });
    el('login').hidden = false;
    el('loginText').textContent = refused ? 'החשבון ' + refused + ' לא מורשה, או שההתחברות פגה. אפשר לנסות שוב או לבחור חשבון אחר.' : H.text;
    showButton(!refused);
  }

  /** התפריט העליון. דף חדש באתר = שורה אחת כאן. extra = קישורים של הדף הנוכחי: כתובת או פעולה. */
  function menu(page, external, admin, extra) {
    function link(box, text, to) {
      var a = document.createElement('a'); a.textContent = text; a.href = typeof to === 'string' ? to : '#';
      if (typeof to !== 'string') a.onclick = function (e) { e.preventDefault(); to(); }; else if (to.indexOf('https:') === 0) { a.target = '_blank'; a.rel = 'noopener'; }
      box.appendChild(a); return a;
    }
    var N = el('sections'), L = el('links'); N.textContent = L.textContent = ''; N.hidden = L.hidden = false;
    [['משוב יומי', './', true], ['אנשי חוץ', 'external.html', external], ['הגדרות', 'settings.html', admin]].forEach(function (x) { if (x[2]) { var a = link(N, x[0], x[1]); if (x[1] === page) a.setAttribute('aria-current', 'page'); } });
    extra.forEach(function (x) { if (x[1]) link(L, x[0], x[1]); }); link(L, 'יציאה', signOut).title = email;
  }

  /** המערכת הועברה לחשבון אחר. מי שנשאר עם הקישור הישן מקבל את החדש. */
  function moved(text) {
    var a = document.createElement('a'); a.href = text.slice(text.indexOf('https:')); a.textContent = 'מעבר לאתר החדש';
    ['sections'].concat(H.hide).forEach(function (id) { el(id).hidden = true; });
    el('login').hidden = false; el('googleButton').hidden = true; el('loginText').textContent = 'האתר עבר לכתובת חדשה, וכדאי לשמור אותה. '; el('loginText').appendChild(a);
    if (H.moved) H.moved();
  }

  function showButton(auto) {
    if (!SETTINGS.CLIENT_ID) { el('loginText').textContent = 'האתר עוד לא מחובר ל-Google.'; return; }
    if (!window.google || !google.accounts) { setTimeout(function () { showButton(auto); }, 200); return; }
    if (!buttonReady) {
      buttonReady = true;
      google.accounts.id.initialize({ client_id: SETTINGS.CLIENT_ID, callback: signedIn, auto_select: true });
      google.accounts.id.renderButton(el('googleButton'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'he' });
    }
    if (auto) google.accounts.id.prompt();
  }

  function signedIn(r) {
    token = r.credential;
    try { email = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (e) { email = ''; }
    el('login').hidden = true;
    (el('sections').hidden = !el('sections').firstChild, H.back());
    var next = retry; retry = null;
    if (next) next();
  }

  function signOut() {
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    var old = session, done = function () { location.reload(); }; keep(''); try { localStorage.removeItem('daily-feedback-drafts'); } catch (e) {}
    if (old) send({ session: old, fn: 'logout' }).then(done, done); else done();
  }

  /** בודק מדי פעם אם משהו השתנה, רק כשהדף מולנו. מי שלא נגע בדף עשר דקות נבדק לעיתים רחוקות יותר. */
  function watch(check) {
    var used = Date.now(), last = Date.now(), go = function (gap) { if (document.visibilityState !== 'visible' || !session || Date.now() - last < gap) return; last = Date.now(); check(); };
    ['pointerdown', 'keydown', 'scroll'].forEach(function (e) { window.addEventListener(e, function () { used = Date.now(); }, { passive: true }); });
    setInterval(function () { go(Date.now() - used > 6e5 ? 3e5 : 58e3); }, 6e4);
    document.addEventListener('visibilitychange', function () { used = Date.now(); go(1e4); });
  }

  return { cache: cache, today: today, hour: hour, checking: checking, call: call, quiet: quiet, watch: watch, menu: menu, signOut: signOut, email: function () { return email; }, active: function () { return !!(token || session); } };
}
