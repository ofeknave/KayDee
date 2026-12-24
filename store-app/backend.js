/* שכבת הנתונים — כמה חנויות, ובכל חנות: צוות ותפקידים, תאי מדידה וסידור רצפה.
   אותה לוגיקה בשלושה מצבים, דרך "מתאם" של קריאה/כתיבה:
   - Firebase (Auth + Firestore) — באתר עצמו (GitHub Pages). ההרשאות נאכפות ב־firestore.rules.
   - claude.ai — מסד הנתונים של ה־Artifact; כל אחד מזוהה לפי החשבון שלו ב־Claude.
   - מקומי (localStorage) — לניסיון בלבד.

   מבנה:
     users/{uid}                  — שם ומייל של כל משתמש
     stores/{sid}                 — חנות: שם, מספר תאים, תפקידים נוספים
     stores/{sid}/staff/{uid}     — עובד בחנות ותפקידו
     stores/{sid}/rooms/{n}       — תא מדידה
     stores/{sid}/floor/{uid}     — סידור רצפה
   תפקיד dev (לפי המייל ב־config.js; בתוך claude.ai — בעל/ת ה־Artifact) הוא הכי גבוה:
   מוסיף חנויות, קובע מנהלים בכל חנות ויכול הכל בכל חנות. */
(function () {
  'use strict';

  const BUILTIN_ROLES = [
    { id: 'seller', name: 'מוכרן', builtin: true },
    { id: 'shift', name: 'אחמ"ש', builtin: true },
    { id: 'vm', name: 'VM', builtin: true },
    { id: 'deputy', name: 'סגן מנהל', builtin: true },
    { id: 'manager', name: 'מנהל חנות', builtin: true },
  ];
  const DEFAULT_ROLE = 'seller';
  const COLORS = ['none', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'teal', 'gray'];
  const DEFAULT_ROOMS = 6;
  const MAX_ROOMS = 60;
  const LOG_MAX = 20;
  const FLOOR_POSITIONS = [
    { id: 'disp_w', name: 'פיזורי נשים' },
    { id: 'disp_m', name: 'פיזורי גברים' },
    { id: 'rooms', name: 'תאים' },
    { id: 'reset_w', name: 'איפוס נשים' },
    { id: 'reset_m', name: 'איפוס גברים' },
    { id: 'reports', name: 'דוחות' },
    { id: 'unload', name: 'פריקה' },
    { id: 'registers', name: 'קופות' },
  ];
  const FLOOR_TTL = 12 * 60 * 60 * 1000;
  const DEV_EMAILS = (window.DEV_EMAILS || []).map((e) => String(e).trim().toLowerCase());

  function activePositions(entry, now = Date.now()) {
    const out = {};
    Object.entries((entry && entry.positions) || {}).forEach(([k, t]) => { if (typeof t === 'number' && now - t < FLOOR_TTL) out[k] = t; });
    return out;
  }
  const mergeRoles = (custom) => BUILTIN_ROLES.concat((custom || []).filter((r) => r && r.id && !BUILTIN_ROLES.some((b) => b.id === r.id)));
  const newRoom = (n) => ({ n, label: '', occupied: false, occupiedAt: null, color: 'none', note: '', log: [], updatedAt: Date.now(), updatedBy: '', updatedByName: '' });
  const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const LS = (() => {
    try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch (e) {
      const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
    }
  })();

  const listeners = new Set();
  const state = {
    ready: false, mode: 'local', user: null, needsName: false, loadError: '', notice: '',
    stores: [], storeId: null, storeStaff: {}, memberOf: {}, users: [], removedUsers: [],
    chats: [], chatMeta: {}, leaderMeta: {}, leaderReady: false, chat: null,
    config: {}, staff: [], roles: BUILTIN_ROLES.slice(), rooms: [], floor: {},
  };
  const emit = () => listeners.forEach((fn) => fn(state));

  const ERRORS = {
    'auth/invalid-credential': 'המייל או הסיסמה שגויים', 'auth/wrong-password': 'המייל או הסיסמה שגויים', 'auth/user-not-found': 'המייל או הסיסמה שגויים',
    'auth/email-already-in-use': 'כבר יש משתמש עם המייל הזה', 'auth/invalid-email': 'כתובת המייל לא תקינה',
    'auth/weak-password': 'הסיסמה צריכה להכיל לפחות 6 תווים', 'auth/too-many-requests': 'יותר מדי ניסיונות — נסו שוב בעוד כמה דקות',
    'auth/network-request-failed': 'אין חיבור לאינטרנט',
    'auth/configuration-not-found': 'ההתחברות עוד לא הופעלה ב־Firebase (Authentication → Get started)',
    'auth/operation-not-allowed': 'התחברות עם מייל וסיסמה לא מופעלת ב־Firebase (Authentication → Sign-in method → Email/Password)',
    'permission-denied': 'אין לך הרשאה לפעולה הזו (אם הכללים ב־Firebase לא עודכנו — עדכנו אותם)',
    invalid_argument: 'אין לך הרשאת עריכה — בקשו מבעל/ת האתר לשתף אתכם כ־Contributor',
    quota_exceeded: 'נגמר המקום במסד הנתונים',
  };
  const toErr = (e) => (e instanceof Error && !e.code ? e : new Error(ERRORS[e && e.code] || 'משהו השתבש — בדקו את החיבור ונסו שוב'));
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.error(e); throw toErr(e); } };

  // ------------------------------------------------------------------ מתאמים
  // watchDoc(path, cb(data|null, meta), onErr), watchCol(path, cb([{id,...}], meta), onErr),
  // get(path) → {data, fromCache}, getCol(path) → {docs, fromCache}, set, update, del
  function LocalAdapter() {
    const KEY = 'store-app:docs';
    const load = () => { try { return JSON.parse(LS.getItem(KEY)) || {}; } catch (e) { return {}; } };
    let docs = load();
    const watchers = new Set();
    const meta = { fromCache: false };
    const segs = (p) => p.split('/').length;
    const clone = (d) => JSON.parse(JSON.stringify(d));
    const colOf = (path) => Object.keys(docs).filter((k) => k.startsWith(path + '/') && segs(k) === segs(path) + 1).sort()
      .map((k) => Object.assign({ id: k.split('/').pop() }, clone(docs[k])));
    const docOf = (path) => (path in docs ? clone(docs[path]) : null);
    const notify = () => setTimeout(() => watchers.forEach((w) => w()), 0);
    const save = () => { LS.setItem(KEY, JSON.stringify(docs)); notify(); };
    window.addEventListener('storage', (e) => { if (e.key === KEY) { docs = load(); notify(); } });
    const watch = (fn) => { watchers.add(fn); setTimeout(() => watchers.has(fn) && fn(), 0); return () => watchers.delete(fn); };
    return {
      watchDoc: (path, cb) => watch(() => cb(docOf(path), meta)),
      watchCol: (path, cb) => watch(() => cb(colOf(path), meta)),
      watchLatest: (path, n, cb) => watch(() => cb(colOf(path).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-n), meta)),
      get: async (path) => ({ data: docOf(path), fromCache: false }),
      getCol: async (path) => ({ docs: colOf(path), fromCache: false }),
      set: async (path, data) => { docs[path] = clone(data); save(); },
      update: async (path, data) => { if (!(path in docs)) throw new Error('המסמך לא קיים'); docs[path] = Object.assign({}, docs[path], clone(data)); save(); },
      del: async (path) => { delete docs[path]; save(); },
    };
  }
  function FirebaseAdapter(fs, db) {
    const ref = (p) => fs.doc(db, p);
    const rows = (qs) => qs.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    return {
      watchDoc: (path, cb, err) => fs.onSnapshot(ref(path), (s) => cb(s.exists() ? s.data() : null, s.metadata), err || console.error),
      watchCol: (path, cb, err) => fs.onSnapshot(fs.collection(db, path), (qs) => cb(rows(qs), qs.metadata), err || console.error),
      watchLatest: (path, n, cb, err) => fs.onSnapshot(fs.query(fs.collection(db, path), fs.orderBy('t', 'desc'), fs.limit(n)),
        (qs) => cb(rows(qs).reverse(), qs.metadata), err || console.error),
      get: async (path) => { const s = await fs.getDoc(ref(path)); return { data: s.exists() ? s.data() : null, fromCache: s.metadata.fromCache }; },
      getCol: async (path) => { const qs = await fs.getDocs(fs.collection(db, path)); return { docs: rows(qs), fromCache: qs.metadata.fromCache }; },
      set: (path, data) => fs.setDoc(ref(path), data),
      update: (path, data) => fs.updateDoc(ref(path), data),
      del: (path) => fs.deleteDoc(ref(path)),
    };
  }
  function ClaudeAdapter(db) {
    const plain = (d) => JSON.parse(JSON.stringify(d || {}));
    const rows = (qs) => qs.docs.map((d) => Object.assign({ id: d.id }, plain(d.data())));
    return {
      watchDoc: (path, cb, err) => db.doc(path).onSnapshot((s) => cb(s.exists ? plain(s.data()) : null, s.metadata), err || console.error),
      watchCol: (path, cb, err) => db.collection(path).onSnapshot((qs) => cb(rows(qs), qs.metadata), err || console.error),
      watchLatest: (path, n, cb, err) => {
        const c = db.collection(path);
        const q = typeof c.orderBy === 'function' ? c.orderBy('t', 'desc').limit(n) : c;
        return q.onSnapshot((qs) => cb(rows(qs).sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-n), qs.metadata), err || console.error);
      },
      get: async (path) => { const s = await db.doc(path).get(); return { data: s.exists ? plain(s.data()) : null, fromCache: !!(s.metadata && s.metadata.fromCache) }; },
      getCol: async (path) => { const qs = await db.collection(path).get(); return { docs: rows(qs), fromCache: !!(qs.metadata && qs.metadata.fromCache) }; },
      set: (path, data) => db.doc(path).set(data),
      update: (path, data) => db.doc(path).update(data),
      del: (path) => db.doc(path).delete(),
    };
  }

  // ------------------------------------------------------------------ הלוגיקה המשותפת
  function Core(A) {
    let me = null;           // { uid, email, isDev, canWrite, fallbackName }
    let profileTried = false;
    // אין הרשאה לקרוא — כמעט תמיד כי הכללים ב־Firebase לא עודכנו. מראים הודעה ברורה במקום לחזור בשקט למסך הכניסה.
    const denied = (e) => {
      console.error(e);
      if (e && e.code === 'permission-denied') {
        state.loadError = 'השרת לא מאשר לקרוא את הנתונים. כנראה שהכללים ב־Firebase לא עודכנו: Firestore Database → Rules → מדביקים את הכללים החדשים → Publish.';
        state.ready = true; emit();
        return true;
      }
      return false;
    };
    let profile = null, profileLoaded = false, storesLoaded = false, migrated = false;
    const base = [];         // מנויים שחיים כל זמן החיבור
    const storeSubs = [];    // מנויים של החנות הנבחרת
    const memberSubs = {};   // לכל חנות: מסמך העובד שלי (ל־dev — כל הצוות)
    const memberLoaded = {};
    let loadTimer = null;
    const off = (arr) => { arr.splice(0).forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); };
    const sp = (sid, rest) => 'stores/' + sid + (rest ? '/' + rest : '');
    const selKey = () => 'store-app:store:' + (me ? me.uid : '');

    function reset() {
      off(base); off(storeSubs);
      Object.keys(memberSubs).forEach((k) => { try { memberSubs[k](); } catch (e) { /* ignore */ } delete memberSubs[k]; delete memberLoaded[k]; });
      clearTimeout(loadTimer);
      profile = null; profileLoaded = storesLoaded = false; profileTried = false;
      Object.assign(state, { ready: false, user: null, needsName: false, loadError: '', stores: [], storeId: null, storeStaff: {}, memberOf: {}, users: [], removedUsers: [], chats: [], chatMeta: {}, leaderMeta: {}, leaderReady: false, chat: null, config: {}, staff: [], roles: BUILTIN_ROLES.slice(), rooms: [], floor: {} });
      closeChat(); stopLeader(); leaderDocSid = null;
    }
    const membersReady = () => state.stores.every((s) => memberLoaded[s.id]);
    const canOpen = (sid) => me && (me.isDev || me.canWrite === false || !!state.memberOf[sid]);

    function compute() {
      if (!me) { state.user = null; return; }
      if (!profileLoaded || !storesLoaded || !membersReady()) return;
      const sid = state.storeId;
      const member = sid ? state.memberOf[sid] : null;
      if (!profile && me.canWrite === false) {
        state.user = { uid: me.uid, name: 'צופה', email: '', role: '__viewer', viewer: true, isDev: false };
        state.needsName = false;
      } else if (profile && profile.removed) {
        // ה־dev מחק את המשתמש מהמערכת — אין גישה לשום דבר
        state.user = null; state.needsName = false;
        state.loadError = 'החשבון שלך הוסר מהמערכת. אם זו טעות — פנו ל־dev.';
        state.ready = true;
        return;
      } else if (!profile && me.fallbackName) {
        // באתר עצמו (Firebase/מקומי): אם חסר פרופיל — יוצרים אותו לבד, במקום לחזור למסך הכניסה
        if (!profileTried) {
          profileTried = true;
          A.set('users/' + me.uid, { name: me.fallbackName, email: me.email || '', createdAt: Date.now() })
            .catch((e) => { if (!denied(e)) { state.loadError = 'לא הצלחנו לשמור את המשתמש. רעננו ונסו שוב.'; state.ready = true; emit(); } });
        }
        return;
      } else if (!profile) {
        state.user = null; state.needsName = true;
      } else {
        state.needsName = false;
        state.user = {
          uid: me.uid, name: profile.name || '', email: profile.email || me.email || '', isDev: !!me.isDev, viewer: false,
          role: me.isDev ? 'dev' : member ? (member.role || DEFAULT_ROLE) : null,
        };
      }
      clearTimeout(loadTimer);
      state.loadError = '';
      state.ready = true;
    }
    // מחיקת משתמש מהמערכת (רק dev): מוציאים אותו מכל הסניפים ומסמנים את החשבון כמוסר.
    // (את חשבון ההתחברות עצמו אפשר למחוק רק ב־Firebase Console → Authentication.)
    async function removeUser(uid) {
      if (uid === me.uid) throw new Error('אי אפשר למחוק את עצמך');
      await A.del('leaders/' + uid).catch(() => {});
      for (const s of state.stores) {
        if (!(state.storeStaff[s.id] || []).some((x) => x.id === uid)) continue;
        await A.del(sp(s.id, 'staff/' + uid));
        await A.del(sp(s.id, 'floor/' + uid)).catch(() => {});
      }
      const u = state.users.find((x) => x.uid === uid) || {};
      await A.set('users/' + uid, { name: u.name || 'משתמש', email: u.email || '', createdAt: u.createdAt || Date.now(), removed: true, removedAt: Date.now(), removedBy: me.uid });
    }
    async function restoreUser(uid) {
      const u = state.removedUsers.find((x) => x.uid === uid) || {};
      await A.set('users/' + uid, { name: u.name || 'משתמש', email: u.email || '', createdAt: u.createdAt || Date.now() });
    }
    const publish = () => { compute(); syncLeader(); emit(); };

    function autoSelect() {
      if (!storesLoaded || !membersReady()) return;
      const ids = state.stores.map((s) => s.id);
      if (state.storeId && ids.includes(state.storeId) && canOpen(state.storeId)) return;
      const saved = LS.getItem(selKey());
      if (saved && ids.includes(saved) && canOpen(saved)) { selectStore(saved); return; }
      const mine = ids.filter((sid) => state.memberOf[sid]);
      if (mine.length === 1) selectStore(mine[0]);
      else if (ids.length === 1 && canOpen(ids[0])) selectStore(ids[0]);
      else if (state.storeId) selectStore(null);
    }

    function syncMembers() {
      const ids = state.stores.map((s) => s.id);
      Object.keys(memberSubs).forEach((sid) => {
        if (ids.includes(sid)) return;
        memberSubs[sid](); delete memberSubs[sid]; delete memberLoaded[sid]; delete state.memberOf[sid]; delete state.storeStaff[sid];
      });
      ids.forEach((sid) => {
        if (memberSubs[sid]) return;
        const got = (mine) => {
          if (mine) state.memberOf[sid] = mine; else delete state.memberOf[sid];
          memberLoaded[sid] = true;
          autoSelect(); publish();
        };
        if (me.isDev) {
          memberSubs[sid] = A.watchCol(sp(sid, 'staff'), (list) => { state.storeStaff[sid] = list; got(list.find((x) => x.id === me.uid)); },
            () => { memberLoaded[sid] = true; publish(); });
        } else if (me.canWrite === false) {
          memberSubs[sid] = () => {}; memberLoaded[sid] = true;
        } else {
          memberSubs[sid] = A.watchDoc(sp(sid, 'staff/' + me.uid), (d) => got(d), () => got(null));
        }
      });
    }

    // ---------------- צ'אט
    // צ'אט הסניף: stores/{sid}/chats/all/messages — כל צוות הסניף.
    // צ'אטים שהמנהל יוצר: stores/{sid}/chats/{cid} = { name, members: [uid], roles: [roleId] }.
    // צ'אט המנהלים: chats/leaders/messages — מנהלים וסגני מנהל מכל הסניפים, ו־dev.
    // הודעה אחרונה (לסימון הודעות שלא נקראו): stores/{sid}/chatMeta/{cid}, chats/leaders
    const LEADER_ROLES = ['manager', 'deputy'];
    const CHAT_HISTORY = 200;
    let chatSub = null, leaderSub = null, leaderDocSid = null, leaderWriting = false, leaderRetry = 0;
    function closeChat() { if (chatSub) { try { chatSub(); } catch (e) { /* ignore */ } } chatSub = null; state.chat = null; }
    function stopLeader() { if (leaderSub) { try { leaderSub(); } catch (e) { /* ignore */ } } leaderSub = null; state.leaderReady = false; state.leaderMeta = {}; }
    const chatPaths = (key) => {
      if (key === 'leaders') return { msgs: 'chats/leaders/messages', meta: 'chats/leaders' };
      const sid = state.storeId, cid = key.replace(/^store:/, '');
      return { msgs: sp(sid, 'chats/' + cid + '/messages'), meta: sp(sid, 'chatMeta/' + cid) };
    };
    function openChat(key) {
      if (state.chat && state.chat.key === key && state.chat.sid === state.storeId) return;
      closeChat();
      if (!key || (key !== 'leaders' && !state.storeId)) return;
      state.chat = { key, sid: state.storeId, msgs: [], loaded: false };
      const mine = state.chat;
      chatSub = A.watchLatest(chatPaths(key).msgs, CHAT_HISTORY, (list) => {
        if (state.chat !== mine) return;
        mine.msgs = list; mine.loaded = true; mine.error = ''; emit();
      }, (e) => { console.error(e); if (state.chat === mine) { mine.loaded = true; mine.error = 'אין לך גישה לצ\'אט הזה'; emit(); } });
    }
    // מנהל/סגן בסניף כלשהו? רושמים את זה ב־leaders/{uid}, כדי שהשרת יוכל לבדוק גישה לצ'אט המנהלים
    function syncLeader() {
      if (!me || !state.user || state.user.viewer) { if (leaderSub) stopLeader(); return; }
      const sids = Object.keys(state.memberOf).filter((k) => LEADER_ROLES.includes(state.memberOf[k].role));
      const ok = me.isDev || (sids.length && sids.includes(leaderDocSid));
      if (!me.isDev && sids.length && !sids.includes(leaderDocSid) && !leaderWriting) {
        leaderWriting = true;
        A.set('leaders/' + me.uid, { sid: sids[0], updatedAt: Date.now() })
          .then(() => { leaderDocSid = sids[0]; })
          .catch((e) => console.error(e))
          .finally(() => { leaderWriting = false; publish(); });
      }
      if (ok && !leaderSub) {
        state.leaderReady = true;
        leaderSub = A.watchDoc('chats/leaders', (d) => { state.leaderMeta = d || {}; emit(); }, (e) => {
          // השרת עוד לא אישר — מנסים שוב בעוד רגע
          console.warn(e); stopLeader(); leaderRetry = Math.min(leaderRetry + 1, 6);
          setTimeout(() => { if (me) publish(); }, 1500 * leaderRetry);
        });
      } else if (!ok && leaderSub) {
        stopLeader();
        if (state.chat && state.chat.key === 'leaders') closeChat();
      }
    }

    function selectStore(sid) {
      off(storeSubs);
      if (state.chat && state.chat.key !== 'leaders') closeChat();
      Object.assign(state, { storeId: sid || null, config: {}, staff: [], roles: BUILTIN_ROLES.slice(), rooms: [], floor: {}, chats: [], chatMeta: {} });
      if (me) { if (sid) LS.setItem(selKey(), sid); else LS.removeItem(selKey()); }
      if (sid) {
        storeSubs.push(A.watchDoc(sp(sid), (d) => { state.config = d || {}; state.roles = mergeRoles(state.config.roles); publish(); }));
        storeSubs.push(A.watchCol(sp(sid, 'staff'), (list) => { state.staff = list.map((x) => Object.assign({ uid: x.id }, x)); publish(); }));
        storeSubs.push(A.watchCol(sp(sid, 'rooms'), (list) => { state.rooms = list.sort((a, b) => a.n - b.n); emit(); }));
        storeSubs.push(A.watchCol(sp(sid, 'floor'), (list) => { state.floor = {}; list.forEach((x) => { state.floor[x.id] = x; }); emit(); }));
        storeSubs.push(A.watchCol(sp(sid, 'chats'), (list) => { state.chats = list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); emit(); }, (e) => console.error(e)));
        storeSubs.push(A.watchCol(sp(sid, 'chatMeta'), (list) => { state.chatMeta = {}; list.forEach((x) => { state.chatMeta[x.id] = x; }); emit(); }, (e) => console.error(e)));
      }
      publish();
    }

    // העברת הנתונים מהגרסה הקודמת (חנות אחת) לחנות הראשונה — פעם אחת, על ידי ה־dev. הנתונים הישנים נשארים במקומם.
    async function migrateLegacy() {
      if (migrated || !me.isDev) return;
      migrated = true;
      const st = await A.getCol('stores');
      if (st.fromCache || st.docs.length) return;
      const legacy = await A.get('config/store').catch(() => ({ data: null, fromCache: true }));
      if (legacy.fromCache || !legacy.data) return;
      const sid = 'main', L = legacy.data;
      for (const coll of ['staff', 'rooms', 'floor']) {
        const c = await A.getCol(coll).catch(() => ({ docs: [] }));
        for (const d of c.docs) {
          const body = Object.assign({}, d); delete body.id;
          await A.set(sp(sid, coll + '/' + d.id), body);
          if (coll === 'staff') {
            const u = await A.get('users/' + d.id).catch(() => ({ data: {} }));
            if (!u.data) await A.set('users/' + d.id, { name: body.name || '', email: body.email || '', createdAt: body.createdAt || Date.now() });
          }
        }
      }
      // מסמך החנות אחרון — כך שהחנות מופיעה רק כשהכל כבר הועתק
      await A.set(sp(sid), { name: window.STORE_NAME || 'החנות שלי', roomCount: L.roomCount || DEFAULT_ROOMS, roles: L.roles || [], createdAt: Date.now(), createdBy: me.uid, migrated: true });
    }

    const who = () => ({ uid: me.uid, name: (state.user && state.user.name) || '' });
    const roomPatch = (room, patch, action) => {
      const w = who();
      const log = ((room && room.log) || []).concat(action ? [{ t: Date.now(), by: w.name, a: action }] : []).slice(-LOG_MAX);
      return Object.assign({}, patch, { log, updatedAt: Date.now(), updatedBy: w.uid, updatedByName: w.name });
    };
    const need = () => { if (!state.storeId) throw new Error('לא נבחרה חנות'); return state.storeId; };

    return {
      signedIn(info) {
        reset();
        me = info;
        loadTimer = setTimeout(() => { if (me && !state.ready) { state.loadError = 'הנתונים עוד לא נטענו — בדקו את החיבור לאינטרנט.'; state.ready = true; emit(); } }, 12000);
        base.push(A.watchDoc('users/' + me.uid, (d) => { profile = d; profileLoaded = true; publish(); }, (e) => { if (!denied(e)) { profileLoaded = true; publish(); } }));
        base.push(A.watchCol('stores', (list, meta) => {
          state.stores = list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          storesLoaded = true;
          syncMembers(); autoSelect(); publish();
          if (me.isDev && !list.length && !(meta && meta.fromCache)) migrateLegacy().catch((e) => console.error(e));
        }, (e) => { if (!denied(e)) { storesLoaded = true; publish(); } }));
        if (!me.isDev && me.canWrite !== false) base.push(A.watchDoc('leaders/' + me.uid, (d, meta) => {
          if (meta && meta.hasPendingWrites) return; // מחכים שהשרת ישמור, אחרת הוא עוד לא יאשר את צ'אט המנהלים
          leaderDocSid = d && d.sid; publish();
        }, () => {}));
        if (me.isDev) base.push(A.watchCol('users', (list) => {
          const all = list.map((u) => Object.assign({ uid: u.id }, u));
          state.users = all.filter((u) => !u.removed);
          state.removedUsers = all.filter((u) => u.removed);
          emit();
        }));
      },
      signedOut() { reset(); me = null; state.ready = true; emit(); },
      selectStore(sid) { if (sid && !canOpen(sid)) throw new Error('אין לך גישה לחנות הזו'); selectStore(sid); },
      saveProfile: wrap((name, email) => A.set('users/' + me.uid, { name: String(name).trim(), email: email || me.email || '', createdAt: Date.now() })),
      updateName: wrap(async (name) => {
        name = name.trim();
        await A.update('users/' + me.uid, { name });
        for (const sid of Object.keys(state.memberOf)) await A.update(sp(sid, 'staff/' + me.uid), { name });
      }),
      // ---- צ'אט
      openChat, closeChat,
      sendMessage: wrap(async (key, text) => {
        text = String(text || '').trim().slice(0, 1000);
        if (!text) return;
        const p = chatPaths(key);
        const t = Date.now();
        const name = (state.user && state.user.name) || '';
        const msg = { text, uid: me.uid, name, t };
        if (key === 'leaders') msg.store = state.storeId ? ((state.stores.find((x) => x.id === state.storeId) || {}).name || '') : (me.isDev ? 'dev' : '');
        await A.set(p.msgs + '/' + t.toString(36) + rid(6), msg);
        await A.set(p.meta, { lastAt: t, lastText: text.slice(0, 80), lastName: name, lastBy: me.uid }).catch((e) => console.error(e));
      }),
      saveChat: wrap(async (cid, def) => {
        const sid = need();
        const name = String(def.name || '').trim().slice(0, 40);
        if (!name) throw new Error('צריך לתת שם לצ\'אט');
        if (!(def.members || []).length && !(def.roles || []).length) throw new Error('בחרו לפחות עובד/ת אחד/ת או תפקיד');
        const old = cid && state.chats.find((c) => c.id === cid);
        const id = cid || 'c' + rid(10);
        await A.set(sp(sid, 'chats/' + id), { name, members: def.members || [], roles: def.roles || [], createdBy: old ? old.createdBy : me.uid, createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now() });
        return id;
      }),
      deleteChat: wrap(async (cid) => {
        const sid = need();
        if (state.chat && state.chat.key === 'store:' + cid) closeChat();
        const m = await A.getCol(sp(sid, 'chats/' + cid + '/messages')).catch(() => ({ docs: [] }));
        for (const d of m.docs) await A.del(sp(sid, 'chats/' + cid + '/messages/' + d.id));
        await A.del(sp(sid, 'chatMeta/' + cid)).catch(() => {});
        await A.del(sp(sid, 'chats/' + cid));
      }),
      // ---- dev
      removeUser: wrap(removeUser),
      restoreUser: wrap(restoreUser),
      // גישה לסניף: רק ה־dev נותן ולוקח. מי שלא שובץ לאף סניף לא יכול לעשות כלום.
      setAccess: wrap(async (sid, uid, on) => {
        const cur = (state.storeStaff[sid] || []).find((x) => x.id === uid);
        if (on) {
          if (cur) return;
          const u = state.users.find((x) => x.uid === uid) || {};
          await A.set(sp(sid, 'staff/' + uid), { name: u.name || '', email: u.email || '', role: DEFAULT_ROLE, createdAt: Date.now() });
        } else {
          await A.del(sp(sid, 'staff/' + uid));
          await A.del(sp(sid, 'floor/' + uid)).catch(() => {});
        }
      }),
      createStore: wrap(async (name) => {
        const sid = 's' + rid(10);
        await A.set(sp(sid), { name: name.trim(), roomCount: DEFAULT_ROOMS, roles: [], createdAt: Date.now(), createdBy: me.uid });
        for (let i = 1; i <= DEFAULT_ROOMS; i++) await A.set(sp(sid, 'rooms/' + i), newRoom(i));
        return sid;
      }),
      renameStore: wrap((sid, name) => A.update(sp(sid), { name: name.trim(), updatedAt: Date.now() })),
      deleteStore: wrap(async (sid) => {
        if (state.storeId === sid) selectStore(null);
        const chats = await A.getCol(sp(sid, 'chats')).catch(() => ({ docs: [] }));
        for (const cid of ['all'].concat(chats.docs.map((d) => d.id))) {
          const m = await A.getCol(sp(sid, 'chats/' + cid + '/messages')).catch(() => ({ docs: [] }));
          for (const d of m.docs) await A.del(sp(sid, 'chats/' + cid + '/messages/' + d.id)).catch(() => {});
        }
        for (const coll of ['chats', 'chatMeta', 'rooms', 'floor', 'staff']) {
          const c = await A.getCol(sp(sid, coll)).catch(() => ({ docs: [] }));
          for (const d of c.docs) await A.del(sp(sid, coll + '/' + d.id));
        }
        await A.del(sp(sid));
      }),
      setStoreRole: wrap(async (sid, uid, role) => {
        const cur = (state.storeStaff[sid] || []).find((x) => x.id === uid);
        if (cur) return A.update(sp(sid, 'staff/' + uid), { role });
        const u = state.users.find((x) => x.uid === uid) || {};
        return A.set(sp(sid, 'staff/' + uid), { name: u.name || '', email: u.email || '', role, createdAt: Date.now() });
      }),
      // ---- בתוך החנות הנבחרת
      setRole: wrap((uid, role) => A.update(sp(need(), 'staff/' + uid), { role })),
      removeStaff: wrap(async (uid) => { const sid = need(); await A.del(sp(sid, 'staff/' + uid)); await A.del(sp(sid, 'floor/' + uid)).catch(() => {}); }),
      saveRoles: wrap((custom) => A.update(sp(need()), { roles: custom, updatedAt: Date.now() })),
      setRoomCount: wrap(async (n) => {
        const sid = need();
        for (const r of state.rooms.filter((x) => x.n > n)) await A.del(sp(sid, 'rooms/' + r.id));
        for (let i = 1; i <= n; i++) if (!state.rooms.some((r) => r.n === i)) await A.set(sp(sid, 'rooms/' + i), newRoom(i));
        await A.update(sp(sid), { roomCount: n, updatedAt: Date.now() });
      }),
      updateRoom: wrap((id, patch, action) => A.update(sp(need(), 'rooms/' + id), roomPatch(state.rooms.find((x) => x.id === id), patch, action))),
      setFloor: wrap((uid, positions) => A.set(sp(need(), 'floor/' + uid), {
        positions: activePositions({ positions }), updatedAt: Date.now(), updatedBy: me.uid, updatedByName: who().name,
      })),
    };
  }

  // ------------------------------------------------------------------ התחברות
  // המשתמש נשמר במכשיר 30 יום מההתחברות — בלי להתחבר שוב בכל כניסה. אחרי 30 יום מבקשים להתחבר מחדש.
  const SESSION_DAYS = 30;
  const SESSION_TTL = SESSION_DAYS * 24 * 60 * 60 * 1000;
  const Session = {
    key: (uid) => 'store-app:loginAt:' + uid,
    mark(uid) { LS.setItem(Session.key(uid), String(Date.now())); },
    clear(uid) { if (uid) LS.removeItem(Session.key(uid)); },
    // מי שכבר היה מחובר לפני העדכון — הספירה מתחילה עכשיו
    expired(uid) { const t = Number(LS.getItem(Session.key(uid))); if (!t) { Session.mark(uid); return false; } return Date.now() - t > SESSION_TTL; },
  };
  const EXPIRED_MSG = `עברו ${SESSION_DAYS} יום מההתחברות האחרונה במכשיר הזה — התחברו שוב.`;
  // בדיקה גם כשהאתר נשאר פתוח (למשל טאבלט בחנות)
  function watchExpiry(currentUid, expire) {
    const check = () => { const uid = currentUid(); if (uid && Session.expired(uid)) expire(); };
    setInterval(check, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }

  function LocalAuth(core) {
    const KEY = 'store-app:auth', SESSION = 'store-app:session';
    const load = () => { try { return JSON.parse(LS.getItem(KEY)) || []; } catch (e) { return []; } };
    async function hash(s) {
      if (crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('store-app|' + s));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
      }
      let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'x' + h;
    }
    const norm = (e) => String(e || '').trim().toLowerCase();
    const start = (u) => { state.notice = ''; core.signedIn({ uid: u.uid, email: u.email, isDev: DEV_EMAILS.includes(u.email), canWrite: true, fallbackName: u.email.split('@')[0] }); };
    const expire = () => { const uid = LS.getItem(SESSION); LS.removeItem(SESSION); Session.clear(uid); state.notice = EXPIRED_MSG; core.signedOut(); };
    return {
      mode: 'local',
      async init() {
        const u = load().find((x) => x.uid === LS.getItem(SESSION));
        if (u && Session.expired(u.uid)) expire();
        else if (u) start(u); else core.signedOut();
        watchExpiry(() => LS.getItem(SESSION), expire);
      },
      async register(name, email, pass) {
        email = norm(email);
        if (!name.trim()) throw new Error('צריך למלא שם');
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('כתובת המייל לא תקינה');
        if (pass.length < 6) throw new Error('הסיסמה צריכה להכיל לפחות 6 תווים');
        const all = load();
        if (all.some((u) => u.email === email)) throw new Error('כבר יש משתמש עם המייל הזה');
        const u = { uid: 'u' + rid(10), email, pass: await hash(pass) };
        LS.setItem(KEY, JSON.stringify(all.concat([u])));
        LS.setItem(SESSION, u.uid);
        Session.mark(u.uid);
        start(u);
        await core.saveProfile(name, email);
      },
      async login(email, pass) {
        const u = load().find((x) => x.email === norm(email));
        if (!u || u.pass !== await hash(pass)) throw new Error('המייל או הסיסמה שגויים');
        LS.setItem(SESSION, u.uid);
        Session.mark(u.uid);
        start(u);
      },
      async logout() { Session.clear(LS.getItem(SESSION)); LS.removeItem(SESSION); core.signedOut(); },
    };
  }

  function FirebaseAuth(cfg, setCore) {
    const VER = '10.14.1';
    let auth, authM, core, pendingName = '', fresh = false;
    // fresh — התחברות שקורית עכשיו (ולא משתמש שנשמר במכשיר): מתחילים ממנה את ספירת 30 הימים
    const signInNow = async (fn) => { fresh = true; try { return await fn(); } catch (e) { fresh = false; throw e; } };
    return {
      mode: 'firebase',
      async init() {
        const base = `https://www.gstatic.com/firebasejs/${VER}/`;
        const [appM, aM, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
        const app = appM.initializeApp(cfg);
        authM = aM;
        // שמירת המשתמש במכשיר (IndexedDB, ואם אין — localStorage), כך שלא צריך להתחבר בכל כניסה
        auth = authM.initializeAuth(app, { persistence: [authM.indexedDBLocalPersistence, authM.browserLocalPersistence] });
        auth.languageCode = 'he';
        watchExpiry(() => auth.currentUser && auth.currentUser.uid, () => { state.notice = EXPIRED_MSG; Session.clear(auth.currentUser && auth.currentUser.uid); authM.signOut(auth); });
        const A = FirebaseAdapter(fs, fs.getFirestore(app));
        core = setCore(Core(A));
        authM.onAuthStateChanged(auth, async (u) => {
          if (!u) { core.signedOut(); return; }
          if (fresh) { fresh = false; Session.mark(u.uid); state.notice = ''; }
          else if (Session.expired(u.uid)) { Session.clear(u.uid); state.notice = EXPIRED_MSG; authM.signOut(auth); return; }
          const email = (u.email || '').toLowerCase();
          try {
            const p = await A.get('users/' + u.uid);
            if (!p.data && !p.fromCache) await A.set('users/' + u.uid, { name: pendingName || u.displayName || email.split('@')[0], email, createdAt: Date.now() });
          } catch (e) { console.error(e); }
          pendingName = '';
          core.signedIn({ uid: u.uid, email, isDev: DEV_EMAILS.includes(email), canWrite: true, fallbackName: u.displayName || email.split('@')[0] || 'עובד/ת' });
        });
      },
      register: wrap(async (name, email, pass) => {
        if (!name.trim()) throw new Error('צריך למלא שם');
        pendingName = name.trim();
        const cred = await signInNow(() => authM.createUserWithEmailAndPassword(auth, email.trim(), pass));
        await authM.updateProfile(cred.user, { displayName: pendingName }).catch(() => {});
      }),
      login: wrap((email, pass) => signInNow(() => authM.signInWithEmailAndPassword(auth, email.trim(), pass))),
      logout: wrap(() => { Session.clear(auth.currentUser && auth.currentUser.uid); return authM.signOut(auth); }),
    };
  }

  // בתוך claude.ai: מחכים ל־window.claude (מגיע אחרי שהדף נטען)
  async function ClaudeAuth(setCore) {
    if (window.parent === window) return null;
    let c = window.claude;
    for (let i = 0; i < 40 && !(c && typeof c.use === 'function'); i++) { await new Promise((r) => setTimeout(r, 250)); c = window.claude; }
    if (!c || typeof c.use !== 'function') return null;
    const [db, user] = await Promise.all([c.use('db').catch(() => null), c.use('user').catch(() => null)]);
    if (!db) return null;
    // גם מי שלא מזוהה או בלי הרשאת עריכה רואה את אותם נתונים מהשרת (בצפייה בלבד)
    const meId = user ? await user.id().catch(() => null) : null;
    const isOwner = (user && (await user.isOwner().catch(() => false))) || false;
    let canWrite = meId ? await (user.can ? user.can('data.write') : Promise.resolve(null)).catch(() => null) : false;
    if (isOwner) canWrite = true;
    let core = null;
    return {
      mode: 'claude', isOwner, canWrite,
      async init() {
        core = setCore(Core(ClaudeAdapter(db)));
        // בעל/ת ה־Artifact הוא/היא ה־dev
        core.signedIn({ uid: meId || '__viewer', email: '', isDev: isOwner, canWrite });
      },
      register: async (name) => {
        if (!String(name || '').trim()) throw new Error('צריך למלא שם');
        if (canWrite === false) throw new Error(ERRORS.invalid_argument);
        await core.saveProfile(name, '');
      },
      login: async () => {}, logout: async () => {},
    };
  }

  // ------------------------------------------------------------------ החיבור לאפליקציה
  const cfg = window.FIREBASE_CONFIG;
  let auth = null, core = null;
  const setCore = (c) => (core = c);
  const C = (name) => (...a) => { if (!core) return Promise.reject(new Error('עוד טוען…')); return core[name](...a); };

  window.Store = {
    state, SESSION_DAYS, BUILTIN_ROLES, DEFAULT_ROLE, COLORS, MAX_ROOMS, FLOOR_POSITIONS, FLOOR_TTL, activePositions,
    get impl() { return auth; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    register: (...a) => auth.register(...a), login: (...a) => auth.login(...a), logout: (...a) => auth.logout(...a),
    selectStore: (sid) => core.selectStore(sid),
    saveProfile: C('saveProfile'), updateName: C('updateName'), setAccess: C('setAccess'),
    openChat: (k) => core && core.openChat(k), closeChat: () => core && core.closeChat(),
    sendMessage: C('sendMessage'), saveChat: C('saveChat'), deleteChat: C('deleteChat'),
    removeUser: C('removeUser'), restoreUser: C('restoreUser'),
    createStore: C('createStore'), renameStore: C('renameStore'), deleteStore: C('deleteStore'), setStoreRole: C('setStoreRole'),
    setRole: C('setRole'), removeStaff: C('removeStaff'), saveRoles: C('saveRoles'),
    setRoomCount: C('setRoomCount'), updateRoom: C('updateRoom'), setFloor: C('setFloor'),
    async start() {
      try {
        // בתוך claude.ai — מסד הנתונים של Claude; באתר עצמו — Firebase; בלי שניהם — מקומי
        auth = await ClaudeAuth(setCore);
        if (!auth && cfg && cfg.apiKey) auth = FirebaseAuth(cfg, setCore);
        if (!auth) auth = LocalAuth(setCore(Core(LocalAdapter())));
        state.mode = auth.mode;
        await auth.init();
      } catch (e) { console.error(e); state.loadError = 'לא הצלחנו להתחבר לשרת. בדקו את החיבור לאינטרנט ורעננו.'; state.ready = true; emit(); }
    },
  };
})();
