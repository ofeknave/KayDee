/* שכבת הנתונים. אותה לוגיקה בשני מצבים: מקומי (הדגמה, localStorage) ו־Firebase.
   classes/{id}        שיעור במערכת. taken = מספר התלמידים שאושרו (כדי להציג מקומות פנויים בלי לחשוף פרטים)
                       signup = הרשמה נפרדת לשיעור. בלי זה נרשמים לסטודיו בכללי.
   classes/studio      לא שיעור, אלא ההרשמה הכללית לסטודיו (general, open). כאן כי הכללים דורשים שכל הרשמה תצביע על מסמך ב־classes
   posts/{id}          הודעה לציבור
   settings/studio     פרטי הסטודיו
   registrations/{id}  בקשת הרשמה; אחרי אישור — תלמיד/ה (רק הניהול רואה). בהרשמה כללית classIds = השיעורים שהניהול שיבץ
   attendance/{classId_date}  מי נכח
   leads/{id}          פנייה של מי שרוצה אתר (רק הניהול רואה). mailedAt = מתי נשלחה במייל, או null
   private/leads       המייל שמקבל את הפניות (רק הניהול רואה; settings גלוי לכולם)
   private/registrations המייל שמקבל בקשות הרשמה. אין מסמך = כמו private/leads, ריק = כבוי
   gallery/{id}        תמונה קטנה (data URL), כיתוב, מידות. הגדולה ב־photos/{id} ונטענת רק כשפותחים אותה.
                       נשמר ב־Firestore כי Firebase Storage דורש מסלול בתשלום. מסמך מוגבל ל־1MB, ולכן מכווצים לפני השמירה.
   private/mailer      okAt = הפעם האחרונה ששליחת המיילים רצה בהצלחה */
(function () {
  'use strict';
  const PUBLIC = ['classes', 'posts', 'settings', 'gallery'], PRIVATE = ['registrations', 'attendance', 'leads', 'private'];
  const state = { demo: !window.FIREBASE_CONFIG, ready: false, admin: false, signedIn: false, error: '', classes: [], posts: [], settings: [], gallery: [], galleryBlocked: false, registrations: [], attendance: [], leads: [], private: [] };
  const subs = new Set();
  const emit = () => subs.forEach((f) => f(state));
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

  const c = (day, time, minutes, name, style, ageMin, ageMax, level, capacity, teacher = '') => ({ day, time, minutes, name, style, ageMin, ageMax, level, capacity, teacher, taken: 0 });
  const SAMPLE = [
    c(0, '16:00', 45, 'צעדים ראשונים', 'בלט קלאסי', 4, 6, 'מתחילים', 12), c(0, '17:00', 60, 'בלט א׳', 'בלט קלאסי', 7, 10, 'מתחילים', 15), c(0, '20:00', 75, 'מודרני לבוגרים', 'מחול מודרני', 18, 99, 'כל הרמות', 18),
    c(1, '16:30', 60, 'היפ הופ ילדים', 'היפ הופ', 7, 10, 'כל הרמות', 18), c(1, '17:45', 60, 'היפ הופ נוער', 'היפ הופ', 11, 15, 'ממשיכים', 18),
    c(2, '16:00', 60, 'ג׳אז ילדים', 'ג׳אז', 7, 11, 'מתחילים', 16), c(2, '17:15', 75, 'ג׳אז נוער', 'ג׳אז', 12, 17, 'ממשיכים', 16), c(2, '20:00', 60, 'בלט לבוגרים', 'בלט קלאסי', 18, 99, 'מתחילים', 14),
    c(3, '16:30', 75, 'בלט ב׳', 'בלט קלאסי', 11, 15, 'ממשיכים', 15), c(3, '18:00', 75, 'מודרני נוער', 'מחול מודרני', 12, 17, 'ממשיכים', 16),
    c(4, '16:00', 45, 'צעדים ראשונים', 'בלט קלאסי', 4, 6, 'מתחילים', 12), c(4, '17:00', 60, 'היפ הופ ילדים', 'היפ הופ', 7, 10, 'כל הרמות', 18),
    c(5, '09:30', 60, 'ג׳אז בוקר', 'ג׳אז', 18, 99, 'כל הרמות', 16),
  ];
  const GENERAL = { general: true, open: true, name: 'הרשמה לסטודיו', style: '', day: 0, time: '00:00', minutes: 0, ageMin: 2, ageMax: 99, level: '', capacity: 0, teacher: '', taken: 0 };
  const sampleOps = () => SAMPLE.map((x, i) => ['set', 'classes/s' + i, Object.assign({}, x, { signup: x.name.includes('לבוגרים') })]);
  // מערכת 2027 לפי התקנון. גיל 2 עד 99 = לא צוין גיל, ואז הוא לא מוצג.
  const H = 'היפ הופ', M = 'מחול מודרני', L = 'להקה';
  const TIMETABLE = [
    c(0, '16:00', 60, 'עתודה', H, 2, 17, '', 50, 'אייל'), c(0, '17:00', 120, 'להקת מיני', H, 6, 17, L, 50, 'אייל'), c(0, '19:00', 120, 'להקה בוגרת', H, 10, 17, L, 50, 'אייל'),
    c(1, '16:00', 45, 'כיתות ג׳ ד׳', H, 6, 10, '', 50, 'רוני'), c(1, '16:45', 45, 'כיתות א׳ ב׳', H, 6, 8, '', 50), c(1, '17:30', 45, 'כיתות הגן', H, 4, 6, '', 50), c(1, '18:15', 60, 'כיתות ה׳ ו׳', H, 10, 12, '', 50), c(1, '19:15', 60, 'כיתות ז׳ ח׳ ט׳', H, 12, 15, '', 50),
    c(2, '16:30', 60, 'קיי פופ', 'קיי פופ', 2, 99, '', 50), c(2, '18:30', 60, 'מודרני', M, 2, 99, '', 50, 'רוני'), c(2, '19:30', 60, 'מודרני', M, 2, 99, '', 50, 'רוני'), c(2, '20:30', 60, 'מודרני / היפ הופ נשים', M, 18, 99, '', 50, 'רוני'),
    c(3, '16:00', 45, 'כיתות ג׳ ד׳', H, 6, 10, '', 50, 'אייל'), c(3, '16:45', 45, 'כיתות א׳ ב׳', H, 6, 8, '', 50, 'אייל'), c(3, '17:30', 60, 'כיתות ה׳ ו׳', H, 10, 12, '', 50, 'אייל'), c(3, '18:30', 60, 'כיתות ז׳ ח׳ ט׳', H, 12, 15, '', 50, 'אייל'),
    c(4, '16:00', 60, 'עתודה', H, 2, 17, '', 50, 'רוני'), c(4, '17:00', 120, 'להקת מיני', H, 6, 17, L, 50, 'רוני'), c(4, '19:00', 120, 'להקה בוגרת', H, 10, 17, L, 50, 'רוני'),
  ];
  // שיעור שכבר קיים באותו יום ושעה נשאר כמו שהוא, חוץ מהאורך שמתעדכן לפי הטבלה
  const timetablePlan = () => TIMETABLE.map((x, i) => {
    const old = state.classes.find((k) => !k.general && k.day === x.day && k.time === x.time);
    return { x, id: old ? old.id : 't27-' + i, data: old ? Object.assign(body(old), { minutes: x.minutes }) : x, isNew: !old, longer: !!old && old.minutes !== x.minutes };
  }).filter((p) => p.isNew || p.longer);
  const inClass = (r, id) => r.classId === id || (r.classIds || []).includes(id);
  const setCol = (col, rows) => { state[col] = rows; };

  // ops: [['set'|'del', path, data], ...] — הכל או כלום
  let write, start, login, logout, photo, isLoaded = async () => true;

  if (state.demo) {
    const KEY = 'studio-revital:v1';
    let docs = null, mem = null;
    const load = () => { try { docs = JSON.parse(localStorage.getItem(KEY)); } catch (e) { docs = mem; } };
    const refresh = () => {
      PUBLIC.concat(PRIVATE).forEach((col) => setCol(col, Object.keys(docs).filter((k) => k.startsWith(col + '/')).map((k) => Object.assign({}, docs[k], { id: k.slice(col.length + 1) }))));
      emit();
    };
    write = async (ops) => {
      ops.forEach(([op, path, data]) => { if (op === 'del') delete docs[path]; else docs[path] = JSON.parse(JSON.stringify(data)); });
      mem = docs;
      try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch (e) { /* הדפדפן חוסם שמירה: נשאר בזיכרון עד רענון */ }
      refresh();
    };
    start = async () => {
      load(); state.ready = true;
      addEventListener('storage', (e) => { if (e.key === KEY) { load(); docs = docs || {}; refresh(); } });
      const fresh = !docs; docs = docs || {};
      if (fresh) await write(sampleOps());
      if (docs['classes/studio']) refresh(); else await write([['set', 'classes/studio', GENERAL]]);
    };
    photo = async (id) => (docs['photos/' + id] || {}).data;
    login = async () => { state.admin = state.signedIn = true; emit(); };
    logout = async () => { state.admin = state.signedIn = false; emit(); };
  } else {
    let fs, au, db, auth, off = [];
    const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const fail = (e) => { console.error(e); state.error = 'לא הצלחנו לטעון את הנתונים. בדקו את החיבור ורעננו.'; state.ready = true; emit(); };
    // בכניסה הראשונה של הניהול נוצרת ההרשמה הכללית, ואז היא מופיעה באתר
    const ensureGeneral = () => { if (state.admin && state.ready && !state.error && !state.classes.some((k) => k.general)) write([['set', 'classes/studio', GENERAL]]).catch(console.error); };
    const watch = (col, err) => fs.onSnapshot(fs.collection(db, col), (q) => { setCol(col, q.docs.map((d) => Object.assign({}, d.data(), { id: d.id }))); if (col === 'classes') { state.ready = true; ensureGeneral(); } emit(); }, err);
    start = async () => {
      try {
        const [app, a, f] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
        au = a; fs = f;
        const inst = app.initializeApp(window.FIREBASE_CONFIG);
        db = fs.getFirestore(inst); auth = au.getAuth(inst);
        // תקלה בגלריה (למשל כללים שעוד לא עודכנו) לא מפילה את שאר האתר
        PUBLIC.forEach((col) => watch(col, col === 'gallery' ? (e) => { console.warn('gallery', e.code); state.galleryBlocked = true; emit(); } : fail));
        au.onAuthStateChanged(auth, async (u) => {
          off.forEach((x) => x()); off = [];
          PRIVATE.forEach((col) => setCol(col, []));
          state.signedIn = !!u; state.admin = false;
          if (u) {
            const ok = await fs.getDoc(fs.doc(db, 'admins/' + u.uid)).then((d) => d.exists(), () => false);
            if (auth.currentUser !== u) return;
            state.admin = ok;
            if (ok) { off = PRIVATE.map((col) => watch(col, console.error)); ensureGeneral(); }
          }
          emit();
        });
      } catch (e) { fail(e); }
    };
    write = async (ops) => {
      const b = fs.writeBatch(db);
      ops.forEach(([op, path, data]) => (op === 'del' ? b.delete(fs.doc(db, path)) : b.set(fs.doc(db, path), data)));
      await b.commit();
    };
    photo = async (id) => { const d = await fs.getDoc(fs.doc(db, 'photos/' + id)); return d.exists() ? d.data().data : ''; };
    // ישר מהשרת, כדי לא לטעון פעמיים
    isLoaded = async () => (await fs.getDocFromServer(fs.doc(db, 'settings/timetable'))).exists();
    login = (email, pass) => au.signInWithEmailAndPassword(auth, email, pass);
    logout = () => au.signOut(auth);
  }

  const body = (row) => { const x = Object.assign({}, row); delete x.id; return x; };
  // עדכון taken בשיעורים שהושפעו, לפי רשימת ההרשמות אחרי השינוי
  const recount = (regs, ids) => [...new Set(ids)].map((id) => state.classes.find((k) => k.id === id)).filter((k) => k && !k.general)
    .map((k) => ['set', 'classes/' + k.id, Object.assign(body(k), { taken: regs.filter((r) => inClass(r, k.id) && r.status === 'approved').length })]);

  window.Studio = {
    state, start, body,
    login: (...a) => login(...a), logout: () => logout(),
    subscribe: (f) => subs.add(f),
    register: (r) => write([['set', 'registrations/' + rid(), Object.assign({}, r, { status: 'pending', createdAt: Date.now() })]]),
    addLead: (l) => write([['set', 'leads/' + rid(), Object.assign({}, l, { createdAt: Date.now(), mailedAt: null })]]),
    // שתי הכתיבות יחד: אם הכללים ב־Firebase לא עודכנו, גם הכפתור באתר לא יופיע
    saveCredit: (credit, leadsMail) => write([['set', 'settings/credit', credit]].concat(leadsMail === null ? [] : [['set', 'private/leads', { email: leadsMail }]])),
    inClass,
    // אישור, ובהרשמה כללית גם שיבוץ לשיעורים (classIds)
    approve: (reg, classIds) => {
      const next = Object.assign({}, reg, { status: 'approved' }, classIds ? { classIds } : {});
      return write([['set', 'registrations/' + reg.id, body(next)]].concat(recount(state.registrations.map((r) => (r.id === reg.id ? next : r)), [reg.classId].concat(reg.classIds || [], classIds || []))));
    },
    removeReg: (reg) => write([['del', 'registrations/' + reg.id]].concat(recount(state.registrations.filter((r) => r.id !== reg.id), [reg.classId].concat(reg.classIds || [])))),
    save: (col, id, data) => write([['set', col + '/' + (id || rid()), data]]),
    remove: (col, id) => write([['del', col + '/' + id]]),
    loadSample: () => write(sampleOps()),
    photo: (id) => photo(id),
    addPhoto: ({ thumb, full, w, h }) => { const id = rid(); return write([['set', 'gallery/' + id, { thumb, w, h, caption: '', createdAt: Date.now() }], ['set', 'photos/' + id, { data: full }]]); },
    removePhoto: (id) => write([['del', 'gallery/' + id], ['del', 'photos/' + id]]),
    timetablePlan,
    timetableLoaded: () => isLoaded(),
    loadTimetable: () => write(timetablePlan().map((p) => ['set', 'classes/' + p.id, p.data]).concat([['set', 'settings/timetable', { loaded: '2027' }]])),
  };
})();
