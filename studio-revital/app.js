(function () {
  'use strict';
  // הדפדפן עלול להחזיק דף ישן עם קוד חדש, ואז חלקים מהאתר לא מופיעים. במקרה כזה מביאים את הדף מחדש, פעם אחת.
  const VERSION = '12';
  if (document.documentElement.dataset.v !== VERSION) {
    let tried = true;
    try { tried = sessionStorage.getItem('fresh') === VERSION; sessionStorage.setItem('fresh', VERSION); } catch (e) { /* בלי אחסון לא מרעננים, כדי לא להיכנס ללולאה */ }
    if (!tried) { fetch(location.pathname, { cache: 'reload' }).catch(() => {}).then(() => location.reload()); return; }
  }
  const S = window.Studio, st = S.state, $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const STYLE_TEXT = {
    'בלט קלאסי': 'יציבה, טכניקה ומוזיקליות. הבסיס לכל סגנון אחר.',
    'מחול מודרני': 'עבודת רצפה, נשימה ומשקל, עם הרבה מקום לביטוי אישי.',
    'היפ הופ': 'גרוב, קצב וכוריאוגרפיה לשירים שאוהבים.',
    'ג׳אז': 'אנרגיה, קפיצות, סיבובים ונוכחות על הבמה.',
  };
  const ABOUT = 'סטודיו למחול לילדים, לנוער ולבוגרים. בוחרים שיעור מהמערכת ושולחים בקשת הרשמה.';
  let ttError = '', tab = 'requests', attClass = '', attDate = '';

  const info = () => st.settings.find((x) => x.id === 'studio') || {};
  const general = () => st.classes.find((k) => k.general);
  const open = () => { const g = general(); return g && g.open ? g : null; };
  const classes = () => st.classes.filter((k) => !k.general).sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
  const ages = (k) => (k.ageMin <= 2 && k.ageMax >= 99 ? '' : k.ageMax >= 99 ? `גיל ${k.ageMin} ומעלה` : `גילי ${k.ageMin} עד ${k.ageMax}`);
  const mins = (t) => { const [h, m] = t.split(':'); return h * 60 + +m; };
  const endTime = (k) => { const e = (mins(k.time) + k.minutes) % 1440; return String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0'); };
  const left = (k) => Math.max(0, k.capacity - (k.taken || 0));
  const when = (k) => `יום ${DAYS[k.day]} בשעה ${k.time}`;
  const whenAges = (k) => [when(k), ages(k)].filter(Boolean).join(', ');
  const className = (r) => {
    const k = st.classes.find((x) => x.id === r.classId);
    if (r.classId !== 'studio') return k ? `${k.name}, ${when(k)}` : r.className;
    const list = classes().filter((x) => (r.classIds || []).includes(x.id)).map((x) => `${x.name} (${DAYS[x.day]} ${x.time})`);
    return 'הרשמה לסטודיו' + (r.status === 'approved' ? ': ' + (list.join(', ') || 'עוד לא שובץ לשיעורים') : '');
  };
  const wa = (phone, text) => 'https://wa.me/972' + phone.replace(/\D/g, '').replace(/^(972|0)/, '') + (text ? '?text=' + encodeURIComponent(text) : '');
  const okPhone = (p) => /^(0|972)\d{8,9}$/.test(p.replace(/\D/g, ''));
  const localDate = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const lastDate = (day) => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() - day + 7) % 7)); return localDate(d); };

  let toastT;
  const toast = (m) => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 3500); };
  const run = async (p, ok) => { try { await p; if (ok) toast(ok); return true; } catch (e) { console.error(e); toast('הפעולה לא הצליחה. בדקו את החיבור ונסו שוב.'); return false; } };

  // ---------- חלונות
  const dlg = $('dlg');
  // onSubmit מחזיר הודעת שגיאה, או כלום אם הצליח
  function form(title, fields, submit, onSubmit) {
    dlg.innerHTML = `<h2>${esc(title)}</h2><form>${fields}<p class="err" role="alert"></p><div class="row"><button class="main" type="submit">${esc(submit)}</button><button type="button" data-act="close">ביטול</button></div></form>`;
    const f = dlg.querySelector('form'), btn = f.querySelector('[type=submit]');
    f.onsubmit = async (e) => {
      e.preventDefault(); btn.disabled = true;
      let msg;
      try { msg = await onSubmit(Object.fromEntries(new FormData(f))); } catch (x) { console.error(x); msg = 'לא נשמר. בדקו את החיבור ונסו שוב.'; }
      btn.disabled = false;
      if (msg) f.querySelector('.err').textContent = msg;
    };
    if (!dlg.open) dlg.showModal();
  }
  const ask = (title, text, yes, fn) => form(title, `<p>${esc(text)}</p>`, yes, async () => { await fn(); dlg.close(); });
  const field = (label, name, val, attrs = '') => `<label>${label}<input id="f-${name}" name="${name}" value="${esc(val)}" ${attrs}></label>`;
  const area = (label, name, val, max = 500) => `<label>${label}<textarea id="f-${name}" name="${name}" rows="3" maxlength="${max}">${esc(val)}</textarea></label>`;

  function openInfo(k) {
    const n = left(k), g = open();
    const rows = [['מתי', `יום ${DAYS[k.day]}, ${k.time} עד ${endTime(k)}`], ['גילים', ages(k)], ['סגנון', k.style], ['רמה', k.level], ['מורה', k.teacher]].filter((r) => r[1]);
    dlg.innerHTML = `<h2>${esc(k.name)}</h2><dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
      ${k.signup ? `<p>${!n ? 'השיעור מלא.' : 'לשיעור הזה נרשמים בנפרד.' + (n === 1 ? ' נשאר מקום אחד.' : n <= 3 ? ` נשארו ${n} מקומות.` : '')}</p>` : ''}
      <div class="row" style="margin-top:18px">${k.signup ? (n ? `<button class="main" data-act="register" data-id="${esc(k.id)}">הרשמה לשיעור</button>` : '') : g ? `<button class="main" data-act="join" data-id="${esc(k.id)}">הרשמה לסטודיו</button>` : ''}<button data-act="close">סגירה</button></div>`;
    if (!dlg.open) dlg.showModal();
  }
  // k = שיעור עם הרשמה נפרדת, או ההרשמה הכללית לסטודיו. about = השיעור שממנו הגיעו להרשמה הכללית
  function openRegister(k, about) {
    form(k.name, `<p>${k.general ? 'נרשמים לסטודיו, ואנחנו נחזור אליכם כדי להתאים שיעורים.' : `${esc(whenAges(k))}`}</p>
      <label>סוג ההרשמה<select id="f-kind" name="kind"><option value="trial">שיעור ניסיון</option><option value="regular">הרשמה קבועה</option></select></label>
      <div class="two">${field('שם הרוקד/ת', 'studentName', '', 'required maxlength="60" autocomplete="name"')}${field('גיל', 'age', '', 'type="number" inputmode="numeric" min="2" max="99" required')}</div>
      ${field('שם הורה (עד גיל 18)', 'contactName', '', 'maxlength="60"')}
      ${field('טלפון', 'phone', '', 'type="tel" required maxlength="20" autocomplete="tel" dir="ltr"')}
      ${area(k.general ? 'שיעורים שמעניינים אתכם, או הערה (לא חובה)' : 'הערה (לא חובה)', 'note', about ? `${about.name}, ${when(about)}` : '')}`, 'שליחת בקשה', async (v) => {
      v.studentName = v.studentName.trim(); v.contactName = v.contactName.trim(); v.age = +v.age;
      if (!v.studentName) return 'חסר שם.';
      if (!okPhone(v.phone)) return 'מספר הטלפון לא תקין.';
      if (v.age < 18 && !v.contactName) return 'עד גיל 18 צריך גם שם הורה.';
      if (!k.general && (v.age < k.ageMin || v.age > k.ageMax)) return `השיעור מיועד ל${ages(k)}. אפשר לסנן את המערכת לפי גיל.`;
      await S.register(Object.assign(v, { classId: k.id, className: k.name }));
      const p = info().phone, text = `שלום, שלחתי בקשה: ${v.kind === 'trial' ? 'שיעור ניסיון' : 'הרשמה'} ${k.general ? 'לסטודיו' : `ל${k.name}, ${when(k)}`}. שם: ${v.studentName}`;
      dlg.innerHTML = `<h2>${st.demo ? 'הבקשה נשמרה בהדגמה' : 'הבקשה נשלחה'}</h2>
        <p>${st.demo ? 'זו גרסת הדגמה, ולכן הבקשה לא הגיעה לסטודיו. היא מופיעה באזור הניהול בדפדפן הזה.' : k.general ? 'הסטודיו יחזור אליכם להמשך ההרשמה.' : 'המקום יישמר אחרי אישור של הסטודיו.'}</p>
        <div class="row" style="margin-top:18px">${p ? `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(p, text))}">שליחה גם בוואטסאפ</a>` : ''}<button data-act="close">סגירה</button></div>`;
    });
  }

  function openClass(k) {
    const x = k || { name: '', style: '', day: 0, time: '17:00', minutes: 60, ageMin: 6, ageMax: 10, level: 'מתחילים', capacity: 15, teacher: '', taken: 0 };
    form(k ? 'עריכת שיעור' : 'שיעור חדש', `${field('שם השיעור', 'name', x.name, 'required maxlength="60"')}
      <div class="two">${field('סגנון', 'style', x.style, 'required maxlength="40" list="styleOpts"')}${field('מורה', 'teacher', x.teacher, 'maxlength="60"')}</div>
      <datalist id="styleOpts">${Object.keys(STYLE_TEXT).map((s) => `<option value="${s}">`).join('')}</datalist>
      <div class="two"><label>יום<select id="f-day" name="day">${DAYS.map((d, i) => `<option value="${i}" ${i === x.day ? 'selected' : ''}>${d}</option>`).join('')}</select></label>${field('שעת התחלה', 'time', x.time, 'type="time" required')}</div>
      <div class="two">${field('משך בדקות', 'minutes', x.minutes, 'type="number" min="10" max="300" required')}${field('מספר מקומות', 'capacity', x.capacity, 'type="number" min="1" max="200" required')}</div>
      <div class="two">${field('מגיל', 'ageMin', x.ageMin, 'type="number" min="2" max="99" required')}${field('עד גיל (99 = ומעלה)', 'ageMax', x.ageMax, 'type="number" min="2" max="99" required')}</div>
      ${field('רמה', 'level', x.level, 'maxlength="40"')}
      <label class="check"><input type="checkbox" id="f-signup" name="signup" ${x.signup ? 'checked' : ''}><span>הרשמה נפרדת לשיעור הזה<small>כשזה כבוי, נרשמים לסטודיו בכללי.</small></span></label>`, 'שמירה', async (v) => {
      ['day', 'minutes', 'capacity', 'ageMin', 'ageMax'].forEach((n) => { v[n] = +v[n]; });
      v.signup = v.signup === 'on';
      v.name = v.name.trim(); v.style = v.style.trim();
      if (!v.name || !v.style) return 'חסרים שם או סגנון.';
      if (v.ageMin > v.ageMax) return 'טווח הגילים הפוך.';
      const now = k && st.classes.find((c) => c.id === k.id);
      await S.save('classes', k && k.id, Object.assign(v, { taken: now ? now.taken || 0 : 0 }));
      dlg.close(); toast('השיעור נשמר');
    });
  }
  // הרשמה כללית: בוחרים לאילו שיעורים התלמיד/ה מגיע/ה, וכך הוא/היא מופיע/ה בנוכחות
  function openAssign(r) {
    const cur = r.classIds || [], pending = r.status === 'pending';
    form(r.studentName, `<p>גיל ${esc(r.age)}${r.note ? ', ' + esc(r.note) : ''}</p><div>${classes().map((k) => `<label class="check"><input type="checkbox" name="cls" value="${esc(k.id)}" id="c-${esc(k.id)}" ${cur.includes(k.id) ? 'checked' : ''}><span>${esc(k.name)}<small>${esc(whenAges(k))}, ${left(k)} מקומות פנויים</small></span></label>`).join('') || '<p class="note">עוד אין שיעורים במערכת. אפשר לאשר עכשיו ולשבץ אחר כך.</p>'}</div>`, pending ? 'אישור ושמירה' : 'שמירה', async () => {
      const now = byId('registrations', r.id);
      if (!now) return 'ההרשמה כבר נמחקה.';
      await S.approve(now, [...dlg.querySelectorAll('[name=cls]:checked')].map((c) => c.value));
      dlg.close(); toast(pending ? 'אושר ונוסף לתלמידים' : 'השיבוץ נשמר');
    });
  }
  function openPost(p) {
    form(p ? 'עריכת הודעה' : 'הודעה חדשה', field('כותרת', 'title', p ? p.title : '', 'required maxlength="80"') + area('תוכן', 'text', p ? p.text : '', 1000), 'פרסום', async (v) => {
      await S.save('posts', p && p.id, { title: v.title.trim(), text: v.text.trim(), createdAt: p ? p.createdAt : Date.now() });
      dlg.close(); toast('ההודעה באתר');
    });
  }
  // ---------- שורת "רוצים אתר?" בתחתית: מי בנה, ואיך יוצרים קשר
  // כל סוג: שם, בדיקת תקינות, הודעת שגיאה, קישור
  const WAYS = {
    whatsapp: ['וואטסאפ', okPhone, 'מספר הוואטסאפ לא תקין.', (v) => wa(v, 'היי, ראיתי את האתר של סטודיו רויטל ואשמח לאתר משלי')],
    phone: ['טלפון', okPhone, 'מספר הטלפון לא תקין.', (v) => 'tel:' + v.replace(/[^\d+]/g, '')],
    email: ['מייל', (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'כתובת המייל לא תקינה.', (v) => 'mailto:' + v],
    instagram: ['אינסטגרם', (v) => /^[\w.]+$/.test(v), 'באינסטגרם כותבים רק שם משתמש, בלי קישור.', (v) => 'https://instagram.com/' + v],
    tiktok: ['טיקטוק', (v) => /^[\w.]+$/.test(v), 'בטיקטוק כותבים רק שם משתמש, בלי קישור.', (v) => 'https://www.tiktok.com/@' + v],
    leads: ['השארת פרטים', () => true, '', null],
    link: ['אתר', (v) => /^https:\/\/[^\s]+\.[^\s]+$/.test(v), 'קישור לאתר מתחיל ב־https://', (v) => v],
  };
  const credit = () => Object.assign({ name: '', ways: [] }, st.settings.find((x) => x.id === 'credit'));
  // לפי תקנון 2027, עד שהניהול שומר רשימה משלו ב־settings/holidays. until = ביום הזה יש שיעורים עד השעה הזו
  const HOLIDAYS = [['ראש השנה', '2026-09-11', '2026-09-13'], ['יום כיפור', '2026-09-20', '2026-09-21'], ['סוכות', '2026-09-25', '2026-10-03'], ['חנוכה', '2026-12-04', '2026-12-10'], ['פורים', '2027-03-23', '2027-03-24'], ['פסח', '2027-04-20', '2027-04-28'], ['ערב יום הזיכרון', '2027-05-12', '2027-05-12', '18:00'], ['שבועות', '2027-06-10', '2027-06-11']].map(([name, from, to, until = '']) => ({ name, from, to, until }));
  const holidays = () => ((st.settings.find((x) => x.id === 'holidays') || {}).list || HOLIDAYS).slice().sort((a, b) => a.from.localeCompare(b.from));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayText = (s) => { const [y, m, d] = s.split('-').map(Number); return `יום ${DAYS[new Date(y, m - 1, d).getDay()]} ${d}.${m}`; };
  const holidayText = (h) => dayText(h.from) + (h.to === h.from ? '' : ' עד ' + dayText(h.to)) + (h.until ? `, השיעורים יתקיימו עד השעה ${h.until}` : '');
  const isOff = (k, day) => holidays().some((h) => day >= h.from && day <= h.to && (!h.until || k.time >= h.until));
  // המועד האמיתי הקרוב של כל שיעור, בדילוג על חופשות
  function nextClass(list) {
    const now = new Date();
    for (let i = 0; i < 60; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), day = iso(d);
      const k = list.find((x) => x.day === d.getDay() && (i || mins(x.time) >= now.getHours() * 60 + now.getMinutes()) && !isOff(x, day));
      if (k) return { k, i, day };
    }
    return null;
  }
  let holId = 0;
  const holRow = (h) => { const n = ++holId; return `<div class="hol"><label>שם<input id="h-name-${n}" maxlength="60" value="${esc(h.name)}"></label><button type="button" data-act="delHol" aria-label="הסרת החופשה">✕</button><label>מתאריך<input type="date" id="h-from-${n}" value="${esc(h.from)}"></label><label>עד תאריך<input type="date" id="h-to-${n}" value="${esc(h.to)}"></label><label>שיעורים עד שעה<input type="time" id="h-until-${n}" value="${esc(h.until)}"></label></div>`; };
  function openHolidays() {
    form('חגים וחופשות', `<p class="note">שעה ממלאים רק אם יש שיעורים בחלק מהיום. ריק = אין שיעורים בכלל.</p><div id="holRows">${holidays().map(holRow).join('')}</div>
      <button type="button" data-act="addHol" style="justify-self:start">הוספת חופשה</button>`, 'שמירה', async () => {
      const list = [...dlg.querySelectorAll('.hol')].map((r) => { const [name, from, to, until] = [...r.querySelectorAll('input')].map((x) => x.value.trim()); return { name, from, to: to || from, until }; }).filter((h) => h.name || h.from);
      const bad = list.find((h) => !h.name || !h.from || h.to < h.from);
      if (bad) return !bad.name ? 'חסר שם לאחת החופשות.' : !bad.from ? `חסר תאריך ל${bad.name}.` : `התאריכים של ${bad.name} הפוכים.`;
      await S.save('settings', 'holidays', { list });
      dlg.close(); toast('החופשות נשמרו');
    });
  }
  const ways = () => credit().ways.filter((w) => WAYS[w.type] && WAYS[w.type][1](w.value));
  let wayId = 0;
  const isMail = WAYS.email[1];
  const leadsMail = () => (st.private.find((x) => x.id === 'leads') || {}).email || '';
  // בלי מסמך private/registrations הבקשות נשלחות למייל של הפניות. מייל ריק = כבוי.
  const regMail = () => { const d = st.private.find((x) => x.id === 'registrations'); return d ? d.email : leadsMail(); };
  // השליחה רצה כל כמה דקות, ולפעמים מתעכבת בשעות. יומיים בלי ריצה מוצלחת = משהו נעצר.
  const mailStopped = () => { const d = st.private.find((x) => x.id === 'mailer'); return d && regMail() + leadsMail() && Date.now() - d.okAt > 2 * 864e5 ? d.okAt : 0; };
  const mailWarning = () => (mailStopped() ? `<div class="warn" role="alert"><p><b>המיילים על הרשמות ופניות הפסיקו להישלח.</b> השליחה האחרונה שעבדה: ${new Date(mailStopped()).toLocaleDateString('he-IL')}. מה שהגיע מאז מופיע כאן בניהול.</p><p>פותחים את <a target="_blank" rel="noopener" href="https://github.com/ofeknave/KayDee/actions/workflows/studio-revital-mail.yml">עמוד השליחה ב־GitHub</a>. אם מופיע שם Enable workflow, לוחצים עליו.</p></div>` : '');
  function openRegMail() {
    form('מייל על בקשות הרשמה', `<p class="note">כשמישהו נרשם באתר, הפרטים נשלחים לכתובת הזו. רק מנהלים רואים אותה. ריק = לא נשלח מייל, והבקשות מופיעות רק בניהול.</p>${field('מייל לקבלת הבקשות', 'email', regMail(), 'type="email" maxlength="120" dir="ltr"')}`, 'שמירה', async (v) => {
      const email = v.email.trim();
      if (email && !isMail(email)) return 'כתובת המייל לא תקינה.';
      await S.save('private', 'registrations', { email });
      dlg.close(); toast(email ? 'הכתובת נשמרה' : 'המיילים על הרשמות כובו');
    });
  }
  const wayLabel = (type) => (type === 'leads' ? 'מייל לקבלת הפניות (רק מנהלים רואים)' : 'פרטים');
  const wayRow = (w) => { const n = ++wayId; return `<div class="way"><label>סוג<select id="w-type-${n}">${Object.keys(WAYS).map((k) => `<option value="${k}" ${k === w.type ? 'selected' : ''}>${WAYS[k][0]}</option>`).join('')}</select></label><label><span>${wayLabel(w.type)}</span><input id="w-value-${n}" dir="ltr" maxlength="120" value="${esc(w.value)}"></label><button type="button" data-act="delWay" aria-label="הסרת דרך הקשר">✕</button></div>`; };
  function openCredit() {
    const c = credit(), rows = c.ways.map((w) => (w.type === 'leads' ? { type: 'leads', value: leadsMail() } : w));
    form('שורת "רוצים אתר?"', `<p class="note">מופיעה בתחתית האתר, גלויה לכולם, ורק אם יש לפחות דרך קשר אחת. "השארת פרטים" פותחת ללקוח טופס של טלפון ומייל, והפניות מגיעות ללשונית "פניות".</p>${field('למי לפנות', 'name', c.name, 'maxlength="60"')}
      <div id="wayRows" style="display:grid;gap:12px">${(rows.length ? rows : [{ type: 'whatsapp', value: '' }]).map(wayRow).join('')}</div>
      <button type="button" data-act="addWay" style="justify-self:start">הוספת דרך קשר</button>`, 'שמירה', async (v) => {
      const list = [...dlg.querySelectorAll('.way')].map((r) => ({ type: r.querySelector('select').value, value: r.querySelector('input').value.trim() })).filter((w) => w.value || w.type === 'leads');
      list.forEach((w) => { if (w.type === 'instagram' || w.type === 'tiktok') w.value = w.value.replace(/^@/, ''); });
      const bad = list.find((w) => !WAYS[w.type][1](w.value));
      if (bad) return WAYS[bad.type][2];
      const leads = list.filter((w) => w.type === 'leads');
      if (leads.length > 1) return 'אפשר להוסיף "השארת פרטים" פעם אחת.';
      const mail = leads.length ? leads[0].value : null;
      if (mail && !isMail(mail)) return 'המייל לקבלת הפניות לא תקין.';
      try {
        // המייל נשמר במסמך פרטי, ולא בהגדרות שגלויות לכולם
        await S.saveCredit({ name: v.name.trim(), ways: list.map((w) => (w.type === 'leads' ? { type: 'leads', value: '' } : w)) }, mail);
      } catch (e) {
        if (e.code === 'permission-denied') return 'Firebase חסם את השמירה. צריך לעדכן שם את כללי האבטחה (Firestore ← Rules) לגרסה החדשה.';
        throw e;
      }
      dlg.close(); toast(list.length ? 'השורה מופיעה בתחתית האתר' : 'השורה הוסרה מהאתר');
    });
  }
  function openLead() {
    form('רוצים אתר משלכם?', `<p>השאירו טלפון או מייל ונחזור אליכם.</p>${field('שם', 'name', '', 'required maxlength="60" autocomplete="name"')}
      ${field('טלפון', 'phone', '', 'type="tel" maxlength="20" autocomplete="tel" dir="ltr"')}${field('מייל', 'email', '', 'type="email" maxlength="120" autocomplete="email" dir="ltr"')}
      ${area('איזה אתר אתם צריכים? (לא חובה)', 'note', '')}`, 'שליחה', async (v) => {
      Object.keys(v).forEach((k) => { v[k] = v[k].trim(); });
      if (!v.name) return 'חסר שם.';
      if (!v.phone && !v.email) return 'צריך טלפון או מייל כדי שנוכל לחזור אליכם.';
      if (v.phone && !okPhone(v.phone)) return 'מספר הטלפון לא תקין.';
      if (v.email && !isMail(v.email)) return 'כתובת המייל לא תקינה.';
      await S.addLead(v);
      dlg.innerHTML = `<h2>${st.demo ? 'הפנייה נשמרה בהדגמה' : 'קיבלנו, תודה'}</h2><p>${st.demo ? 'זו גרסת הדגמה, ולכן הפנייה לא נשלחה לאף אחד.' : 'נחזור אליכם בהקדם.'}</p><div class="row" style="margin-top:18px"><button data-act="close">סגירה</button></div>`;
    });
  }
  function renderCredit() {
    const c = credit(), list = ways();
    $('credit').hidden = !list.length;
    $('credit').innerHTML = `<span>רוצים אתר לעסק או לעצמכם? ${c.name ? 'דברו עם ' + esc(c.name) : 'דברו איתנו'}</span>` + list.map((w) => (w.type === 'leads' ? '<button data-act="lead">השארת פרטים</button>' : `<a href="${esc(WAYS[w.type][3](w.value))}" ${/^(phone|email)$/.test(w.type) ? '' : 'target="_blank" rel="noopener"'} aria-label="${esc(WAYS[w.type][0] + ' ' + w.value)}">${w.type === 'phone' || w.type === 'email' ? `<bdi dir="ltr">${esc(w.value)}</bdi>` : WAYS[w.type][0]}</a>`)).join('');
  }

  function openSettings() {
    const i = info();
    form('פרטי הסטודיו', field('טלפון / וואטסאפ', 'phone', i.phone, 'type="tel" dir="ltr" maxlength="20"') + field('כתובת מלאה, כולל עיר (מציגה מפה באתר)', 'address', i.address, 'maxlength="120"') + area('הוראות הגעה, חניה וכניסה (לא חובה)', 'directions', i.directions, 300)
      + field('שם משתמש באינסטגרם', 'instagram', i.instagram, 'dir="ltr" maxlength="60"') + area('משפט פתיחה באתר', 'about', i.about || ABOUT, 300) + area('מחירים', 'prices', i.prices), 'שמירה', async (v) => {
      Object.keys(v).forEach((n) => { v[n] = v[n].trim(); });
      v.instagram = v.instagram.replace(/^@/, '');
      if (v.phone && !okPhone(v.phone)) return 'מספר הטלפון לא תקין.';
      if (!/^[\w.]*$/.test(v.instagram)) return 'באינסטגרם כותבים רק שם משתמש, בלי קישור.';
      await S.save('settings', 'studio', v);
      dlg.close(); toast('הפרטים נשמרו');
    });
  }

  // ---------- האתר
  // לוח שבועי: ציר שעות מימין, עמודה לכל יום. רצף שעות ריק בכל הימים מצטמצם לפס דק.
  const HOUR = 84, GAP = 34;
  function hourRows(list) {
    const used = new Set();
    list.forEach((k) => { for (let h = Math.floor(mins(k.time) / 60); h * 60 < Math.min(1440, mins(k.time) + k.minutes); h++) used.add(h); });
    const first = Math.min(...used), last = Math.max(...used), rows = [];
    let y = 0;
    for (let h = first; h <= last; h++) {
      let end = h + 1;
      if (!used.has(h)) while (!used.has(end)) end++;
      const size = used.has(h) ? HOUR : end - h > 1 ? GAP : HOUR;
      rows.push({ from: h, to: end, y, size, gap: size === GAP });
      y += size; h = end - 1;
    }
    return { rows, height: y, at: (m) => { const r = rows.find((x) => m < x.to * 60) || rows[rows.length - 1]; return r.y + Math.min(1, (m - r.from * 60) / ((r.to - r.from) * 60)) * r.size; } };
  }
  // שיעורים חופפים באותו יום מוצגים זה לצד זה
  function lanes(day) {
    const out = [];
    let group = [], ends = [], until = -1;
    const flush = () => { group.forEach((g) => { g.of = ends.length; }); out.push(...group); group = []; ends = []; };
    day.forEach((k) => {
      const s = mins(k.time), e = s + Math.max(30, k.minutes);
      if (s >= until) flush();
      let i = ends.findIndex((x) => x <= s); if (i < 0) i = ends.length;
      ends[i] = e; until = Math.max(until, e); group.push({ k, i });
    });
    flush();
    return out;
  }
  let scrolled = false;
  function renderWeek() {
    const style = $('fStyle').value, age = +$('fAge').value, all = classes();
    const list = all.filter((k) => (!style || k.style === style) && (!age || (age >= k.ageMin && age <= k.ageMax)));
    $('weekNote').hidden = !list.some((k) => k.signup);
    if (!list.length) { $('week').innerHTML = `<p class="empty">${st.error ? esc(st.error) : !st.ready ? 'המערכת נטענת…' : all.length ? 'אין שיעור שמתאים לסינון. נסו סגנון או גיל אחר.' : 'מערכת השעות תעלה בקרוב.'}</p>`; return; }
    const t = hourRows(list), today = new Date().getDay(), days = DAYS.map((d, i) => i).filter((i) => i < 6 || all.some((k) => k.day === 6));
    const pad = (h) => String(h).padStart(2, '0') + ':00';
    const old = $('week').querySelector('.cal'), x = old ? old.scrollLeft : 0;
    $('week').innerHTML = `<div class="cal" tabindex="0" role="region" aria-label="לוח שיעורים שבועי"><div class="grid" style="--days:${days.length};--h:${t.height}px">
      <div class="corner"></div>${days.map((i) => `<h3 class="${i === today ? 'today' : ''}">${DAYS[i]}${i === today ? '<small>היום</small>' : ''}</h3>`).join('')}
      <div class="hours">${t.rows.map((r) => `<span style="top:${r.y}px">${r.gap ? '' : pad(r.from)}</span>`).join('')}</div>
      ${days.map((i) => `<div class="col ${i === today ? 'today' : ''}">${t.rows.map((r) => `<i class="${r.gap ? 'gap' : ''}" style="top:${r.y}px;height:${r.size}px"></i>`).join('')}${lanes(list.filter((k) => k.day === i)).map(({ k, i: n, of }) => {
        const y = t.at(mins(k.time)), h = Math.max(42, t.at(Math.min(1440, mins(k.time) + k.minutes)) - y);
        return `<button class="ev ${k.signup ? 'own' : ''}" data-act="info" data-id="${esc(k.id)}" style="top:${y}px;height:${h - 3}px;inset-inline-start:${(n / of) * 100}%;width:calc(${100 / of}% - 4px)" aria-label="${esc(`${k.name}, ${when(k)} עד ${endTime(k)}, ${ages(k)}`.replace(/, $/, ''))}"><b>${esc(k.name)}</b><span dir="ltr">${esc(k.time)}–${esc(endTime(k))}</span>${h >= 80 && (h >= 100 || k.name.length < 17) ? `<span>${esc(ages(k))}</span>` : ''}${k.signup && !left(k) ? '<span>מלא</span>' : ''}</button>`;
      }).join('')}</div>`).join('')}
    </div></div>`;
    const cal = $('week').firstElementChild;
    if (scrolled) cal.scrollLeft = x;
    else { // בטלפון הלוח נפתח על היום הנוכחי
      const h = cal.querySelector('h3.today');
      if (h) cal.scrollLeft -= cal.getBoundingClientRect().right - cal.querySelector('.corner').offsetWidth - h.getBoundingClientRect().right;
      scrolled = true;
    }
  }
  function renderSite() {
    const i = info(), all = classes(), styles = [...new Set(all.map((k) => k.style))];
    $('demo').hidden = !st.demo;
    $('about').textContent = i.about || ABOUT;
    const nx = nextClass(all), today = iso(new Date()), hs = holidays();
    $('next').innerHTML = nx ? `השיעור הקרוב <b>${esc(nx.k.name)}, ${esc(nx.i < 7 ? when(nx.k) : `${dayText(nx.day)} בשעה ${nx.k.time}`)}</b>` : '';
    $('holidays').hidden = !hs.length;
    $('holidayList').innerHTML = hs.map((h) => `<li class="${h.to < today ? 'past' : ''}"><b>${esc(h.name)}</b><span>${esc(holidayText(h))}</span>${h.to < today ? '<small>עבר</small>' : h.from <= today ? '<small class="now">עכשיו</small>' : ''}</li>`).join('');
    const cur = $('fStyle').value;
    $('fStyle').innerHTML = '<option value="">כל הסגנונות</option>' + styles.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    if (styles.includes(cur)) $('fStyle').value = cur;
    renderWeek();
    document.querySelectorAll('.join').forEach((b) => { b.hidden = !open(); });
    $('toWeek').classList.toggle('ghost', !!open());
    $('styles').hidden = !styles.length;
    $('styleList').innerHTML = styles.map((s) => { const n = all.filter((k) => k.style === s).length; return `<button data-act="style" data-id="${esc(s)}"><strong>${esc(s)}</strong><span>${esc(STYLE_TEXT[s] || '')}</span><span>${n === 1 ? 'שיעור אחד בשבוע' : n + ' שיעורים בשבוע'}</span></button>`; }).join('');
    $('posts').hidden = !st.posts.length;
    $('postList').innerHTML = st.posts.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 3).map((p) => `<article><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p><time>${new Date(p.createdAt).toLocaleDateString('he-IL')}</time></article>`).join('');
    $('contactBox').innerHTML = [
      i.phone && `<div><h3>טלפון</h3><p><a href="tel:${esc(i.phone.replace(/[^\d+]/g, ''))}" dir="ltr">${esc(i.phone)}</a></p><a class="btn" style="margin-top:10px" target="_blank" rel="noopener" href="${esc(wa(i.phone))}">וואטסאפ</a></div>`,
      i.prices && `<div><h3>מחירים</h3><p>${esc(i.prices)}</p></div>`,
      i.instagram && `<div><h3>אינסטגרם</h3><p><a target="_blank" rel="noopener" dir="ltr" href="https://instagram.com/${encodeURIComponent(i.instagram)}">@${esc(i.instagram)}</a></p></div>`,
    ].filter(Boolean).join('') || '<p>פרטי הקשר יתעדכנו בקרוב. בינתיים אפשר לשלוח בקשה דרך מערכת השעות.</p>';
    renderPlace(i); renderGallery();
  }

  function renderPlace(i) {
    const q = encodeURIComponent(i.address || ''), src = `https://www.google.com/maps?q=${q}&hl=he&z=16&output=embed`;
    $('location').hidden = !i.address;
    if (!i.address) return;
    $('address').textContent = i.address; $('directions').textContent = i.directions || '';
    $('waze').href = `https://waze.com/ul?q=${q}&navigate=yes`;
    $('gmaps').href = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    if ($('map').getAttribute('src') !== src) $('map').src = src; // לא לטעון את המפה מחדש בכל עדכון
  }

  // ---------- גלריה
  const MAX_PHOTOS = 60, PAGE = 12;
  let shown = PAGE, viewing = '', uploading = '';
  const isImg = (s) => /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(s || '');
  const gallery = () => st.gallery.filter((p) => isImg(p.thumb)).sort((a, b) => b.createdAt - a.createdAt);
  function renderGallery() {
    const all = gallery(), list = all.slice(0, shown), key = JSON.stringify(list.map((p) => [p.id, p.caption]));
    $('gallery').hidden = $('navGallery').hidden = !all.length;
    $('morePhotos').hidden = all.length <= shown;
    if ($('photos').dataset.key === key) return;
    $('photos').dataset.key = key;
    $('photos').innerHTML = list.map((p) => { const r = Math.min(2.2, Math.max(0.6, p.w / p.h || 1)); return `<button data-act="photo" data-id="${esc(p.id)}" style="--r:${r.toFixed(3)}" aria-label="${esc(p.caption || 'תמונה מהסטודיו')}, הגדלה"><img src="${p.thumb}" alt="" loading="lazy">${p.caption ? `<span>${esc(p.caption)}</span>` : ''}</button>`; }).join('');
  }
  const viewer = $('viewer'), big = new Map();
  async function openPhoto(id) {
    const all = gallery(), p = all.find((x) => x.id === id);
    if (!p) return;
    viewing = id;
    $('viewerImg').src = big.get(id) || p.thumb; $('viewerImg').alt = p.caption || 'תמונה מהסטודיו'; $('viewerText').textContent = p.caption || '';
    $('viewerImg').style.aspectRatio = `${p.w} / ${p.h}`; $('viewerImg').style.setProperty('--r', p.w / p.h || 1);
    $('viewerPrev').hidden = $('viewerNext').hidden = all.length < 2;
    if (!viewer.open) viewer.showModal();
    if (!big.has(id)) {
      const full = await S.photo(id).catch(() => '');
      if (isImg(full)) { big.set(id, full); if (viewing === id) $('viewerImg').src = full; }
    }
  }
  function stepPhoto(n) { const all = gallery(), i = all.findIndex((p) => p.id === viewing); if (all.length) openPhoto(all[(i + n + all.length) % all.length].id); }
  viewer.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') stepPhoto(1); if (e.key === 'ArrowRight') stepPhoto(-1); });
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  let touchX = null;
  viewer.addEventListener('touchstart', (e) => { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  viewer.addEventListener('touchend', (e) => { if (touchX === null) return; const d = e.changedTouches[0].clientX - touchX; if (Math.abs(d) > 50) stepPhoto(d > 0 ? 1 : -1); });

  // הקטנה ל־JPEG. הציור מחדש גם מוחק את פרטי הצילום שבקובץ, כמו מיקום.
  function shrink(img, side, limit) {
    const c = document.createElement('canvas');
    for (let s = side; s > 200; s = Math.round(s * 0.8)) {
      const k = Math.min(1, s / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.84, 0.74, 0.62]) { const d = c.toDataURL('image/jpeg', q); if (d.length <= limit) return { d, w: c.width, h: c.height }; }
    }
    throw new Error('too big');
  }
  async function readPhoto(file) {
    const url = URL.createObjectURL(file), img = new Image();
    try {
      img.src = url; await img.decode();
      const full = shrink(img, 1600, 900000), thumb = shrink(img, 640, 80000);
      return { full: full.d, thumb: thumb.d, w: full.w, h: full.h };
    } finally { URL.revokeObjectURL(url); }
  }
  const showUpload = (t) => { uploading = t; if (!$('manage').hidden) renderManage(); };
  async function uploadPhotos(files) {
    const room = MAX_PHOTOS - st.gallery.length, list = files.slice(0, Math.max(0, room));
    let done = 0, unread = 0, error = files.length > list.length ? `אפשר עד ${MAX_PHOTOS} תמונות בגלריה. ` : '';
    for (const f of list) {
      showUpload(`מעלים תמונה ${done + unread + 1} מתוך ${list.length}…`);
      let p;
      try { p = await readPhoto(f); } catch (e) { unread++; continue; }
      try { await S.addPhoto(p); done++; } catch (e) {
        console.error(e);
        error += e.code === 'permission-denied' ? RULES : 'ההעלאה נעצרה. בדקו את החיבור ונסו שוב.'; break;
      }
    }
    if (unread) error += `${unread === 1 ? 'קובץ אחד לא נקרא' : unread + ' קבצים לא נקראו'}. אפשר להעלות JPG, PNG או WebP.`;
    showUpload(''); 
    if (done) toast(done === 1 ? 'התמונה עלתה לאתר' : `${done} תמונות עלו לאתר`);
    galleryError = error; if (!$('manage').hidden) renderManage();
  }
  const RULES = 'Firebase חוסם את הגלריה. צריך לעדכן שם את כללי האבטחה (Firestore ← Rules) לגרסה החדשה, ואז לרענן כאן. ';
  let galleryError = '';
  function pickPhotos() {
    const f = document.createElement('input');
    f.type = 'file'; f.multiple = true; f.accept = 'image/jpeg,image/png,image/webp'; f.hidden = true; f.id = 'photoFiles';
    f.onchange = () => { const l = [...f.files]; f.remove(); if (l.length) uploadPhotos(l); };
    const old = $('photoFiles'); if (old) old.remove();
    document.body.append(f); f.click();
  }
  function openCaption(id) {
    const p = byId('gallery', id);
    form('כיתוב לתמונה', `<img class="cap" src="${p.thumb}" alt="">${field('כיתוב (לא חובה)', 'caption', p.caption, 'maxlength="80"')}`, 'שמירה', async (v) => { const now = byId('gallery', id); if (!now) return 'התמונה כבר נמחקה.'; await S.save('gallery', id, Object.assign(S.body(now), { caption: v.caption.trim() })); dlg.close(); toast('הכיתוב נשמר'); });
  }

  // ---------- ניהול
  const btn = (act, id, text, cls = '') => `<button class="${cls}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
  const person = (r) => `<h3>${esc(r.studentName)}, גיל ${esc(r.age)}</h3><p>${esc(className(r))}</p><p class="note">${r.kind === 'trial' ? 'שיעור ניסיון' : 'הרשמה קבועה'}${r.contactName ? ', הורה: ' + esc(r.contactName) : ''}, <span dir="ltr">${esc(r.phone)}</span></p>${r.note ? `<p>${esc(r.note)}</p>` : ''}`;
  const TABS = {
    requests: ['בקשות', () => st.registrations.filter((r) => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt).map((r) => {
      const k = st.classes.find((x) => x.id === r.classId), full = k && !k.general && !left(k);
      return `<div class="item"><div>${person(r)}${full ? '<p class="err">השיעור כבר מלא</p>' : ''}</div><div class="row">${btn('approve', r.id, r.classId === 'studio' ? 'אישור ושיבוץ' : full ? 'אישור מעל המכסה' : 'אישור', 'main')}<a class="btn" style="background:none;color:inherit;border-color:currentColor" target="_blank" rel="noopener" href="${esc(wa(r.phone))}">וואטסאפ</a>${btn('delReg', r.id, 'דחייה')}</div></div>`;
    }).join('') || '<p class="empty">אין בקשות שמחכות לאישור.</p>'],
    students: ['תלמידים', () => st.registrations.filter((r) => r.status === 'approved').sort((a, b) => a.studentName.localeCompare(b.studentName, 'he')).map((r) => `<div class="item"><div>${person(r)}</div><div class="row">${r.classId === 'studio' ? btn('assign', r.id, 'שיבוץ לשיעורים') : ''}${btn('delReg', r.id, 'הסרה')}</div></div>`).join('') || '<p class="empty">עוד אין תלמידים. אחרי שמאשרים בקשה, התלמיד/ה מופיע/ה כאן.</p>'],
    attendance: ['נוכחות', () => {
      const all = classes(), k = all.find((x) => x.id === attClass) || all.find((x) => x.day === new Date().getDay()) || all[0];
      if (!k) return '<p class="empty">קודם מוסיפים שיעור.</p>';
      if (attClass !== k.id) { attClass = k.id; attDate = ''; }
      attDate = attDate || lastDate(k.day);
      const people = st.registrations.filter((r) => S.inClass(r, k.id) && r.status === 'approved');
      const present = (st.attendance.find((a) => a.id === k.id + '_' + attDate) || {}).present || [];
      return `<div class="two"><label>שיעור<select id="attClass">${all.map((x) => `<option value="${esc(x.id)}" ${x.id === k.id ? 'selected' : ''}>${esc(x.name)}, ${esc(when(x))}</option>`).join('')}</select></label><label>תאריך<input id="attDate" type="date" value="${esc(attDate)}"></label></div>
        <h3 style="margin-block:20px 8px">נכחו ${people.filter((r) => present.includes(r.id)).length} מתוך ${people.length}</h3>
        ${people.map((r) => `<label class="check"><input type="checkbox" id="p-${esc(r.id)}" data-present="${esc(r.id)}" ${present.includes(r.id) ? 'checked' : ''}>${esc(r.studentName)}</label>`).join('') || '<p class="empty">אין תלמידים מאושרים בשיעור הזה.</p>'}`;
    }],
    leads: ['פניות', () => st.leads.slice().sort((a, b) => b.createdAt - a.createdAt).map((l) => `<div class="item"><div><h3>${esc(l.name)}</h3><p>${[l.phone, l.email].filter(Boolean).map((x) => `<bdi dir="ltr">${esc(x)}</bdi>`).join(', ')}</p>${l.note ? `<p>${esc(l.note)}</p>` : ''}<p class="note">${new Date(l.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}${l.mailedAt ? ', נשלח במייל' : ''}</p></div><div class="row">${l.phone ? `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(l.phone))}">וואטסאפ</a>` : ''}${l.email ? `<a class="btn" href="mailto:${esc(encodeURIComponent(l.email))}">מייל</a>` : ''}${btn('delLead', l.id, 'מחיקה')}</div></div>`).join('') || '<p class="empty">עוד אין פניות של אנשים שרוצים אתר.</p>'],
    classes: ['שיעורים', () => `${ttError ? `<p class="err" role="alert">מערכת 2027 לא נטענה. הסיבה: <bdi dir="ltr">${esc(ttError)}</bdi></p>` : ''}<div class="row" style="margin-bottom:16px">${btn('newClass', '', 'שיעור חדש', 'main')}${st.settings.some((x) => x.id === 'timetable') ? '' : btn('timetable', '', 'טעינת מערכת 2027')}${classes().length ? '' : btn('sample', '', 'טעינת מערכת לדוגמה')}</div>${general() ? `<div class="item"><div><h3>הרשמה כללית לסטודיו</h3><p class="note">${open() ? 'פתוחה: כפתור ההרשמה מופיע באתר' : 'סגורה: אי אפשר להירשם לסטודיו דרך האתר'}</p></div>${btn('toggleGeneral', '', open() ? 'סגירת ההרשמה' : 'פתיחת ההרשמה')}</div>` : ''}` + classes().map((k) => `<div class="item"><div><h3>${esc(k.name)}</h3><p>${esc(whenAges(k))}${k.teacher ? ', ' + esc(k.teacher) : ''}</p><p class="note">${k.taken || 0} מתוך ${esc(k.capacity)} מקומות תפוסים${k.signup ? ', הרשמה נפרדת' : ''}</p></div><div class="row">${btn('editClass', k.id, 'עריכה')}${btn('delClass', k.id, 'מחיקה')}</div></div>`).join('')],
    posts: ['הודעות', () => btn('newPost', '', 'הודעה חדשה', 'main') + '<div style="margin-top:16px">' + (st.posts.slice().sort((a, b) => b.createdAt - a.createdAt).map((p) => `<div class="item"><div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div><div class="row">${btn('editPost', p.id, 'עריכה')}${btn('delPost', p.id, 'מחיקה')}</div></div>`).join('') || '<p class="empty">שלוש ההודעות האחרונות מוצגות בראש האתר.</p>') + '</div>'],
    gallery: ['גלריה', () => `<div class="row" style="margin-bottom:12px"><button class="main" data-act="pickPhotos" ${uploading ? 'disabled' : ''}>העלאת תמונות</button>${uploading ? `<span role="status">${esc(uploading)}</span>` : ''}</div><p class="note">אפשר לבחור כמה תמונות יחד. הן גלויות לכל מי שנכנס לאתר, אז לפני שמעלים תמונה של ילדים צריך אישור מההורים.</p>${galleryError || st.galleryBlocked ? `<p class="err" role="alert" style="margin-top:12px">${esc(galleryError || RULES)}</p>` : ''}<div class="shots">${gallery().map((p) => `<div><img src="${p.thumb}" alt="${esc(p.caption || 'תמונה בלי כיתוב')}"><p>${esc(p.caption)}</p><div class="row">${btn('caption', p.id, 'כיתוב')}${btn('delPhoto', p.id, 'מחיקה')}</div></div>`).join('') || '<p class="empty">עוד אין תמונות, ולכן הגלריה לא מופיעה באתר.</p>'}</div>`],
    settings: ['פרטי הסטודיו', () => { const i = info(); return [['טלפון', i.phone], ['כתובת (עם מפה)', i.address], ['הוראות הגעה', i.directions], ['אינסטגרם', i.instagram], ['משפט פתיחה', i.about || ABOUT], ['מחירים', i.prices]].map(([a, b]) => `<div class="item"><div><h3>${a}</h3><p style="white-space:pre-line">${b ? esc(b) : 'עוד לא מולא, ולכן לא מופיע באתר'}</p></div></div>`).join('') + btn('settings', '', 'עריכת הפרטים', 'main') + `<div class="item" style="margin-top:28px"><div><h3>חגים וחופשות</h3><p>${esc(holidays().map((h) => h.name).join(', ')) || 'עוד אין חופשות, ולכן הרשימה לא מופיעה באתר'}</p></div><div class="row">${btn('holidays', '', 'עריכת החופשות')}</div></div><div class="item"><div><h3>מייל על בקשות הרשמה</h3><p>${regMail() ? `נשלח אל <bdi dir="ltr">${esc(regMail())}</bdi>` : 'כבוי. הבקשות מופיעות רק בלשונית "בקשות"'}</p></div><div class="row">${btn('regMail', '', 'שינוי הכתובת')}</div></div>` + `<div class="item"><div><h3>שורת "רוצים אתר?" בתחתית האתר</h3><p>${ways().length ? esc([credit().name, ...ways().map((w) => WAYS[w.type][0] + (w.type === 'leads' ? (leadsMail() ? ' (פניות נשלחות אל ' + leadsMail() + ')' : ' (בלי מייל)') : ': ' + w.value))].filter(Boolean).join(', ')) : 'עוד אין דרכי קשר, ולכן השורה לא מופיעה'}</p></div><div class="row">${btn('credit', '', 'עריכה והוספת דרכי קשר')}</div></div>`; }],
  };
  function renderManage() {
    const m = $('manage');
    if (!st.admin) {
      if (st.demo) m.innerHTML = '<h2>אזור הניהול</h2><p style="margin-block:14px">בגרסת ההדגמה אין סיסמה. אחרי חיבור ל־Firebase נכנסים כאן עם מייל וסיסמה.</p><button class="main" data-act="demoLogin">כניסה להדגמה</button>';
      else if (st.signedIn) m.innerHTML = '<h2>אין הרשאת ניהול</h2><p style="margin-block:14px">החשבון הזה לא מוגדר כמנהל/ת.</p><button data-act="logout">יציאה</button>';
      else if (!$('loginForm')) m.innerHTML = `<h2>כניסה לניהול</h2><form id="loginForm" style="max-width:420px;margin-inline:0">${field('מייל', 'email', '', 'type="email" required autocomplete="username" dir="ltr"')}${field('סיסמה', 'password', '', 'type="password" required autocomplete="current-password" dir="ltr"')}<p class="err" role="alert"></p><button class="main">כניסה</button></form>`;
      return;
    }
    const n = st.registrations.filter((r) => r.status === 'pending').length, sc = m.querySelector('.tabs'), x = sc ? sc.scrollLeft : 0;
    m.innerHTML = `<div class="head" style="margin:0 auto"><h2>ניהול הסטודיו</h2><div class="row"><a class="btn" href="#schedule">לאתר</a><button data-act="logout">יציאה</button></div></div><div class="tabs">${Object.keys(TABS).filter((k) => k !== 'leads' || tab === 'leads' || st.leads.length || ways().some((w) => w.type === 'leads')).map((k) => `<button data-act="tab" data-id="${k}" aria-pressed="${k === tab}">${TABS[k][0]}${k === 'requests' && n ? ` (${n})` : k === 'leads' && st.leads.length ? ` (${st.leads.length})` : ''}</button>`).join('')}</div>${mailWarning()}<div>${TABS[tab][1]()}</div>`;
    m.querySelector('.tabs').scrollLeft = x;
  }

  const byId = (col, id) => st[col].find((x) => x.id === id);
  const ACTS = {
    close: () => dlg.close(),
    photo: openPhoto, photoStep: (n) => stepPhoto(+n), closeViewer: () => viewer.close(),
    morePhotos: () => { shown += PAGE; renderGallery(); },
    pickPhotos, caption: openCaption,
    delPhoto: (id) => ask('מחיקת תמונה', 'התמונה תימחק מהאתר ואי אפשר לשחזר אותה.', 'מחיקה', () => S.removePhoto(id)),
    info: (id) => openInfo(byId('classes', id)),
    register: (id) => openRegister(byId('classes', id)),
    join: (id) => { if (open()) openRegister(open(), id && byId('classes', id)); },
    style: (id) => { $('fStyle').value = id; $('fAge').value = ''; renderWeek(); $('schedule').scrollIntoView(); },
    demoLogin: () => S.login(), logout: () => run(S.logout()),
    tab: (id) => { tab = id; renderManage(); },
    approve: (id) => { const r = byId('registrations', id); if (r.classId === 'studio') openAssign(r); else run(S.approve(r), 'אושר ונוסף לשיעור'); },
    assign: (id) => openAssign(byId('registrations', id)),
    toggleGeneral: () => { const g = general(); run(S.save('classes', g.id, Object.assign(S.body(g), { open: !g.open })), g.open ? 'ההרשמה לסטודיו נסגרה' : 'ההרשמה לסטודיו פתוחה'); },
    delReg: (id) => { const r = byId('registrations', id), p = r.status === 'pending'; ask(p ? 'דחיית הבקשה' : 'הסרה מהשיעור', `הפרטים של ${r.studentName} יימחקו ואי אפשר לשחזר אותם.`, p ? 'דחייה ומחיקה' : 'הסרה', () => S.removeReg(r)); },
    newClass: () => openClass(), editClass: (id) => openClass(byId('classes', id)),
    delClass: (id) => {
      const k = byId('classes', id), n = st.registrations.filter((r) => S.inClass(r, id)).length;
      if (n) return toast(`יש בשיעור ${n} תלמידים או בקשות. קודם מסירים אותם.`);
      ask('מחיקת שיעור', `${k.name}, ${when(k)} יימחק מהמערכת.`, 'מחיקה', () => S.remove('classes', id));
    },
    timetable: () => {
      const plan = S.timetablePlan(), add = plan.filter((p) => p.isNew), longer = plan.filter((p) => p.longer);
      ask('טעינת מערכת 2027', (add.length ? `יתווספו ${add.length} שיעורים לפי הטבלה. ` : '') + longer.map((p) => `האורך של ${p.data.name} (${when(p.data)}) יתעדכן ל־${p.data.minutes} דקות. `).join('') + 'שאר השיעורים שכבר הזנתם לא ישתנו.', 'טעינה', () => S.loadTimetable());
    },
    sample: () => run(S.loadSample(), 'המערכת לדוגמה נטענה'),
    newPost: () => openPost(), editPost: (id) => openPost(byId('posts', id)),
    delPost: (id) => ask('מחיקת הודעה', byId('posts', id).title, 'מחיקה', () => S.remove('posts', id)),
    settings: openSettings, credit: openCredit, lead: openLead,
    delLead: (id) => ask('מחיקת פנייה', `הפרטים של ${byId('leads', id).name} יימחקו ואי אפשר לשחזר אותם.`, 'מחיקה', () => S.remove('leads', id)),
    holidays: openHolidays, regMail: openRegMail,
    delHol: (id, b) => b.closest('.hol').remove(),
    addHol: () => { $('holRows').insertAdjacentHTML('beforeend', holRow({ name: '', from: '', to: '', until: '' })); $('holRows').lastElementChild.querySelector('input').focus(); },
    delWay: (id, b) => b.closest('.way').remove(),
    addWay: () => { $('wayRows').insertAdjacentHTML('beforeend', wayRow({ type: 'phone', value: '' })); $('wayRows').lastElementChild.querySelector('select').focus(); },
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACTS[b.dataset.act](b.dataset.id, b); });
  $('fStyle').onchange = renderWeek; $('fAge').oninput = renderWeek;
  dlg.addEventListener('change', (e) => { const r = e.target.closest('.way'); if (r && e.target.tagName === 'SELECT') r.querySelector('span').textContent = wayLabel(e.target.value); });
  $('manage').addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'attClass') { attClass = t.value; attDate = ''; renderManage(); }
    if (t.id === 'attDate' && t.value) { attDate = t.value; renderManage(); }
    if (t.dataset.present) {
      const id = attClass + '_' + attDate, old = byId('attendance', id), set = new Set(old ? old.present : []);
      if (t.checked) set.add(t.dataset.present); else set.delete(t.dataset.present);
      run(S.save('attendance', id, { classId: attClass, date: attDate, present: [...set] })).then((ok) => { if (!ok) renderManage(); });
    }
  });
  $('manage').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target)), err = e.target.querySelector('.err');
    try { await S.login(v.email.trim(), v.password); } catch (x) { err.textContent = x.code === 'auth/network-request-failed' ? 'אין חיבור לאינטרנט.' : 'המייל או הסיסמה שגויים.'; }
  });

  // ---------- מוזיקת רקע
  // דפדפנים חוסמים צליל לפני לחיצה, ולכן אם הניגון המיידי נחסם השיר מתחיל בלחיצה הראשונה בדף
  const song = $('song'), music = $('music'), PREF = 'studio-revital:music';
  let wanted = true;
  try { wanted = localStorage.getItem(PREF) !== 'off'; } catch (e) { /* אין שמירה: ברירת המחדל */ }
  song.volume = 0.35;
  const play = () => song.play().catch(() => {});
  const show = () => { music.setAttribute('aria-pressed', String(!song.paused)); document.body.classList.toggle('playing', !song.paused); };
  song.onplay = song.onpause = show;
  const first = (e) => { if (wanted && song.paused && !music.contains(e.target)) play(); };
  ['click', 'keydown'].forEach((n) => document.addEventListener(n, first));
  music.onclick = () => {
    wanted = song.paused;
    try { localStorage.setItem(PREF, wanted ? 'on' : 'off'); } catch (e) { /* לא נשמר */ }
    if (wanted) song.play().catch(() => toast('השיר לא נטען. בדקו את החיבור ונסו שוב.')); else song.pause();
  };
  // לא ממשיכים לנגן כשעוברים לאפליקציה או ללשונית אחרת
  let resume = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { resume = !song.paused; song.pause(); } else if (resume && wanted) play(); });
  if (wanted) play();

  // ברק שעובר על הלוגו: בכניסה, ובכל מעבר עכבר או לחיצה
  const logo = $('heroLogo'), gleam = () => logo.classList.add('gleam');
  logo.addEventListener('animationend', (e) => { if (e.animationName === 'gleam') logo.classList.remove('gleam'); });
  logo.onpointerenter = logo.onclick = gleam;
  setTimeout(gleam, 700);

  function route() {
    const m = location.hash === '#manage', was = !$('manage').hidden;
    $('site').hidden = m; $('manage').hidden = !m;
    if (m) { renderManage(); scrollTo(0, 0); } else if (was) { const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
  }
  // מערכת 2027 נטענת לבד, פעם אחת, בכניסה הראשונה של הניהול. אחר כך settings/timetable מסמן שהיא כבר נטענה, ושיעור שנמחק לא יחזור.
  let ttStarted = false;
  async function autoTimetable() {
    if (ttStarted || st.demo || !st.admin || !st.ready || st.error) return;
    ttStarted = true;
    try {
      const work = (async () => { if (await S.timetableLoaded()) return false; await S.loadTimetable(); return true; })();
      if (await Promise.race([work, new Promise((r, no) => setTimeout(() => no({ code: 'timeout' }), 20000))])) toast('מערכת 2027 נטענה לאתר');
      ttError = '';
    } catch (e) { console.error(e); ttError = e.code || e.message || 'unknown'; }
    if (!$('manage').hidden) renderManage();
  }
  S.subscribe(autoTimetable);
  S.subscribe(() => { renderSite(); renderCredit(); if (!$('manage').hidden) renderManage(); });
  addEventListener('hashchange', route);
  renderSite(); route(); S.start();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
