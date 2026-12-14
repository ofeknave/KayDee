/* שכבת הנתונים: אותו ממשק בשני מצבים.
   - מקומי (localStorage) — כשאין הגדרות Firebase. מסתנכרן בין לשוניות באותו דפדפן.
   - Firebase (Auth + Firestore) — כל העובדים רואים את אותם נתונים בזמן אמת. ההרשאות נאכפות ב־firestore.rules.

   state = { ready, user, staff: [], roles: [], rooms: [], config }  */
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
  // צבעים לתאים — בלי אדום (אדום שמור ל"תפוס")
  const COLORS = ['none', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'teal', 'gray'];
  const DEFAULT_ROOMS = 6;
  const MAX_ROOMS = 60;
  const LOG_MAX = 20;

  const listeners = new Set();
  const state = { ready: false, mode: 'local', user: null, staff: [], roles: BUILTIN_ROLES.slice(), rooms: [], config: {} };
  const emit = () => listeners.forEach((fn) => fn(state));
  const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

  function mergeRoles(custom) {
    return BUILTIN_ROLES.concat((custom || []).filter((r) => r && r.id && !BUILTIN_ROLES.some((b) => b.id === r.id)));
  }
  function roomPatch(room, patch, who, action) {
    const log = (room.log || []).concat(action ? [{ t: Date.now(), by: who.name, a: action }] : []).slice(-LOG_MAX);
    return Object.assign({}, patch, { log, updatedAt: Date.now(), updatedBy: who.uid, updatedByName: who.name });
  }
  function newRoom(n) {
    return { n, label: '', occupied: false, occupiedAt: null, color: 'none', note: '', log: [], updatedAt: Date.now(), updatedBy: '', updatedByName: '' };
  }

  // ------------------------------------------------------------------ מצב מקומי
  // אחסון בדפדפן; אם הדפדפן חוסם אותו — שומרים בזיכרון בלבד
  const LS = (() => {
    try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch (e) {
      const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
    }
  })();

  function LocalBackend() {
    const KEY = 'store-app:data';
    const SESSION = 'store-app:session';
    const load = () => { try { return JSON.parse(LS.getItem(KEY)) || null; } catch (e) { return null; } };
    let db = load() || { users: [], config: null, rooms: [] };
    const save = () => { LS.setItem(KEY, JSON.stringify(db)); publish(); };

    async function hash(s) {
      if (crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('store-app|' + s));
        return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
      }
      let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'x' + h; // גיבוי לדפדפנים ישנים
    }
    const pub = (u) => ({ uid: u.uid, name: u.name, email: u.email, role: u.role || DEFAULT_ROLE, createdAt: u.createdAt });
    function publish() {
      const uid = LS.getItem(SESSION);
      const u = db.users.find((x) => x.uid === uid);
      state.user = u ? pub(u) : null;
      state.staff = db.users.map(pub);
      state.config = db.config || {};
      state.roles = mergeRoles(db.config && db.config.roles);
      state.rooms = db.rooms.slice().sort((a, b) => a.n - b.n);
      state.ready = true;
      emit();
    }
    window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === SESSION) { db = load() || db; publish(); } });

    const norm = (e) => String(e || '').trim().toLowerCase();
    return {
      mode: 'local',
      init() { publish(); },
      async register(name, email, pass) {
        email = norm(email);
        if (!name.trim()) throw new Error('צריך למלא שם');
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('כתובת המייל לא תקינה');
        if (pass.length < 6) throw new Error('הסיסמה צריכה להכיל לפחות 6 תווים');
        if (db.users.some((u) => u.email === email)) throw new Error('כבר יש משתמש עם המייל הזה');
        const first = db.users.length === 0; // המשתמש הראשון הוא מנהל החנות
        const u = { uid: 'u' + rid(10), name: name.trim(), email, pass: await hash(pass), role: first ? 'manager' : DEFAULT_ROLE, createdAt: Date.now() };
        db.users.push(u);
        if (!db.config) {
          db.config = { ownerUid: u.uid, roomCount: DEFAULT_ROOMS, roles: [] };
          db.rooms = Array.from({ length: DEFAULT_ROOMS }, (_, i) => Object.assign({ id: String(i + 1) }, newRoom(i + 1)));
        }
        LS.setItem(SESSION, u.uid);
        save();
      },
      async login(email, pass) {
        const u = db.users.find((x) => x.email === norm(email));
        if (!u || u.pass !== await hash(pass)) throw new Error('המייל או הסיסמה שגויים');
        LS.setItem(SESSION, u.uid);
        publish();
      },
      async logout() { LS.removeItem(SESSION); publish(); },
      async updateName(name) { const u = db.users.find((x) => x.uid === state.user.uid); u.name = name.trim(); save(); },
      async setRole(uid, role) { db.users.find((x) => x.uid === uid).role = role; save(); },
      async removeStaff(uid) { db.users = db.users.filter((x) => x.uid !== uid); save(); },
      async saveRoles(custom) { db.config.roles = custom; save(); },
      async setRoomCount(n) {
        db.config.roomCount = n;
        db.rooms = db.rooms.filter((r) => r.n <= n);
        for (let i = 1; i <= n; i++) if (!db.rooms.some((r) => r.n === i)) db.rooms.push(Object.assign({ id: String(i) }, newRoom(i)));
        save();
      },
      async updateRoom(id, patch, action) {
        const r = db.rooms.find((x) => x.id === id);
        Object.assign(r, roomPatch(r, patch, state.user, action));
        save();
      },
    };
  }

  // ------------------------------------------------------------------ Firebase
  function FirebaseBackend(cfg) {
    const VER = '10.14.1';
    let auth, authM, fs, db;
    let subs = [];
    let pendingName = '';
    const unsubAll = () => { subs.forEach((u) => { try { u(); } catch (e) { /* ignore */ } }); subs = []; };
    const ref = (p) => fs.doc(db, p);

    async function onUser(u) {
      unsubAll();
      state.user = null; state.staff = []; state.rooms = []; state.config = {}; state.roles = BUILTIN_ROLES.slice();
      if (!u) { state.ready = true; emit(); return; }
      try {
        // הפעם הראשונה בכלל: מי שנרשם/ת ראשון/ה הופך/ת לבעלים ומנהל/ת החנות
        let cfgSnap = await fs.getDoc(ref('config/store'));
        if (!cfgSnap.exists()) {
          await fs.setDoc(ref('config/store'), { ownerUid: u.uid, roomCount: DEFAULT_ROOMS, roles: [], updatedAt: Date.now() });
          cfgSnap = await fs.getDoc(ref('config/store'));
        }
        const owner = cfgSnap.data().ownerUid === u.uid;
        const meSnap = await fs.getDoc(ref('staff/' + u.uid));
        if (!meSnap.exists()) {
          await fs.setDoc(ref('staff/' + u.uid), {
            name: pendingName || u.displayName || (u.email || '').split('@')[0], email: u.email || '',
            role: owner ? 'manager' : DEFAULT_ROLE, createdAt: Date.now(),
          });
        }
        pendingName = '';
        if (owner) {
          const rs = await fs.getDocs(fs.collection(db, 'rooms'));
          if (rs.empty) for (let i = 1; i <= DEFAULT_ROOMS; i++) await fs.setDoc(ref('rooms/' + i), newRoom(i));
        }
      } catch (e) {
        console.error(e);
      }
      subs.push(fs.onSnapshot(ref('config/store'), (s) => {
        state.config = s.data() || {}; state.roles = mergeRoles(state.config.roles); emit();
      }, console.error));
      subs.push(fs.onSnapshot(fs.collection(db, 'staff'), (qs) => {
        state.staff = qs.docs.map((d) => Object.assign({ uid: d.id }, d.data()));
        const me = state.staff.find((s) => s.uid === u.uid);
        state.user = me ? Object.assign({}, me, { role: me.role || DEFAULT_ROLE }) : { uid: u.uid, name: u.displayName || '', email: u.email, role: DEFAULT_ROLE };
        state.ready = true; emit();
      }, console.error));
      subs.push(fs.onSnapshot(fs.collection(db, 'rooms'), (qs) => {
        state.rooms = qs.docs.map((d) => Object.assign({ id: d.id }, d.data())).sort((a, b) => a.n - b.n); emit();
      }, console.error));
    }

    function fbError(e) {
      const c = (e && e.code) || '';
      const map = {
        'auth/invalid-credential': 'המייל או הסיסמה שגויים', 'auth/wrong-password': 'המייל או הסיסמה שגויים', 'auth/user-not-found': 'המייל או הסיסמה שגויים',
        'auth/email-already-in-use': 'כבר יש משתמש עם המייל הזה', 'auth/invalid-email': 'כתובת המייל לא תקינה',
        'auth/weak-password': 'הסיסמה צריכה להכיל לפחות 6 תווים', 'auth/too-many-requests': 'יותר מדי ניסיונות — נסו שוב בעוד כמה דקות',
        'auth/network-request-failed': 'אין חיבור לאינטרנט', 'permission-denied': 'אין לך הרשאה לפעולה הזו',
      };
      return new Error(map[c] || 'משהו השתבש, נסו שוב');
    }
    const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.error(e); throw fbError(e); } };

    return {
      mode: 'firebase',
      async init() {
        const base = `https://www.gstatic.com/firebasejs/${VER}/`;
        const [appM, aM, fsM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
        const app = appM.initializeApp(cfg);
        authM = aM; fs = fsM;
        auth = authM.getAuth(app); auth.languageCode = 'he';
        db = fs.getFirestore(app);
        authM.onAuthStateChanged(auth, onUser);
      },
      register: wrap(async (name, email, pass) => {
        if (!name.trim()) throw new Error('צריך למלא שם');
        pendingName = name.trim();
        const cred = await authM.createUserWithEmailAndPassword(auth, email.trim(), pass);
        await authM.updateProfile(cred.user, { displayName: pendingName }).catch(() => {});
      }),
      login: wrap((email, pass) => authM.signInWithEmailAndPassword(auth, email.trim(), pass)),
      logout: wrap(() => authM.signOut(auth)),
      updateName: wrap((name) => fs.updateDoc(ref('staff/' + state.user.uid), { name: name.trim() })),
      setRole: wrap((uid, role) => fs.updateDoc(ref('staff/' + uid), { role })),
      removeStaff: wrap((uid) => fs.deleteDoc(ref('staff/' + uid))),
      saveRoles: wrap((custom) => fs.updateDoc(ref('config/store'), { roles: custom, updatedAt: Date.now() })),
      setRoomCount: wrap(async (n) => {
        const batch = fs.writeBatch(db);
        state.rooms.filter((r) => r.n > n).forEach((r) => batch.delete(ref('rooms/' + r.id)));
        for (let i = 1; i <= n; i++) if (!state.rooms.some((r) => r.n === i)) batch.set(ref('rooms/' + i), newRoom(i));
        batch.update(ref('config/store'), { roomCount: n, updatedAt: Date.now() });
        await batch.commit();
      }),
      updateRoom: wrap((id, patch, action) => {
        const r = state.rooms.find((x) => x.id === id);
        return fs.updateDoc(ref('rooms/' + id), roomPatch(r, patch, state.user, action));
      }),
    };
  }

  const cfg = window.FIREBASE_CONFIG;
  const impl = cfg && cfg.apiKey ? FirebaseBackend(cfg) : LocalBackend();
  state.mode = impl.mode;

  window.Store = Object.assign({}, impl, {
    state, BUILTIN_ROLES, DEFAULT_ROLE, COLORS, MAX_ROOMS,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async start() {
      try { await impl.init(); } catch (e) { console.error(e); state.loadError = 'לא הצלחנו להתחבר לשרת. בדקו את החיבור לאינטרנט ורעננו.'; state.ready = true; emit(); }
    },
  });
})();
