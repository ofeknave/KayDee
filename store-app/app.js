(function () {
  'use strict';
  const S = window.Store;
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const COLOR_NAMES = { none: 'ללא', blue: 'כחול', green: 'ירוק', yellow: 'צהוב', orange: 'כתום', purple: 'סגול', pink: 'ורוד', teal: 'טורקיז', gray: 'אפור' };

  // ------------------------------------------------------------------ הרשאות
  // התפקיד שלי בחנות הנבחרת. dev — הכי גבוה: יכול הכל בכל חנות, מוסיף חנויות וקובע מנהלים.
  const role = () => (S.state.user ? S.state.user.role : null);
  const isDev = () => !!(S.state.user && S.state.user.isDev);
  const mgr = () => isDev() || role() === 'manager';
  const can = {
    assignRoles: () => mgr(),                                      // רק מנהל חנות (ו־dev) מגדיר תפקידים לעובדים
    editRoles: () => mgr() || role() === 'deputy',                 // מנהל וסגן מוסיפים תפקידים חדשים
    roomCount: () => mgr(),                                        // רק מנהל משנה את מספר התאים
    roomLabel: () => mgr(),
    floor: () => mgr() || ['deputy', 'shift'].includes(role()),    // אחמ"ש, סגן מנהל ומנהל משבצים בסידור הרצפה
  };
  // תפקיד שלא קיים (למשל נמחק) או שלא הוגדר — נחשב "מוכרן"
  const effRole = (id) => (S.state.roles.some((x) => x.id === id) ? id : S.DEFAULT_ROLE);
  const isViewer = () => !!(S.state.user && S.state.user.viewer);
  const viewerMsg = 'צפייה בלבד — כדי לסמן תאים בקשו מבעל/ת האתר הרשאת עריכה';
  const roleNameIn = (roles, id) => id === 'dev' ? 'dev' : id === '__viewer' ? 'צפייה בלבד'
    : ((roles.find((x) => x.id === id) || roles.find((x) => x.id === S.DEFAULT_ROLE) || { name: 'מוכרן' }).name);
  const roleName = (id) => roleNameIn(S.state.roles, id);
  const storeOf = (sid) => S.state.stores.find((x) => x.id === sid);
  const storeName = (sid) => ((storeOf(sid) || {}).name || 'חנות');
  const APP = () => window.APP_NAME || 'ניהול חנות';

  // ------------------------------------------------------------------ כללי
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400);
  }
  async function run(fn, okMsg) {
    try { await fn(); if (okMsg) toast(okMsg); return true; } catch (e) { toast(e.message || 'משהו השתבש'); return false; }
  }
  function ago(t) {
    if (!t) return '';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'עכשיו';
    if (m < 60) return m + ' ד׳';
    const h = Math.floor(m / 60);
    return h + ' ש׳' + (m % 60 ? ' ' + (m % 60) + ' ד׳' : '');
  }
  const fmtTime = (t) => (t ? new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  // ------------------------------------------------------------------ מודאל
  let modalRoom = null;
  function openModal(html, mount) {
    $('#modal').innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
    $('#modalWrap').hidden = false;
    if (mount) mount($('#modal'));
  }
  function closeModal() { $('#modalWrap').hidden = true; $('#modal').innerHTML = ''; modalRoom = null; modalPos = null; }
  $('#modalWrap').addEventListener('click', (e) => { if (e.target.id === 'modalWrap' || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modalWrap').hidden) closeModal(); });

  // ------------------------------------------------------------------ תפריט
  const drawer = $('#drawer'), scrim = $('#scrim');
  function setDrawer(open) {
    drawer.classList.toggle('open', open); scrim.hidden = !open;
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  }
  $('#menuBtn').addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
  scrim.addEventListener('click', () => setDrawer(false));
  drawer.addEventListener('click', async (e) => {
    if (e.target.closest('a')) setDrawer(false);
    if (e.target.closest('#logoutBtn')) { setDrawer(false); await run(() => S.logout(), 'התנתקת'); location.hash = '#'; }
  });
  function renderDrawer() {
    const u = S.state.user;
    const sid = S.state.storeId;
    $('#drawerUser').innerHTML = u
      ? `<div class="who"><span class="avatar">${esc((u.name || '?').trim().charAt(0))}</span><div><b>${esc(u.name)}</b><small>${u.role ? esc(roleName(u.role)) : ''}${sid ? (u.role ? ' · ' : '') + '🏬 ' + esc(storeName(sid)) : ''}</small></div></div>`
      : '';
    $('#adminLink').hidden = !isDev();
    $('#peopleLink').hidden = !isDev();
    document.querySelectorAll('.drawer-nav a[href="#"], .drawer-nav a[href="#rooms"], .drawer-nav a[href="#floor"], .drawer-nav a[href="#team"]')
      .forEach((a) => { a.hidden = !sid; });
    const chatLink = document.querySelector('.drawer-nav a[href="#chat"]');
    if (chatLink) {
      chatLink.hidden = !(sid || S.state.leaderReady);
      const n = u ? myChats().filter((c) => unread(c.key)).length : 0;
      chatLink.querySelector('span').textContent = 'צ\'אט' + (n ? ` (${n})` : '');
    }
    $('#drawerAccount').innerHTML = u
      ? `<a href="#account" class="drawer-item">👤 <span>החשבון שלי</span></a>
         ${S.state.mode === 'claude' ? '' : '<button id="logoutBtn" class="drawer-item">🚪 <span>התנתקות / החלפת משתמש</span></button>'}`
      : `<a href="#login" class="drawer-item">🔑 <span>התחברות</span></a>`;
  }

  // ------------------------------------------------------------------ מסך התחברות
  let authTab = 'login';
  function viewLogin() {
    if (S.state.mode === 'claude') return viewJoin();
    return `
      <section class="auth">
        <div class="auth-logo">🛍️</div>
        <h2>${esc(APP())}</h2>
        <p class="muted">${authTab === 'register' ? 'נרשמים פעם אחת, ואז בוחרים את החנות שלכם.' : 'התחברו כדי להמשיך'}</p>
        <div class="seg" role="tablist">
          <button role="tab" data-tab="login" class="${authTab === 'login' ? 'on' : ''}">התחברות</button>
          <button role="tab" data-tab="register" class="${authTab === 'register' ? 'on' : ''}">הרשמה</button>
        </div>
        <form id="authForm" class="card form" novalidate>
          ${authTab === 'register' ? '<label>שם מלא<input name="name" autocomplete="name" required></label>' : ''}
          <label>מייל<input name="email" type="email" autocomplete="email" inputmode="email" dir="ltr" required></label>
          <label>סיסמה<input name="pass" type="password" autocomplete="${authTab === 'register' ? 'new-password' : 'current-password'}" dir="ltr" required minlength="6"></label>
          <p class="err" id="authErr" role="alert">${esc(S.state.notice || '')}</p>
          <button class="btn primary" type="submit">${authTab === 'register' ? 'יצירת משתמש' : 'כניסה'}</button>
          <p class="muted small center">המשתמש נשמר במכשיר הזה ל־${S.SESSION_DAYS} יום — לא צריך להתחבר בכל כניסה.</p>
        </form>
        ${S.state.mode === 'local' ? '<p class="note">מצב מקומי: המשתמשים והנתונים נשמרים בדפדפן הזה בלבד. לחיבור כל העובדים — ראו README.</p>' : ''}
      </section>`;
  }
  // ב־claude.ai: מזהים את העובד לפי החשבון שלו ב־Claude — בפעם הראשונה רק בוחרים שם, ומאז זה נשמר
  function viewJoin() {
    const im = S.impl || {};
    return `
      <section class="auth">
        <div class="auth-logo">🛍️</div>
        <h2>${esc(APP())}</h2>
        <p class="muted">${im.isOwner ? 'ברוכים הבאים! את/ה בעל/ת האתר, ולכן תיכנס/י כ־dev — מוסיפים חנויות וקובעים מנהלים.' : 'כניסה ראשונה — כתבו את השם שלכם, ואז בחרו את החנות שלכם.'}</p>
        <form id="authForm" class="card form" novalidate>
          <label>שם מלא<input name="name" autocomplete="name" maxlength="40" required></label>
          <p class="err" id="authErr" role="alert">${im.canWrite === false ? 'אין לך הרשאת עריכה באתר. בקשו מבעל/ת האתר לשתף אתכם ברמת Contributor.' : ''}</p>
          <button class="btn primary" type="submit">כניסה</button>
        </form>
        <p class="note">החשבון נשמר לפי המשתמש שלך ב־Claude — בפעם הבאה, ומכל מכשיר, תיכנס/י ישר.</p>
      </section>`;
  }
  function mountLogin(root) {
    if (S.state.mode === 'claude') authTab = 'register';
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { authTab = b.dataset.tab; render(); }));
    $('#authForm', root).addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true; $('#authErr').textContent = '';
      try {
        if (authTab === 'register') await S.register(String(f.get('name') || ''), String(f.get('email') || ''), String(f.get('pass') || ''));
        else await S.login(String(f.get('email') || ''), String(f.get('pass') || ''));
        if (S.state.mode !== 'claude') authTab = 'login'; // בפעם הבאה (אחרי התנתקות) — מסך כניסה
        if (location.hash === '#login') location.hash = '#';
      } catch (err) {
        $('#authErr').textContent = err.message || 'משהו השתבש';
        btn.disabled = false;
      }
    });
  }

  // ------------------------------------------------------------------ דף הבית
  const SECTIONS = [
    { route: 'rooms', icon: '🚪', title: 'תאי מדידה', desc: () => { const o = S.state.rooms.filter((r) => r.occupied).length; return `${o} תפוסים מתוך ${S.state.rooms.length}`; } },
    { route: 'floor', icon: '🗺️', title: 'סידור רצפה', desc: () => { const mine = Object.keys(S.activePositions(S.state.floor[S.state.user.uid])); return mine.length ? 'אני: ' + mine.map(posName).join(', ') : 'לא שובצת עדיין'; } },
    { route: 'team', icon: '👥', title: 'צוות ותפקידים', desc: () => `${S.state.staff.length} עובדים` },
    { route: 'chat', icon: '💬', title: 'צ\'אט', desc: () => { const n = myChats().filter((c) => unread(c.key)).length; return n ? (n === 1 ? 'צ\'אט אחד עם הודעות חדשות' : `${n} צ'אטים עם הודעות חדשות`) : 'אין הודעות חדשות'; } },
  ];
  function viewHome() {
    const u = S.state.user;
    return `
      <h2 class="hello">שלום, ${esc(u.name)}</h2>
      <p class="muted"><span class="badge">${esc(roleName(u.role))}</span>&nbsp; מה עושים במשמרת היום?</p>
      <a class="store-switch" href="#stores">🏬 <b>${esc(storeName(S.state.storeId))}</b><small>${myStores().length > 1 || isDev() ? 'החלפת חנות ←' : 'החנות שלי'}</small></a>
      <div class="tiles">
        ${SECTIONS.map((s) => `<a class="tile" href="#${s.route}"><span class="tile-icon">${s.icon}</span><b>${s.title}</b><small>${esc(s.desc())}</small></a>`).join('')}
      </div>`;
  }

  // ------------------------------------------------------------------ תאי מדידה
  // טיימר: כמה זמן התא תפוס, בדיוק עד השנייה. אחרי 10 דקות מספר התא מהבהב.
  const LONG_STAY = 10 * 60 * 1000;
  const elapsed = (t) => Math.max(0, Date.now() - (t || Date.now()));
  function timer(t) {
    const sec = Math.floor(elapsed(t) / 1000);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = String(sec % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }
  const overdue = (r) => r.occupied && elapsed(r.occupiedAt) >= LONG_STAY;
  // מצב הפוך (לכל משתמש בנפרד, נשמר במכשיר): תא פנוי אדום, לחיצה מורידה את הצבע ומפעילה את הטיימר
  const flipKey = () => 'store-app:roomsFlip:' + ((S.state.user && S.state.user.uid) || '');
  const flipped = () => { try { return localStorage.getItem(flipKey()) === '1'; } catch (e) { return false; } };
  const roomColor = (r) => flipped() ? (r.occupied ? 'none' : 'busy') : (r.occupied ? 'busy' : esc(r.color || 'none'));
  function roomClass(r) { return `room c-${roomColor(r)}${overdue(r) ? ' overdue' : ''}`; }
  function roomInner(r) {
    return `<span class="room-num">${r.n}</span>
      ${r.label ? `<span class="room-label">${esc(r.label)}</span>` : ''}
      ${r.occupied ? `<span class="room-time" data-since="${Number(r.occupiedAt) || ''}" dir="ltr">${timer(r.occupiedAt)}</span>` : ''}
      ${r.note ? '<span class="room-dot" title="יש הערה">📝</span>' : ''}`;
  }
  function viewRooms() {
    const rooms = S.state.rooms;
    const occ = rooms.filter((r) => r.occupied).length;
    return `
      <div class="rooms-head">
        <div class="stats">
          <span class="stat free"><b>${rooms.length - occ}</b> פנויים</span>
          <span class="stat busy"><b>${occ}</b> תפוסים</span>
        </div>
        <div class="rooms-actions">
          <button class="btn ${flipped() ? 'on' : ''}" id="flipBtn" aria-pressed="${flipped()}" title="מחליף את מה שקורה בלחיצה קצרה — רק אצלך">🔄 ${flipped() ? 'מצב הפוך: פעיל' : 'מצב הפוך'}</button>
          ${can.roomCount() ? '<button class="btn" id="countBtn">⚙️ מספר תאים</button>' : ''}
        </div>
      </div>
      ${rooms.length ? `<div class="rooms" id="rooms">
        ${rooms.map((r) => `<button class="${roomClass(r)}" data-id="${esc(r.id)}" aria-label="תא ${r.n}${r.occupied ? ', תפוס' : ', פנוי'}">${roomInner(r)}</button>`).join('')}
      </div>` : '<p class="empty">אין עדיין תאים.</p>'}
      <p class="hint">${flipped()
        ? 'מצב הפוך: תא פנוי אדום · לחיצה קצרה — הצבע יורד והטיימר מתחיל, לחיצה נוספת — הצבע חוזר והטיימר נעצר'
        : 'לחיצה קצרה — סימון תפוס (אדום) / פנוי'} · לחיצה ארוכה — פרטי התא וצביעה · הטיימר מראה כמה זמן התא תפוס, ואחרי 10 דקות מספר התא מהבהב</p>
      ${syncNote()}`;
  }

  function syncNote() {
    const m = S.state.mode;
    if (m === 'local') return '<p class="sync off">⚠️ מצב מקומי — התאים נשמרים רק במכשיר הזה ולא מסונכרנים לשאר הצוות</p>';
    return `<p class="sync on">🟢 מסונכרן בזמן אמת — כל הצוות רואה את אותם תאים${isViewer() ? ' · צפייה בלבד' : ''}</p>`;
  }
  function toggleRoom(r) {
    if (isViewer()) { toast(viewerMsg); return; }
    const occupied = !r.occupied;
    if (navigator.vibrate) navigator.vibrate(15);
    run(() => S.updateRoom(r.id, { occupied, occupiedAt: occupied ? Date.now() : null }, occupied ? 'סימן/ה כתפוס' : 'סימן/ה כפנוי'));
  }

  function mountRooms(root) {
    const countBtn = $('#countBtn', root);
    if (countBtn) countBtn.addEventListener('click', openCountDialog);
    $('#flipBtn', root).addEventListener('click', () => {
      const on = !flipped();
      try { localStorage.setItem(flipKey(), on ? '1' : '0'); } catch (e) {}
      toast(on ? 'מצב הפוך הופעל — תא פנוי אדום, לחיצה מפעילה טיימר' : 'חזרה למצב הרגיל');
      lastKey = ''; render();
    });
  }

  // לחיצה קצרה / ארוכה — עם עכבר, מגע ומקלדת. מאזינים על המסמך כדי שעדכון בזמן אמת לא ישבור לחיצה.
  const LONG = 500;
  let press = null;
  const roomEl = (e) => (currentRoute() === 'rooms' && e.target.closest) ? e.target.closest('#rooms .room') : null;
  const cancelPress = () => { if (press) { clearTimeout(press.timer); press.el.classList.remove('pressing'); } press = null; };
  document.addEventListener('pointerdown', (e) => {
    const el = roomEl(e); if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cancelPress();
    const p = press = { id: el.dataset.id, x: e.clientX, y: e.clientY, long: false, el };
    el.classList.add('pressing');
    p.timer = setTimeout(() => {
      if (press !== p) return;
      p.long = true; p.el.classList.remove('pressing');
      if (navigator.vibrate) navigator.vibrate(30);
      openRoom(p.id);
    }, LONG);
  });
  document.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) cancelPress();
  });
  document.addEventListener('pointerup', () => {
    if (!press) return;
    const p = press; cancelPress();
    if (!p.long) { const r = S.state.rooms.find((x) => x.id === p.id); if (r) toggleRoom(r); }
  });
  document.addEventListener('pointercancel', cancelPress);
  document.addEventListener('contextmenu', (e) => { if (roomEl(e)) e.preventDefault(); });
  document.addEventListener('click', (e) => { // מקלדת: Enter/רווח = לחיצה קצרה
    if (e.detail !== 0) return;
    const el = roomEl(e); if (!el) return;
    const r = S.state.rooms.find((x) => x.id === el.dataset.id); if (r) toggleRoom(r);
  });
  document.addEventListener('keydown', (e) => { // מקלדת: i / Shift+Enter / מקש תפריט = לחיצה ארוכה
    const el = roomEl(e);
    if (el && (e.key === 'i' || e.key === 'ContextMenu' || (e.key === 'Enter' && e.shiftKey))) { e.preventDefault(); openRoom(el.dataset.id); }
  });

  function roomDialogHtml(r) {
    const log = (r.log || []).slice().reverse();
    return `
      <div class="modal-head">
        <span class="room mini c-${roomColor(r)}"><span class="room-num">${r.n}</span></span>
        <div><h3>תא ${r.n}${r.label ? ' · ' + esc(r.label) : ''}</h3>
        <small class="muted">${r.occupied ? `🔴 תפוס מאז ${fmtTime(r.occupiedAt)} · <b class="dlg-timer" data-since="${Number(r.occupiedAt) || ''}" dir="ltr">${timer(r.occupiedAt)}</b>` : '🟢 פנוי'}</small></div>
        <button class="icon-btn" data-close aria-label="סגירה">✕</button>
      </div>
      <dl class="info">
        <dt>מספר תא</dt><dd>${r.n}</dd>
        <dt>מצב</dt><dd>${r.occupied ? 'תפוס — יש אנשים בתא' : 'פנוי'}</dd>
        <dt>צבע</dt><dd>${COLOR_NAMES[r.color || 'none'] || '—'}</dd>
        <dt>עדכון אחרון</dt><dd>${fmtTime(r.updatedAt)}${r.updatedByName ? ' · ' + esc(r.updatedByName) : ''}</dd>
      </dl>
      <button class="btn ${r.occupied ? '' : 'danger'} wide" id="rToggle">${r.occupied ? '🟢 סימון כפנוי' : '🔴 סימון כתפוס'}</button>
      <h4>צבע התא</h4>
      <div class="swatches" role="radiogroup" aria-label="צבע">
        ${S.COLORS.map((c) => `<button class="swatch c-${c} ${(r.color || 'none') === c ? 'on' : ''}" data-color="${c}" role="radio" aria-checked="${(r.color || 'none') === c}" title="${COLOR_NAMES[c]}"><span>${COLOR_NAMES[c]}</span></button>`).join('')}
      </div>
      ${flipped() ? '<p class="note">את/ה במצב הפוך — אצלך תא פנוי אדום ותא עם טיימר בלי צבע, ולכן הצבע שבוחרים כאן לא מוצג אצלך.</p>'
        : r.occupied ? '<p class="note">הצבע יוצג אחרי שהתא יסומן כפנוי (בזמן שהוא תפוס הוא אדום).</p>' : ''}
      ${can.roomLabel() ? `<h4>שם / תיאור לתא</h4><div class="row"><input id="rLabel" maxlength="24" placeholder="למשל: נגיש, VIP" value="${esc(r.label || '')}"><button class="btn" id="rLabelSave">שמירה</button></div>` : ''}
      <h4>הערה</h4>
      <div class="row"><textarea id="rNote" rows="2" maxlength="200" placeholder="למשל: מראה סדוקה">${esc(r.note || '')}</textarea><button class="btn" id="rNoteSave">שמירה</button></div>
      <h4>היסטוריה</h4>
      ${log.length ? `<ul class="log">${log.map((l) => `<li><span>${esc(l.by)} ${esc(l.a)}</span><small>${fmtTime(l.t)}</small></li>`).join('')}</ul>` : '<p class="muted">אין עדיין פעולות.</p>'}`;
  }
  function openRoom(id) {
    if (isViewer()) { toast(viewerMsg); return; }
    const r = S.state.rooms.find((x) => x.id === id);
    if (!r) return;
    modalRoom = id;
    openModal(roomDialogHtml(r), mountRoomDialog);
  }
  function mountRoomDialog(root) {
    const r = () => S.state.rooms.find((x) => x.id === modalRoom);
    $('#rToggle', root).addEventListener('click', () => toggleRoom(r()));
    root.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => {
      const c = b.dataset.color;
      if (!S.COLORS.includes(c) || c === (r().color || 'none')) return;
      run(() => S.updateRoom(modalRoom, { color: c }, 'צבע/ה ב' + COLOR_NAMES[c]));
    }));
    $('#rNoteSave', root).addEventListener('click', () => run(() => S.updateRoom(modalRoom, { note: $('#rNote').value.trim() }, 'עדכן/ה הערה'), 'ההערה נשמרה'));
    const ls = $('#rLabelSave', root);
    if (ls) ls.addEventListener('click', () => run(() => S.updateRoom(modalRoom, { label: $('#rLabel').value.trim() }, 'שינה/תה את שם התא'), 'נשמר'));
  }
  function refreshRoomDialog() {
    if (!modalRoom) return;
    const r = S.state.rooms.find((x) => x.id === modalRoom);
    if (!r) { closeModal(); return; }
    // שומרים טקסט שהמשתמש באמצע להקליד
    const note = $('#rNote'), label = $('#rLabel');
    const keep = { note: note && note.value, label: label && label.value, focus: document.activeElement && document.activeElement.id };
    $('#modal .modal-card').innerHTML = roomDialogHtml(r);
    mountRoomDialog($('#modal'));
    if (keep.note != null && keep.note !== (r.note || '') && keep.focus === 'rNote') $('#rNote').value = keep.note;
    if (keep.label != null && $('#rLabel') && keep.focus === 'rLabel') $('#rLabel').value = keep.label;
    if (keep.focus && $('#' + keep.focus)) $('#' + keep.focus).focus();
  }

  function openCountDialog() {
    let n = S.state.rooms.length || 6;
    openModal(`
      <div class="modal-head"><h3>מספר תאי מדידה</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
      <div class="stepper">
        <button class="icon-btn big" id="cPlus" aria-label="הוספה">+</button>
        <input id="cVal" type="number" inputmode="numeric" min="1" max="${S.MAX_ROOMS}" value="${n}" aria-label="מספר תאים">
        <button class="icon-btn big" id="cMinus" aria-label="הורדה">−</button>
      </div>
      <p class="note" id="cWarn"></p>
      <button class="btn primary wide" id="cSave">שמירה</button>`, (root) => {
      const inp = $('#cVal', root);
      const clamp = (v) => Math.max(1, Math.min(S.MAX_ROOMS, Math.round(Number(v) || 1)));
      const warn = () => {
        const v = clamp(inp.value);
        const lost = S.state.rooms.filter((r) => r.n > v);
        $('#cWarn', root).textContent = lost.length ? `התאים ${lost.map((r) => r.n).join(', ')} יימחקו${lost.some((r) => r.occupied) ? ' (חלקם תפוסים!)' : ''}` : '';
      };
      $('#cPlus', root).addEventListener('click', () => { inp.value = clamp(+inp.value + 1); warn(); });
      $('#cMinus', root).addEventListener('click', () => { inp.value = clamp(+inp.value - 1); warn(); });
      inp.addEventListener('input', warn);
      $('#cSave', root).addEventListener('click', async () => {
        const v = clamp(inp.value);
        if (await run(() => S.setRoomCount(v), `עכשיו יש ${v} תאים`)) closeModal();
      });
    });
  }

  // ------------------------------------------------------------------ סידור רצפה
  const posName = (id) => (S.FLOOR_POSITIONS.find((p) => p.id === id) || { name: id }).name;
  const hhmm = (t) => new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  const until = (t) => 'עד ' + hhmm(t + S.FLOOR_TTL);
  const staffName = (uid) => (S.state.staff.find((s) => s.uid === uid) || {}).name || 'עובד/ת';
  // מי משובץ לכל תפקיד משמרת (רק שיבוצים מ־12 השעות האחרונות)
  function floorByPosition() {
    const map = {}; S.FLOOR_POSITIONS.forEach((p) => { map[p.id] = []; });
    S.state.staff.forEach((st) => {
      const act = S.activePositions(S.state.floor[st.uid]);
      Object.entries(act).forEach(([pid, t]) => { if (map[pid]) map[pid].push({ uid: st.uid, t }); });
    });
    Object.values(map).forEach((arr) => arr.sort((a, b) => staffName(a.uid).localeCompare(staffName(b.uid), 'he')));
    return map;
  }
  function viewFloor() {
    const me = S.state.user;
    const mine = S.activePositions(S.state.floor[me.uid]);
    const map = floorByPosition();
    const free = S.state.staff.filter((st) => !Object.keys(S.activePositions(S.state.floor[st.uid])).length);
    const lead = can.floor();
    return `
      <section class="card mine">
        <h3>המיקום שלי במשמרת</h3>
        ${Object.keys(mine).length
          ? `<div class="chips">${Object.entries(mine).map(([pid, t]) => `<span class="chip strong">${esc(posName(pid))} <small>${until(t)}</small></span>`).join('')}</div>`
          : '<p class="muted">לא שובצת עדיין במשמרת הזו.</p>'}
      </section>
      <p class="hint">${lead ? 'לחצו על תפקיד כדי לשבץ אליו עובדים. אפשר כמה עובדים בכל תפקיד וכמה תפקידים לכל עובד.' : 'רק אחמ"ש, סגן מנהל ומנהל חנות משבצים.'} כל שיבוץ מתאפס לבד אחרי 12 שעות.</p>
      <div class="positions">
        ${S.FLOOR_POSITIONS.map((p) => `
          <${lead ? 'button' : 'div'} class="pos ${map[p.id].length ? '' : 'empty-pos'}" data-pos="${p.id}">
            <span class="pos-head"><b>${esc(p.name)}</b><span class="count">${map[p.id].length}</span></span>
            <span class="chips">${map[p.id].length
              ? map[p.id].map((a) => `<span class="chip ${a.uid === me.uid ? 'me' : ''}">${esc(staffName(a.uid))}</span>`).join('')
              : '<span class="muted small">אין אף אחד</span>'}</span>
          </${lead ? 'button' : 'div'}>`).join('')}
      </div>
      <section class="card">
        <h3>לא משובצים (${free.length})</h3>
        ${free.length ? `<div class="chips">${free.map((st) => `<span class="chip">${esc(st.name)}</span>`).join('')}</div>` : '<p class="muted">כולם משובצים.</p>'}
      </section>
      ${lead ? '<button class="btn wide" id="floorReset">🔄 איפוס כל הסידור (משמרת חדשה)</button>' : ''}`;
  }
  let modalPos = null;
  function floorDialogHtml(pid) {
    const staff = S.state.staff.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
    return `
      <div class="modal-head"><div><h3>${esc(posName(pid))}</h3><small class="muted">סמנו מי עובד/ת בתפקיד הזה במשמרת</small></div>
        <button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
      <ul class="pick">
        ${staff.map((st) => {
          const act = S.activePositions(S.state.floor[st.uid]);
          const on = pid in act;
          const others = Object.keys(act).filter((k) => k !== pid).map(posName);
          return `<li><label><input type="checkbox" data-uid="${esc(st.uid)}" ${on ? 'checked' : ''}>
            <span class="grow"><b>${esc(st.name)}</b><small>${on ? until(act[pid]) : ''}${others.length ? (on ? ' · ' : '') + 'גם: ' + esc(others.join(', ')) : ''}</small></span></label></li>`;
        }).join('')}
      </ul>
      <button class="btn primary wide" data-close>סיום</button>`;
  }
  function openFloorPos(pid) { modalPos = pid; openModal(floorDialogHtml(pid), mountFloorDialog); }
  function mountFloorDialog(root) {
    root.querySelectorAll('input[data-uid]').forEach((cb) => cb.addEventListener('change', async () => {
      const uid = cb.dataset.uid;
      const act = Object.assign({}, S.activePositions(S.state.floor[uid]));
      if (cb.checked) act[modalPos] = Date.now(); else delete act[modalPos];
      cb.disabled = true;
      await run(() => S.setFloor(uid, act));
      cb.disabled = false;
    }));
  }
  function refreshFloorDialog() {
    if (!modalPos || $('#modalWrap').hidden) return;
    const y = $('#modal .modal-card').scrollTop;
    $('#modal .modal-card').innerHTML = floorDialogHtml(modalPos);
    mountFloorDialog($('#modal'));
    $('#modal .modal-card').scrollTop = y;
  }
  function mountFloor(root) {
    if (!can.floor()) return;
    root.querySelectorAll('[data-pos]').forEach((b) => b.addEventListener('click', () => openFloorPos(b.dataset.pos)));
    const reset = $('#floorReset', root);
    if (reset) reset.addEventListener('click', () => openModal(`
      <div class="modal-head"><h3>לאפס את כל הסידור?</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
      <p>כל העובדים יוסרו מכל התפקידים. (גם בלי זה, כל שיבוץ מתאפס לבד אחרי 12 שעות.)</p>
      <div class="row end"><button class="btn" data-close>ביטול</button><button class="btn danger" id="doReset">איפוס</button></div>`, (m) => {
      $('#doReset', m).addEventListener('click', async () => {
        const uids = S.state.staff.map((st) => st.uid).filter((uid) => Object.keys(S.activePositions(S.state.floor[uid])).length);
        let ok = true;
        for (const uid of uids) ok = (await run(() => S.setFloor(uid, {}))) && ok;
        if (ok) toast('הסידור אופס');
        closeModal();
      });
    }));
  }

  // ------------------------------------------------------------------ צוות ותפקידים
  function viewTeam() {
    const me = S.state.user;
    if (!S.state.staff.length) return '<p class="empty">אין עדיין עובדים בחנות הזו.</p>' + (isDev() ? '<p class="note">את המנהל קובעים ב<a href="#admin">ניהול חנויות</a>.</p>' : '');
    const staff = S.state.staff.slice().sort((a, b) => (a.uid === me.uid ? -1 : b.uid === me.uid ? 1 : (a.name || '').localeCompare(b.name || '', 'he')));
    return `
      <section class="card">
        <h3>עובדים</h3>
        ${can.assignRoles() ? '<p class="muted small">כמנהל/ת חנות אפשר לקבוע את התפקיד של כל עובד. עובד חדש בסניף מקבל אוטומטית "מוכרן". את העובדים משבץ לסניף ה־dev.</p>' : '<p class="muted small">רק מנהל החנות יכול לשנות תפקידים.</p>'}
        <ul class="staff">
          ${staff.map((s) => `
            <li>
              <span class="avatar">${esc((s.name || '?').trim().charAt(0))}</span>
              <div class="grow"><b>${esc(s.name)}${s.uid === me.uid ? ' (אני)' : ''}</b><small dir="ltr">${esc(s.email)}</small></div>
              ${can.assignRoles()
                ? `<select data-uid="${esc(s.uid)}" aria-label="תפקיד של ${esc(s.name)}">${S.state.roles.map((r) => `<option value="${esc(r.id)}" ${effRole(s.role) === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
                   ${isDev() && s.uid !== me.uid ? `<button class="icon-btn" data-remove="${esc(s.uid)}" aria-label="הסרת ${esc(s.name)}" title="הסרה מהצוות">🗑️</button>` : ''}`
                : `<span class="badge">${esc(roleName(s.role))}</span>`}
            </li>`).join('')}
        </ul>
      </section>
      <section class="card">
        <h3>תפקידים</h3>
        <ul class="roles">
          ${S.state.roles.map((r) => `<li><span>${esc(r.name)}</span><small class="muted">${S.state.staff.filter((s) => effRole(s.role) === r.id).length} עובדים</small>
            ${!r.builtin && can.editRoles() ? `<button class="icon-btn" data-delrole="${esc(r.id)}" aria-label="מחיקת התפקיד ${esc(r.name)}">🗑️</button>` : ''}</li>`).join('')}
        </ul>
        ${can.editRoles() ? `
          <form id="roleForm" class="row">
            <input id="roleName" maxlength="24" placeholder="שם תפקיד חדש, למשל: קופאי" required>
            <button class="btn primary">הוספה</button>
          </form>` : '<p class="muted small">רק מנהל וסגן מנהל יכולים להוסיף תפקידים.</p>'}
      </section>`;
  }
  function mountTeam(root) {
    root.querySelectorAll('select[data-uid]').forEach((sel) => sel.addEventListener('change', async () => {
      const uid = sel.dataset.uid, newRole = sel.value;
      const managers = S.state.staff.filter((s) => s.role === 'manager');
      if (!isDev() && uid === S.state.user.uid && newRole !== 'manager' && managers.length <= 1) {
        toast('אי אפשר — את/ה המנהל/ת היחיד/ה. קודם מנו מנהל נוסף.'); sel.value = 'manager'; return;
      }
      const name = (S.state.staff.find((s) => s.uid === uid) || {}).name;
      await run(() => S.setRole(uid, newRole), `${name}: ${roleName(newRole)}`);
    }));
    root.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => {
      const s = S.state.staff.find((x) => x.uid === b.dataset.remove);
      openModal(`<div class="modal-head"><h3>הסרת ${esc(s.name)}?</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
        <p>העובד/ת יוסר/ו מהסניף ולא תהיה לו/ה גישה אליו (אפשר לשבץ שוב ב"כל העובדים").</p>
        <div class="row end"><button class="btn" data-close>ביטול</button><button class="btn danger" id="doRemove">הסרה</button></div>`, (m) => {
        $('#doRemove', m).addEventListener('click', async () => { if (await run(() => S.removeStaff(s.uid), 'הוסר')) closeModal(); });
      });
    }));
    const form = $('#roleForm', root);
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#roleName').value.trim();
      if (!name) return;
      if (S.state.roles.some((r) => r.name === name)) { toast('כבר יש תפקיד בשם הזה'); return; }
      const custom = S.state.roles.filter((r) => !r.builtin).map(({ id, name: n }) => ({ id, name: n }));
      custom.push({ id: 'r_' + Date.now().toString(36), name });
      await run(() => S.saveRoles(custom), `התפקיד "${name}" נוסף`);
    });
    root.querySelectorAll('[data-delrole]').forEach((b) => b.addEventListener('click', () => {
      const r = S.state.roles.find((x) => x.id === b.dataset.delrole);
      const n = S.state.staff.filter((s) => s.role === r.id).length;
      openModal(`<div class="modal-head"><h3>מחיקת התפקיד "${esc(r.name)}"?</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
        <p>${n ? `${n} עובדים בתפקיד הזה יוצגו כ"מוכרן".` : 'אין עובדים בתפקיד הזה.'}</p>
        <div class="row end"><button class="btn" data-close>ביטול</button><button class="btn danger" id="doDel">מחיקה</button></div>`, (m) => {
        $('#doDel', m).addEventListener('click', async () => {
          const custom = S.state.roles.filter((x) => !x.builtin && x.id !== r.id).map(({ id, name }) => ({ id, name }));
          if (await run(() => S.saveRoles(custom), 'התפקיד נמחק')) closeModal();
        });
      });
    }));
  }

  // ------------------------------------------------------------------ חנויות
  const rolesOf = (st) => S.BUILTIN_ROLES.concat((st && st.roles) || []);
  const myStores = () => S.state.stores.filter((st) => S.state.memberOf[st.id]);
  function viewStores() {
    const st = S.state;
    const u = st.user;
    const list = (u.isDev || u.viewer) ? st.stores : myStores();
    if (!list.length && !u.isDev) return `
      <section class="card waiting">
        <div class="auth-logo">⏳</div>
        <h3>ממתין/ה לשיבוץ</h3>
        <p class="muted">עוד לא קיבלת גישה לאף סניף. ה־dev צריך לשבץ אותך לסניף — ואז הוא יופיע כאן מיד, בלי לרענן.</p>
      </section>`;
    return `
      <p class="muted">${u.isDev ? 'כ־dev אפשר להיכנס לכל חנות.' : u.viewer ? 'בחרו חנות לצפייה.' : 'הסניפים שיש לך גישה אליהם:'}</p>
      ${list.length ? `<ul class="stores">
        ${list.map((s) => {
          const mem = st.memberOf[s.id];
          const open = u.isDev || u.viewer || mem;
          const cur = st.storeId === s.id;
          return `<li class="store-row ${cur ? 'on' : ''}">
            <span class="tile-icon">🏬</span>
            <div class="grow"><b>${esc(s.name)}</b><small>${mem ? esc(roleNameIn(rolesOf(s), mem.role)) : u.isDev ? 'dev' : 'לא בצוות'}${cur ? ' · החנות הנוכחית' : ''}</small></div>
            ${open ? `<button class="btn ${cur ? '' : 'primary'}" data-open="${esc(s.id)}">${cur ? 'פתיחה' : 'כניסה'}</button>` : ''}
          </li>`;
        }).join('')}
      </ul>` : '<p class="empty">אין עדיין חנויות.</p>'}
      ${u.isDev ? '<a class="btn wide" href="#admin">🛠️ ניהול חנויות — הוספה וקביעת מנהלים</a><a class="btn wide" href="#people">🧑‍🤝‍🧑 כל העובדים — שיבוץ לסניפים</a>' : ''}`;
  }
  function mountStores(root) {
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
      try { S.selectStore(b.dataset.open); location.hash = '#'; } catch (e) { toast(e.message); }
    }));
  }

  // ------------------------------------------------------------------ ניהול חנויות (dev)
  function viewAdmin() {
    const st = S.state;
    const users = st.users.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
    return `
      <section class="card">
        <h3>הוספת חנות</h3>
        <form id="newStore" class="row"><input id="newStoreName" maxlength="40" placeholder="שם החנות, למשל: סניף דיזנגוף" required><button class="btn primary">הוספה</button></form>
        <p class="muted small">חנות חדשה נפתחת עם ${6} תאי מדידה, בלי עובדים. אחר כך קובעים לה מנהל.</p>
      </section>
      ${st.stores.map((s) => {
        const staff = st.storeStaff[s.id] || [];
        const managers = staff.filter((x) => x.role === 'manager');
        return `<section class="card admin-store">
          <div class="row between"><h3>🏬 ${esc(s.name)}</h3>
            <span class="row"><button class="icon-btn" data-rename="${esc(s.id)}" aria-label="שינוי שם ${esc(s.name)}" title="שינוי שם">✏️</button>
            <button class="icon-btn" data-delstore="${esc(s.id)}" aria-label="מחיקת ${esc(s.name)}" title="מחיקה">🗑️</button></span></div>
          <p class="muted small">${staff.length} עובדים · ${s.roomCount || 0} תאים</p>
          <h4>מנהל/י החנות</h4>
          ${managers.length ? `<div class="chips">${managers.map((m) => `<span class="chip strong">${esc(m.name || 'ללא שם')}
            <button class="chip-x" data-demote="${esc(s.id)}|${esc(m.id)}" aria-label="הסרת ${esc(m.name)} מניהול" title="הורדה למוכרן">✕</button></span>`).join('')}</div>`
            : '<p class="muted">אין עדיין מנהל.</p>'}
          <div class="row"><select data-mgr="${esc(s.id)}" aria-label="בחירת מנהל ל${esc(s.name)}">
            <option value="">בחירת משתמש…</option>
            ${users.filter((x) => !managers.some((m) => m.id === x.uid)).map((x) => `<option value="${esc(x.uid)}">${esc(x.name || 'ללא שם')}${x.email ? ' · ' + esc(x.email) : ''}</option>`).join('')}
          </select><button class="btn" data-setmgr="${esc(s.id)}">קביעה כמנהל</button></div>
          <button class="btn wide" data-open="${esc(s.id)}">כניסה לחנות</button>
        </section>`;
      }).join('') || '<p class="empty">אין עדיין חנויות.</p>'}
      <p class="note">ברשימה מופיעים כל מי שנרשם לאתר. מי שעוד לא נרשם — צריך קודם להירשם, ואז אפשר לקבוע אותו כמנהל. לשיבוץ כל העובדים לסניפים: <a href="#people">כל העובדים</a>.</p>`;
  }
  function mountAdmin(root) {
    $('#newStore', root).addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#newStoreName').value.trim();
      if (!name) return;
      if (S.state.stores.some((s) => s.name === name)) { toast('כבר יש חנות בשם הזה'); return; }
      $('#newStoreName').value = '';
      $('#newStoreName').blur();
      await run(() => S.createStore(name), `החנות "${name}" נוספה`);
    });
    root.querySelectorAll('[data-setmgr]').forEach((b) => b.addEventListener('click', async () => {
      const sid = b.dataset.setmgr;
      const sel = root.querySelector(`select[data-mgr="${CSS.escape(sid)}"]`);
      const uid = sel.value;
      if (!uid) { toast('בחרו משתמש מהרשימה'); return; }
      const u = S.state.users.find((x) => x.uid === uid) || {};
      sel.blur();
      await run(() => S.setStoreRole(sid, uid, 'manager'), `${u.name || 'המשתמש'} מנהל/ת עכשיו את ${storeName(sid)}`);
    }));
    root.querySelectorAll('[data-demote]').forEach((b) => b.addEventListener('click', () => {
      const [sid, uid] = b.dataset.demote.split('|');
      const m = (S.state.storeStaff[sid] || []).find((x) => x.id === uid) || {};
      run(() => S.setStoreRole(sid, uid, S.DEFAULT_ROLE), `${m.name || 'העובד/ת'} כבר לא מנהל/ת (עכשיו מוכרן)`);
    }));
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => { S.selectStore(b.dataset.open); location.hash = '#'; }));
    root.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', () => {
      const s = storeOf(b.dataset.rename);
      openModal(`<div class="modal-head"><h3>שינוי שם החנות</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
        <form id="renForm" class="row"><input id="renName" maxlength="40" value="${esc(s.name)}" required aria-label="שם החנות"><button class="btn primary">שמירה</button></form>`, (m) => {
        $('#renForm', m).addEventListener('submit', async (e) => {
          e.preventDefault();
          const v = $('#renName', m).value.trim();
          if (v && await run(() => S.renameStore(s.id, v), 'השם עודכן')) closeModal();
        });
      });
    }));
    root.querySelectorAll('[data-delstore]').forEach((b) => b.addEventListener('click', () => {
      const s = storeOf(b.dataset.delstore);
      openModal(`<div class="modal-head"><h3>למחוק את "${esc(s.name)}"?</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
        <p>כל הנתונים של החנות יימחקו: הצוות, תאי המדידה וסידור הרצפה. אי אפשר לבטל.</p>
        <label class="form">כדי לאשר, כתבו את שם החנות<input id="delConfirm" autocomplete="off"></label>
        <div class="row end"><button class="btn" data-close>ביטול</button><button class="btn danger" id="doDelStore">מחיקה</button></div>`, (m) => {
        $('#doDelStore', m).addEventListener('click', async () => {
          if ($('#delConfirm', m).value.trim() !== s.name) { toast('השם לא תואם'); return; }
          if (await run(() => S.deleteStore(s.id), 'החנות נמחקה')) closeModal();
        });
      });
    }));
  }

  // ------------------------------------------------------------------ כל העובדים (dev): מי רשום, ולאיזה סניפים יש לו גישה
  let peopleFilter = '';
  const openPeople = new Set(); // לאיזה עובדים הרשימה הנפתחת פתוחה (נשאר פתוח גם כשהנתונים מתעדכנים)
  function viewPeople() {
    const st = S.state;
    const me = st.user;
    const access = (uid) => st.stores.filter((s) => (st.storeStaff[s.id] || []).some((x) => x.id === uid));
    const q = peopleFilter.trim().toLowerCase();
    const people = st.users.filter((u) => u.uid !== me.uid)
      .filter((u) => !q || (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))
      .sort((a, b) => (access(a.uid).length ? 1 : 0) - (access(b.uid).length ? 1 : 0) || (a.name || '').localeCompare(b.name || '', 'he'));
    const waiting = st.users.filter((u) => u.uid !== me.uid && !access(u.uid).length).length;
    return `
      <p class="muted">כל מי שנרשם לאתר. פותחים את הרשימה של כל עובד/ת ומסמנים איפה הוא/היא עובד/ת ובאיזה תפקיד. מי שלא משובץ לאף סניף — לא יכול לעשות כלום באתר.</p>
      <div class="stats"><span class="stat free"><b>${st.users.filter((u) => u.uid !== me.uid).length}</b> רשומים</span><span class="stat busy"><b>${waiting}</b> ממתינים לשיבוץ</span></div>
      <input id="peopleQ" class="search" type="search" placeholder="חיפוש לפי שם או מייל" value="${esc(peopleFilter)}" aria-label="חיפוש עובד">
      ${!st.stores.length ? '<p class="note">קודם צריך להוסיף סניף ב<a href="#admin">ניהול חנויות</a>.</p>' : ''}
      ${people.length ? people.map((u) => {
        const acc = access(u.uid);
        return `<section class="card person ${acc.length ? '' : 'pending'}">
          <div class="who"><span class="avatar">${esc((u.name || '?').trim().charAt(0))}</span>
            <div class="grow"><b>${esc(u.name || 'ללא שם')}</b><small dir="ltr">${esc(u.email || '')}</small></div>
            ${acc.length ? `<span class="badge">${acc.length === 1 ? 'סניף אחד' : acc.length + ' סניפים'}</span>` : '<span class="badge warn">ממתין לשיבוץ</span>'}
            <button class="icon-btn" data-deluser="${esc(u.uid)}" aria-label="מחיקת ${esc(u.name)} מהמערכת" title="מחיקה מהמערכת">🗑️</button></div>
          <div class="dd ${openPeople.has(u.uid) ? 'open' : ''}">
            <button class="dd-btn" data-dd="${esc(u.uid)}" aria-expanded="${openPeople.has(u.uid)}" aria-controls="dd-${esc(u.uid)}">
              <span class="grow">${acc.length ? esc(acc.map((s) => s.name).join(', ')) : 'בחרו סניפים…'}</span><span class="dd-arrow">▾</span>
            </button>
            ${openPeople.has(u.uid) ? `<ul class="access dd-list" id="dd-${esc(u.uid)}">
              ${st.stores.map((s) => {
                const m = (st.storeStaff[s.id] || []).find((x) => x.id === u.uid);
                return `<li><label><input type="checkbox" data-acc="${esc(s.id)}|${esc(u.uid)}" ${m ? 'checked' : ''}><span>${esc(s.name)}</span></label>
                  ${m ? `<select data-accrole="${esc(s.id)}|${esc(u.uid)}" aria-label="תפקיד של ${esc(u.name)} ב${esc(s.name)}">${rolesOf(s).map((r) => `<option value="${esc(r.id)}" ${(rolesOf(s).some((x) => x.id === m.role) ? m.role : S.DEFAULT_ROLE) === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>` : ''}</li>`;
              }).join('') || '<li class="muted">אין עדיין סניפים.</li>'}
            </ul>` : ''}
          </div>
        </section>`;
      }).join('') : `<p class="empty">${q ? 'לא נמצאו עובדים.' : (st.removedUsers || []).length ? 'אין עובדים פעילים.' : 'עוד אף אחד לא נרשם לאתר.'}</p>`}
      ${(st.removedUsers || []).length ? `<section class="card">
        <h3>הוסרו מהמערכת (${st.removedUsers.length})</h3>
        <p class="muted small">אין להם גישה לשום דבר. אם יתחברו — יראו שהחשבון הוסר.</p>
        <ul class="staff">${st.removedUsers.slice().sort((a, b) => (b.removedAt || 0) - (a.removedAt || 0)).map((u) => `<li>
          <span class="avatar">${esc((u.name || '?').trim().charAt(0))}</span>
          <div class="grow"><b>${esc(u.name || 'ללא שם')}</b><small dir="ltr">${esc(u.email || '')}</small></div>
          <button class="btn" data-restore="${esc(u.uid)}">שחזור</button></li>`).join('')}</ul>
      </section>` : ''}`;
  }
  function mountPeople(root) {
    root.querySelectorAll('[data-deluser]').forEach((b) => b.addEventListener('click', () => {
      const u = S.state.users.find((x) => x.uid === b.dataset.deluser);
      if (!u) return;
      const n = S.state.stores.filter((s) => (S.state.storeStaff[s.id] || []).some((x) => x.id === u.uid)).length;
      openModal(`<div class="modal-head"><h3>למחוק את ${esc(u.name || 'המשתמש')} מהמערכת?</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
        <p>${n ? `${esc(u.name)} יוסר/ו מ${n === 1 ? 'הסניף' : n + ' הסניפים'} ומסידור הרצפה, ` : ''}ולא תהיה לו/ה גישה לשום דבר באתר. אם יתחבר/ו שוב — יראו שהחשבון הוסר.</p>
        <p class="muted small">אפשר לשחזר אחר כך (בתחתית הדף). כדי למחוק גם את חשבון ההתחברות עצמו: Firebase Console → Authentication.</p>
        <div class="row end"><button class="btn" data-close>ביטול</button><button class="btn danger" id="doDelUser">מחיקה</button></div>`, (m) => {
        $('#doDelUser', m).addEventListener('click', async (e) => {
          e.target.disabled = true;
          if (await run(() => S.removeUser(u.uid), `${u.name || 'המשתמש'} נמחק/ה מהמערכת`)) { openPeople.delete(u.uid); closeModal(); } else e.target.disabled = false;
        });
      });
    }));
    root.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => {
      const u = (S.state.removedUsers || []).find((x) => x.uid === b.dataset.restore) || {};
      b.disabled = true;
      if (!(await run(() => S.restoreUser(b.dataset.restore), `${u.name || 'המשתמש'} שוחזר/ה — עכשיו ממתין/ה לשיבוץ`))) b.disabled = false;
    }));
    root.querySelectorAll('[data-dd]').forEach((b) => b.addEventListener('click', () => {
      const uid = b.dataset.dd;
      if (openPeople.has(uid)) openPeople.delete(uid); else openPeople.add(uid);
      lastKey = ''; render();
      const nb = document.querySelector(`[data-dd="${CSS.escape(uid)}"]`); if (nb) nb.focus();
    }));
    const qi = $('#peopleQ', root);
    qi.addEventListener('input', () => { peopleFilter = qi.value; const pos = qi.selectionStart; lastKey = ''; render(); const n = $('#peopleQ'); n.focus(); n.setSelectionRange(pos, pos); });
    root.querySelectorAll('[data-acc]').forEach((cb) => cb.addEventListener('change', async () => {
      const [sid, uid] = cb.dataset.acc.split('|');
      const u = S.state.users.find((x) => x.uid === uid) || {};
      cb.disabled = true;
      const ok = await run(() => S.setAccess(sid, uid, cb.checked), `${u.name || 'העובד/ת'}: ${cb.checked ? 'קיבל/ה גישה ל' : 'הוסר/ה מ'}${storeName(sid)}`);
      if (!ok) cb.checked = !cb.checked;
      cb.disabled = false;
    }));
    root.querySelectorAll('[data-accrole]').forEach((sel) => sel.addEventListener('change', async () => {
      const [sid, uid] = sel.dataset.accrole.split('|');
      const u = S.state.users.find((x) => x.uid === uid) || {};
      sel.blur();
      await run(() => S.setStoreRole(sid, uid, sel.value), `${u.name || 'העובד/ת'} ב${storeName(sid)}: ${roleNameIn(rolesOf(storeOf(sid)), sel.value)}`);
    }));
  }

  // ------------------------------------------------------------------ צ'אט
  // צ'אט הסניף (כל הצוות), צ'אטים שהמנהל יוצר לעובדים או לתפקידים מסוימים, וצ'אט מנהלים וסגנים מכל הסניפים
  const chatParam = () => { const m = location.hash.match(/[?&]c=([^&]+)/); return m ? decodeURIComponent(m[1]) : ''; };
  const chatHref = (key) => '#chat?c=' + encodeURIComponent(key);
  const store_ = (() => { try { localStorage.setItem('__c', '1'); localStorage.removeItem('__c'); return localStorage; } catch (e) { const m = {}; return { getItem: (k) => m[k] || null, setItem: (k, v) => { m[k] = String(v); } }; } })();
  const readKey = (key) => 'store-app:read:' + S.state.user.uid + ':' + (key === 'leaders' ? 'leaders' : S.state.storeId + ':' + key);
  const metaOf = (key) => (key === 'leaders' ? S.state.leaderMeta : S.state.chatMeta[key.replace(/^store:/, '')]) || {};
  function unread(key) {
    const m = metaOf(key);
    if (!m.lastAt || m.lastBy === S.state.user.uid) return false;
    return m.lastAt > Number(store_.getItem(readKey(key)) || 0);
  }
  const markRead = (key, t) => { if (t && t > Number(store_.getItem(readKey(key)) || 0)) store_.setItem(readKey(key), String(t)); };
  function chatWho(c) {
    const roles = (c.roles || []).map((id) => roleName(id));
    const ppl = (c.members || []).length;
    return [roles.join(', '), ppl ? (ppl === 1 ? 'עובד/ת אחד/ת' : ppl + ' עובדים') : ''].filter(Boolean).join(' · ');
  }
  function myChats() {
    const st = S.state, u = st.user, out = [];
    if (!u) return out;
    if (st.storeId) {
      out.push({ key: 'store:all', icon: '💬', name: 'צ\'אט הסניף', sub: 'כל הצוות של ' + storeName(st.storeId) });
      st.chats.forEach((c) => {
        if (mgr() || (c.members || []).includes(u.uid) || (c.roles || []).includes(u.role)) out.push({ key: 'store:' + c.id, icon: '👥', name: c.name, sub: chatWho(c), def: c });
      });
    }
    if (st.leaderReady) out.push({ key: 'leaders', icon: '👔', name: 'מנהלים וסגנים', sub: 'כל הסניפים · סגני מנהל ומעלה' });
    return out;
  }
  const chatTitle = () => { const k = chatParam(); const c = k && myChats().find((x) => x.key === k); return c ? c.name : 'צ\'אט'; };
  const shortTime = (t) => {
    const d = new Date(t), now = new Date();
    return d.toDateString() === now.toDateString() ? hhmm(t) : d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' }) + ' ' + hhmm(t);
  };

  function viewChat() {
    const key = chatParam();
    if (key) return viewThread(key);
    const list = myChats();
    return `
      ${mgr() && S.state.storeId ? '<button class="btn primary wide" id="newChat">➕ צ\'אט חדש — לעובדים או לתפקידים מסוימים</button>' : ''}
      ${list.length ? `<ul class="chats">${list.map((c) => {
        const m = metaOf(c.key), un = unread(c.key);
        return `<li><a class="chat-row ${un ? 'unread' : ''}" href="${chatHref(c.key)}">
          <span class="tile-icon">${c.icon}</span>
          <div class="grow"><b>${esc(c.name)}</b>
            <small>${m.lastAt ? esc((m.lastName ? m.lastName + ': ' : '') + (m.lastText || '')) : esc(c.sub)}</small></div>
          <span class="chat-side">${m.lastAt ? `<small>${shortTime(m.lastAt)}</small>` : ''}${un ? '<span class="dot" aria-label="הודעות חדשות"></span>' : ''}</span>
        </a></li>`;
      }).join('')}</ul>` : '<p class="empty">אין צ\'אטים. בחרו סניף כדי לראות את הצ\'אטים שלו.</p>'}`;
  }
  function viewThread(key) {
    const c = myChats().find((x) => x.key === key);
    if (!c) return '<p class="empty">אין לך גישה לצ\'אט הזה.</p><a class="btn wide" href="#chat">לכל הצ\'אטים</a>';
    return `
      <div class="chat-head"><span class="tile-icon">${c.icon}</span><div class="grow"><small class="muted">${esc(c.sub)}</small></div>
        ${c.def && mgr() ? '<button class="icon-btn" id="editChat" aria-label="עריכת הצ\'אט" title="עריכת הצ\'אט">⚙️</button>' : ''}</div>
      <div id="msgs" class="msgs" aria-live="polite"></div>
      ${isViewer() ? `<p class="note">${viewerMsg}</p>` : `<form id="chatForm" class="chat-form">
        <textarea id="chatText" rows="1" maxlength="1000" placeholder="כתבו הודעה…" aria-label="הודעה"></textarea>
        <button class="btn primary" type="submit" aria-label="שליחה">שליחה</button>
      </form>`}`;
  }
  function msgsHtml() {
    const ch = S.state.chat, me = S.state.user;
    if (!ch || !ch.loaded) return '<p class="empty">טוען…</p>';
    if (ch.error) return `<p class="empty">${esc(ch.error)}</p>`;
    if (!ch.msgs.length) return '<p class="empty">עוד אין הודעות. כתבו את הראשונה 👋</p>';
    let day = '';
    return ch.msgs.map((m) => {
      const d = new Date(m.t).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
      const sep = d !== day ? `<div class="day">${esc(d)}</div>` : '';
      day = d;
      const mine = m.uid === me.uid;
      return `${sep}<div class="msg ${mine ? 'me' : ''}">
        ${mine ? '' : `<b>${esc(m.name || 'עובד/ת')}${m.store ? ` <small>· ${esc(m.store)}</small>` : ''}</b>`}
        <p>${esc(m.text)}</p><small>${hhmm(m.t)}</small></div>`;
    }).join('');
  }
  function refreshThread(first) {
    const box = $('#msgs'); const ch = S.state.chat;
    if (!box || !ch) return;
    const se = document.scrollingElement;
    const nearBottom = first || se.scrollHeight - se.scrollTop - window.innerHeight < 120;
    const sig = ch.loaded + '|' + (ch.error || '') + '|' + ch.msgs.length + '|' + (ch.msgs.length ? ch.msgs[ch.msgs.length - 1].t : 0);
    if (box.dataset.sig !== sig) { box.innerHTML = msgsHtml(); box.dataset.sig = sig; if (nearBottom) window.scrollTo(0, se.scrollHeight); }
    if (ch.msgs.length && !document.hidden) markRead(ch.key, ch.msgs[ch.msgs.length - 1].t);
  }
  function mountChat(root) {
    const nb = $('#newChat', root);
    if (nb) nb.addEventListener('click', () => openChatDialog(null));
    const key = chatParam();
    if (!key) return;
    const eb = $('#editChat', root);
    if (eb) eb.addEventListener('click', () => { const c = myChats().find((x) => x.key === key); if (c && c.def) openChatDialog(c.def); });
    refreshThread(true);
    const form = $('#chatForm', root);
    if (!form) return;
    const ta = $('#chatText', root);
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (!text) return;
      const btn = form.querySelector('button'); btn.disabled = true;
      ta.value = ''; grow();
      if (!(await run(() => S.sendMessage(key, text)))) ta.value = text;
      btn.disabled = false; ta.focus();
      window.scrollTo(0, document.scrollingElement.scrollHeight);
    });
  }
  function openChatDialog(def) {
    const st = S.state, me = st.user;
    const staff = st.staff.filter((x) => x.uid !== me.uid).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
    const mem = new Set((def && def.members) || []), rls = new Set((def && def.roles) || []);
    openModal(`
      <div class="modal-head"><h3>${def ? 'עריכת צ\'אט' : 'צ\'אט חדש'}</h3><button class="icon-btn" data-close aria-label="סגירה">✕</button></div>
      <form id="chatDef" class="form">
        <label>שם הצ'אט<input id="cdName" maxlength="40" required value="${esc((def && def.name) || '')}" placeholder="למשל: צוות קופות"></label>
        <h4>תפקידים</h4>
        <p class="muted small">כל מי שבתפקיד הזה בסניף יראה את הצ'אט — גם עובדים שיקבלו את התפקיד בהמשך.</p>
        <ul class="access">${st.roles.map((r) => `<li><label><input type="checkbox" name="role" value="${esc(r.id)}" ${rls.has(r.id) ? 'checked' : ''}><span>${esc(r.name)}</span></label><small class="muted">${st.staff.filter((x) => effRole(x.role) === r.id).length}</small></li>`).join('')}</ul>
        <h4>עובדים מסוימים</h4>
        <ul class="access">${staff.map((x) => `<li><label><input type="checkbox" name="member" value="${esc(x.uid)}" ${mem.has(x.uid) ? 'checked' : ''}><span>${esc(x.name)}</span></label><small class="muted">${esc(roleName(x.role))}</small></li>`).join('') || '<li class="muted">אין עוד עובדים בסניף.</li>'}</ul>
        <p class="muted small">מנהל/ת החנות רואה את כל הצ'אטים של הסניף.</p>
        <p class="err" id="cdErr" role="alert"></p>
        <button class="btn primary wide" type="submit">${def ? 'שמירה' : 'יצירת הצ\'אט'}</button>
        ${def ? '<button class="btn danger wide" type="button" id="cdDel">מחיקת הצ\'אט</button>' : ''}
      </form>`, (m) => {
      $('#chatDef', m).addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const body = { name: String(f.get('cdName') || $('#cdName', m).value), roles: f.getAll('role').map(String), members: f.getAll('member').map(String) };
        try {
          const id = await S.saveChat(def ? def.id : null, body);
          closeModal(); toast(def ? 'הצ\'אט עודכן' : 'הצ\'אט נוצר');
          location.hash = chatHref('store:' + id);
        } catch (err) { $('#cdErr', m).textContent = err.message; }
      });
      const del = $('#cdDel', m);
      if (del) del.addEventListener('click', () => {
        if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.textContent = 'בטוח? כל ההודעות יימחקו — לחצו שוב'; return; }
        run(() => S.deleteChat(def.id), 'הצ\'אט נמחק').then((ok) => { if (ok) { closeModal(); location.hash = '#chat'; } });
      });
    });
  }

  // ------------------------------------------------------------------ חשבון
  function viewAccount() {
    const u = S.state.user;
    return `
      <section class="card">
        <div class="who big"><span class="avatar">${esc((u.name || '?').trim().charAt(0))}</span><div><b>${esc(u.name)}</b><small dir="ltr">${esc(u.email)}</small></div></div>
        ${u.isDev ? '<p>התפקיד שלי: <span class="badge">dev</span> — מוסיף/ה חנויות וקובע/ת מנהלים</p>' : ''}
        ${u.viewer ? '' : `<h4>החנויות שלי</h4>${myStores().length
          ? `<ul class="roles">${myStores().map((st) => `<li><span>${esc(st.name)}</span><span class="badge">${esc(roleNameIn(rolesOf(st), S.state.memberOf[st.id].role))}</span></li>`).join('')}</ul>`
          : '<p class="muted">עדיין לא הצטרפת לאף חנות.</p>'}`}
        ${u.viewer ? `<p class="note">${viewerMsg}.</p>` : `<form id="nameForm" class="row"><input id="myName" value="${esc(u.name)}" maxlength="40" aria-label="השם שלי" required><button class="btn">שינוי שם</button></form>`}
      </section>
      ${S.state.mode === 'claude' ? '' : '<button class="btn wide" id="accLogout">🚪 התנתקות / החלפת משתמש</button>'}
      <p class="note">${S.state.mode === 'local' ? 'מצב מקומי — הנתונים נשמרים בדפדפן הזה בלבד.' : S.state.mode === 'claude' ? 'מחובר/ת דרך החשבון שלך ב־Claude — המשתמש והשינויים שלך נשמרים בשרת ומשותפים לכל הצוות.' : 'מחובר/ת לשרת — הנתונים משותפים לכל הצוות.'}</p>`;
  }
  function mountAccount(root) {
    if ($('#nameForm', root)) $('#nameForm', root).addEventListener('submit', (e) => { e.preventDefault(); const v = $('#myName').value.trim(); if (v) run(() => S.updateName(v), 'השם עודכן'); });
    if ($('#accLogout', root)) $('#accLogout', root).addEventListener('click', async () => { await run(() => S.logout(), 'התנתקת'); location.hash = '#'; });
  }

  // ------------------------------------------------------------------ ניתוב ורינדור
  // inStore: דפים של החנות הנבחרת — בלי חנות נבחרת מראים את רשימת החנויות
  const ROUTES = {
    '': { title: () => storeName(S.state.storeId), view: viewHome, inStore: true },
    rooms: { title: () => 'תאי מדידה', view: viewRooms, mount: mountRooms, inStore: true },
    floor: { title: () => 'סידור רצפה', view: viewFloor, mount: mountFloor, inStore: true },
    team: { title: () => 'צוות ותפקידים', view: viewTeam, mount: mountTeam, inStore: true },
    stores: { title: () => 'חנויות', view: viewStores, mount: mountStores },
    admin: { title: () => 'ניהול חנויות', view: viewAdmin, mount: mountAdmin, dev: true },
    people: { title: () => 'כל העובדים', view: viewPeople, mount: mountPeople, dev: true },
    chat: { title: () => chatTitle(), view: viewChat, mount: mountChat },
    account: { title: () => 'החשבון שלי', view: viewAccount, mount: mountAccount },
  };
  const currentRoute = () => (location.hash.replace(/^#\/?/, '').split('?')[0]);

  let lastKey = '';
  function render() {
    const st = S.state;
    renderDrawer();
    const view = $('#view');
    document.body.classList.toggle('logged-out', !st.user);
    if (!st.ready) { view.innerHTML = '<p class="empty">טוען…</p>'; return; }
    if (st.loadError) {
      if (lastKey !== 'err|' + st.loadError) {
        view.innerHTML = `<section class="card"><p>⚠️ ${esc(st.loadError)}</p>
          <div class="row"><button class="btn primary" id="errReload">רענון</button>${st.mode === 'claude' ? '' : '<button class="btn" id="errOut">התנתקות</button>'}</div></section>`;
        $('#errReload').addEventListener('click', () => location.reload());
        if ($('#errOut')) $('#errOut').addEventListener('click', async () => { await run(() => S.logout()); location.reload(); });
        lastKey = 'err|' + st.loadError;
      }
      return;
    }
    let route = currentRoute();
    // בלי משתמש מחובר — מסך ההתחברות (בפעם הראשונה וגם אחרי התנתקות). אחרי שמתחברים, ההתחברות נמצאת רק בתפריט.
    if (!st.user) {
      $('#pageTitle').textContent = APP();
      const key = 'login|' + authTab + '|' + st.mode + '|' + (st.notice || '');
      if (key !== lastKey || !$('#authForm')) { view.innerHTML = viewLogin(); mountLogin(view); lastKey = key; }
      closeModal();
      return;
    }
    if (route === 'login') { location.replace('#'); route = ''; }
    if (!ROUTES[route] || (ROUTES[route].dev && !isDev())) route = '';
    let r = ROUTES[route];
    let shown = route;
    if (r.inStore && !st.storeId) { r = ROUTES.stores; shown = 'stores'; }
    $('#pageTitle').textContent = r.title();
    $('#backBtn').hidden = !route || (!st.storeId && shown !== 'chat');
    // צ'אט פתוח: מאזינים להודעות רק של הצ'אט שעל המסך
    const ck = shown === 'chat' ? chatParam() : '';
    if (ck && myChats().some((c) => c.key === ck)) S.openChat(ck); else S.closeChat();
    // לא מרנדרים מחדש תוך כדי הקלדה בשדה בדף
    const active = document.activeElement;
    const key = 'r|' + shown + '|' + (st.storeId || '') + '|' + ck;
    // בתוך צ'אט: אחרי הפעם הראשונה מעדכנים רק את ההודעות (כדי לא למחוק את מה שמקלידים)
    if (ck && lastKey === key && $('#msgs')) { refreshThread(false); $('#pageTitle').textContent = r.title(); return; }
    const typing = active && view.contains(active) && (/^(TEXTAREA|SELECT)$/.test(active.tagName) || (active.tagName === 'INPUT' && !/^(checkbox|radio)$/.test(active.type))) && lastKey === key;
    if (!typing) {
      view.innerHTML = r.view();
      if (r.mount) r.mount(view);
      lastKey = key;
    }
    document.querySelectorAll('.drawer a[href]').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + shown));
    refreshRoomDialog();
    refreshFloorDialog();
  }

  $('#backBtn').addEventListener('click', () => { location.hash = (currentRoute() === 'chat' && chatParam()) ? '#chat' : '#'; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && currentRoute() === 'chat' && chatParam()) refreshThread(false); });
  window.addEventListener('hashchange', () => { closeModal(); if (S.state.user) lastKey = ''; render(); window.scrollTo(0, 0); });
  S.subscribe(render);
  // סידור הרצפה: כל דקה, כדי ששיבוצים של יותר מ־12 שעות ייעלמו גם בלי רענון
  setInterval(() => { if (currentRoute() === 'floor' && S.state.user && $('#modalWrap').hidden) { lastKey = ''; render(); } }, 60000);
  // טיימרים של תאי המדידה: כל שנייה, בלי לרנדר מחדש את הדף
  setInterval(() => {
    if (currentRoute() !== 'rooms' || !S.state.user) return;
    document.querySelectorAll('[data-since]').forEach((el) => { const t = Number(el.dataset.since); if (t) el.textContent = timer(t); });
    document.querySelectorAll('#rooms .room').forEach((el) => {
      const r = S.state.rooms.find((x) => x.id === el.dataset.id);
      el.classList.toggle('overdue', !!(r && overdue(r)));
    });
  }, 500);
  render();
  S.start();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
