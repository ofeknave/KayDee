import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };

// ---------- מה אפשר לערוך. כל שדה: [נתיב, תווית, סוג, אפשרויות]
const T = 'text', A = 'area';
const TABS = [
  { id: 'ad', label: 'מודעה קופצת', intro: 'חלון שקופץ למי שנכנס לאתר. השינוי מופיע ללקוחות אחרי לחיצה על "שמירה ופרסום".', fields: [
    ['ad.on', 'המודעה פעילה', 'check'],
    ['ad.title', 'כותרת', T, { max: 60, place: 'למשל: 20% הנחה עד סוף החודש' }],
    ['ad.text', 'טקסט', A, { max: 400 }],
    ['ad.image', 'תמונה', 'image', { hint: 'לא חובה. תמונה לרוחב נראית הכי טוב.' }],
    ['ad.button', 'טקסט הכפתור', T, { max: 30, place: 'למשל: אני רוצה', hint: 'אם נשאר ריק, אין כפתור.' }],
    ['ad.target', 'לאן הכפתור מוביל', 'pick', { list: [['contact', 'לטופס יצירת הקשר'], ['whatsapp', 'לוואטסאפ שלך'], ['url', 'לקישור אחר']] }],
    ['ad.url', 'קישור', T, { ltr: true, place: 'https://', when: (c) => c.ad.target === 'url' }],
    ['ad.coupon', 'קוד קופון', 'pick', { hint: 'לחיצה על הכפתור ממלאת ללקוח את הקוד הזה. קודים מוסיפים בלשונית "קופונים".', when: (c) => c.ad.target !== 'url', list: (c) => {
      const codes = c.coupons.filter((x) => x.code).map((x) => [x.code, x.code + (x.gives ? ': ' + x.gives : '')]), now = c.ad.coupon;
      return [['', 'בלי קופון'], ...codes, ...(now && !codes.some(([v]) => v === now) ? [[now, now + ' (לא קיים)']] : [])];
    } }],
    ['ad.every', 'כמה פעמים כל מבקר רואה אותה', 'pick', { list: [['day', 'פעם ביום'], ['once', 'פעם אחת בלבד'], ['always', 'בכל כניסה לאתר']] }],
    ['ad.delay', 'אחרי כמה שניות היא קופצת', 'number', { min: 0, most: 60 }],
    ['ad.from', 'מתאריך', 'date', { hint: 'לא חובה.' }],
    ['ad.until', 'עד תאריך (כולל)', 'date', { hint: 'לא חובה. אחרי התאריך היא נעלמת לבד.' }],
  ] },
  { id: 'coupons', label: 'קופונים', intro: 'לקוח שמקליד בטופס קוד נכון, הקוד וההטבה נרשמים בפנייה שלו במייל ובוואטסאפ. קוד שגוי, כבוי או שפג תוקפו לא מתקבל.', fields: [
    ['coupons', 'הקודים', 'list', { one: 'קוד', name: (x) => x.code && x.code + (x.on ? '' : ' (כבוי)'), fresh: { code: '', gives: '', on: true, until: '' }, fields: [
      ['on', 'הקוד פעיל', 'check'],
      ['code', 'הקוד', T, { max: 20, code: true, ltr: true, place: 'SS100', hint: 'אותיות, מספרים ומקף. אין הבדל בין אותיות גדולות לקטנות.' }],
      ['gives', 'מה הקוד נותן', T, { max: 60, place: 'למשל: 10% הנחה', hint: 'הלקוח רואה את זה כשהקוד מתקבל.' }],
      ['until', 'בתוקף עד (כולל)', 'date', { hint: 'לא חובה.' }],
    ] }],
  ] },
  { id: 'main', label: 'ראשי ופרטי קשר', fields: [
    ['name', 'שם העסק', T, { max: 30, need: true }],
    ['hero.title', 'הכותרת בראש האתר', T, { max: 90 }],
    ['hero.button', 'הכפתור הראשי', T, { max: 24, need: true }],
    ['hero.link', 'הקישור שמתחתיו', T, { max: 40 }],
    ['whatsapp', 'מספר וואטסאפ לפניות', T, { ltr: true, phone: true, hint: 'ריק: כפתור הוואטסאפ לא מופיע.' }],
    ['phone', 'טלפון לשיחות', T, { ltr: true, phone: true, hint: 'לא חובה. מופיע ליד הטופס.' }],
    ['email', 'מייל שמופיע באתר', T, { ltr: true, hint: 'הפניות מהטופס ממשיכות להגיע לחשבון Google שלך, גם אם משנים כאן.' }],
    ['contact.title', 'הכותרת של טופס הקשר', T, { max: 60 }],
    ['contact.text', 'הטקסט מתחתיה', A, { max: 200 }],
    [null, 'אילו חלקים מופיעים באתר', 'title'],
    ['show.works', 'עבודות', 'check'], ['show.try', 'דוגמאות לאתרים', 'check'], ['show.services', 'שירותים', 'check'], ['show.process', 'תהליך העבודה', 'check'], ['show.faq', 'שאלות נפוצות', 'check'],
  ] },
  { id: 'works', label: 'עבודות', fields: [
    ['works.title', 'כותרת', T, { max: 60 }], ['works.text', 'טקסט', A, { max: 200 }],
    ['works.items', 'העבודות', 'list', { one: 'עבודה', name: (x) => x.title, hint: 'העבודה הראשונה מופיעה בגדול.', fresh: { title: '', kind: '', text: '', points: [], image: '', phone: '', url: '', urlText: 'לאתר' }, fields: [
      ['title', 'שם', T, { max: 60 }], ['kind', 'סוג', T, { max: 40, place: 'למשל: אתר תדמית' }], ['text', 'תיאור', A, { max: 400 }],
      ['points', 'נקודות, אחת בכל שורה', 'lines'],
      ['image', 'צילום מסך מהמחשב', 'image'], ['phone', 'צילום מסך מהטלפון', 'image', { hint: 'מספיק אחד מהשניים.' }],
      ['url', 'קישור', T, { ltr: true, place: 'https://' }], ['urlText', 'טקסט הקישור', T, { max: 24 }],
    ] }],
    ['works.fine', 'הערה קטנה בתחתית', T, { max: 120 }],
  ] },
  { id: 'services', label: 'שירותים', fields: [
    ['services.title', 'כותרת', T, { max: 60 }], ['services.text', 'טקסט', A, { max: 200 }],
    ['services.groups', 'קבוצות', 'list', { one: 'קבוצה', name: (x) => x.title, fresh: { title: '', items: [] }, fields: [
      ['title', 'שם הקבוצה', T, { max: 40 }],
      ['items', 'שירותים', 'list', { one: 'שירות', name: (x) => x.name, fresh: { name: '', text: '' }, fields: [['name', 'שם', T, { max: 40 }], ['text', 'תיאור', A, { max: 200 }]] }],
    ] }],
  ] },
  { id: 'demo', label: 'דוגמאות', intro: 'כאן משנים את הכותרת של אזור הדוגמאות. שש הדוגמאות עצמן לא נערכות מכאן.', fields: [['demo.title', 'כותרת', T, { max: 60 }], ['demo.text', 'טקסט', A, { max: 300 }]] },
  { id: 'process', label: 'תהליך', fields: [
    ['process.title', 'כותרת', T, { max: 60 }], ['process.text', 'טקסט', A, { max: 200 }],
    ['process.steps', 'שלבים', 'list', { one: 'שלב', name: (x) => x.title, fresh: { title: '', text: '' }, fields: [['title', 'שם', T, { max: 40 }], ['text', 'תיאור', A, { max: 300 }]] }],
    ['process.incTitle', 'כותרת הרשימה', T, { max: 60 }], ['process.inc', 'מה כלול בכל אתר, פריט בכל שורה', 'lines'],
  ] },
  { id: 'faq', label: 'שאלות', fields: [
    ['faq.title', 'כותרת', T, { max: 60 }],
    ['faq.items', 'שאלות ותשובות', 'list', { one: 'שאלה', name: (x) => x.q, fresh: { q: '', a: '' }, fields: [['q', 'שאלה', T, { max: 120 }], ['a', 'תשובה', A, { max: 1000 }]] }],
  ] },
];

// ---------- מצב
let content, savedJson = '', tab = TABS[0], busy = false;
const dirty = () => content && JSON.stringify(content) !== savedJson;
const say = (text, bad) => { $('state').textContent = text; $('state').classList.toggle('bad', !!bad); };

let drawing;
function preview() {
  clearTimeout(drawing);
  drawing = setTimeout(() => { const w = $('frame').contentWindow; if (w && w.previewSite) w.previewSite(content, tab.id === 'ad'); }, 150);
}
$('frame').addEventListener('load', () => { if (content) preview(); });
function changed() {
  $('save').disabled = busy || !dirty();
  if (!busy) say(dirty() ? 'יש שינויים שעוד לא פורסמו' : 'הכול מפורסם');
  preview();
}
const walk = (root, path) => { const keys = path.split('.'), last = keys.pop(); return [keys.reduce((o, k) => o[k], root), last]; };

// ---------- תמונות: מוקטנות בדפדפן, ונשמרות רק בלחיצה על שמירה
const MAX = 700000; // מסמך ב־Firestore מוגבל למיליון תווים
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  for (const [side, q] of [[1600, .85], [1400, .78], [1100, .72], [900, .6]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/webp', q);
    if (!out.startsWith('data:image/webp')) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', q); }
    if (out.length < MAX) return out;
  }
  throw new Error('too big');
}
const thumb = async (src) => /^img:/.test(src) ? store.loadImage(src.slice(4)) : /^(data:|https?:)/.test(src) ? src : '../' + src;

// ---------- שדות
let serial = 0;
function field(root, [path, label, type, o = {}]) {
  if (type === 'title') return el('h2', { textContent: label });
  const [box, key] = walk(root, path), id = 'f' + (++serial);
  const set = (v) => { box[key] = v; changed(); };
  const hint = o.hint && el('small', { textContent: o.hint, id: id + 'h' });
  const name = el('label', { htmlFor: id, textContent: label });
  const wrap = (...kids) => el('div', { className: 'field' }, ...kids);

  if (type === 'check') return el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: box[key], onchange: (e) => set(e.target.checked) }), el('span', { textContent: label }));
  if (type === 'pick') {
    const s = el('select', { id, onchange: () => { set(s.value); draw(); $(id) && $(id).focus(); } }, ...(typeof o.list === 'function' ? o.list(content) : o.list).map(([v, t]) => el('option', { value: v, textContent: t })));
    s.value = box[key];
    return wrap(name, s, hint);
  }
  if (type === 'image') return imageField(box, key, id, label, hint);
  if (type === 'list') return listField(box[key], label, o, hint);

  const long = type === A || type === 'lines';
  const input = el(long ? 'textarea' : 'input', { id, value: type === 'lines' ? box[key].join('\n') : box[key], placeholder: o.place || '' });
  if (long) input.rows = type === 'lines' ? Math.max(4, box[key].length + 1) : 3;
  else input.type = type === 'number' || type === 'date' ? type : 'text';
  if (o.max) input.maxLength = o.max;
  if (type === 'number') { input.min = o.min; input.max = o.most; }
  if (o.ltr) input.dir = 'ltr';
  if (o.code) input.style.textTransform = 'uppercase';
  if (hint) input.setAttribute('aria-describedby', hint.id);
  input.oninput = () => {
    const v = input.value;
    if (type === 'lines') set(v.split('\n').map((x) => x.trim()).filter(Boolean));
    else if (type === 'number') set(Math.min(o.most, Math.max(o.min, Number(v) || 0)));
    else if (o.code) set(v.normalize('NFC').replace(/\s/g, '').toUpperCase());
    else set(type === A ? v : v.trim());
  };
  return wrap(name, input, hint);
}

function imageField(box, key, id, label, hint) {
  const img = el('img', { alt: '' }), msg = el('small', { className: 'bad' });
  const remove = el('button', { type: 'button', className: 'quiet', textContent: 'הסרה', ariaLabel: 'הסרת התמונה: ' + label, onclick: () => { box[key] = ''; file.value = ''; show(); changed(); } });
  const file = el('input', { type: 'file', id, accept: 'image/*', onchange: async () => {
    if (!file.files[0]) return;
    msg.textContent = '';
    try { box[key] = await shrink(file.files[0]); show(); changed(); } catch (e) { msg.textContent = 'לא הצלחנו לקרוא את התמונה. נסה קובץ JPG או PNG.'; }
  } });
  const show = () => { img.hidden = remove.hidden = !box[key]; if (box[key]) thumb(box[key]).then((s) => { img.src = s; }, () => { msg.textContent = 'התמונה לא נטענה.'; }); };
  show();
  return el('div', { className: 'field' }, el('b', { textContent: label }), el('div', { className: 'pic' }, img, el('label', { className: 'quiet file' }, 'בחירת תמונה', el('span', { className: 'sr', textContent: ': ' + label }), file), remove), hint, msg);
}

const openRows = new WeakSet();
function listField(list, label, o, hint) {
  const redraw = (item) => { if (item) openRows.add(item); changed(); draw(); };
  const rows = list.map((item, i) => {
    const title = el('span', { textContent: o.name(item) || o.one + ' ללא שם' });
    const move = (d) => () => { list.splice(i + d, 0, list.splice(i, 1)[0]); redraw(); };
    const what = `${o.one}: ${o.name(item) || i + 1}`;
    const d = el('details', { open: openRows.has(item), ontoggle: () => { d.open ? openRows.add(item) : openRows.delete(item); } },
      el('summary', {}, title),
      ...o.fields.map((f) => field(item, f)),
      el('div', { className: 'tools' },
        el('button', { type: 'button', className: 'quiet', textContent: 'למעלה', ariaLabel: 'הזזה למעלה, ' + what, disabled: !i, onclick: move(-1) }),
        el('button', { type: 'button', className: 'quiet', textContent: 'למטה', ariaLabel: 'הזזה למטה, ' + what, disabled: i === list.length - 1, onclick: move(1) }),
        el('button', { type: 'button', className: 'quiet bad', textContent: 'מחיקה', ariaLabel: 'מחיקת ' + what, onclick: () => { if (confirm(`למחוק את ${what}?`)) { list.splice(i, 1); redraw(); } } })));
    d.addEventListener('input', () => { title.textContent = o.name(item) || o.one + ' ללא שם'; });
    return d;
  });
  return el('fieldset', {}, el('legend', { textContent: label }), hint, ...rows,
    el('button', { type: 'button', className: 'quiet add', textContent: `הוספת ${o.one}`, onclick: () => { const x = structuredClone(o.fresh); list.push(x); redraw(x); } }));
}

function draw() {
  $('tabs').replaceChildren(...TABS.map((t) => { const b = el('button', { type: 'button', textContent: t.label, onclick: () => { tab = t; draw(); preview(); scrollTo(0, 0); } }); if (t === tab) b.setAttribute('aria-current', 'page'); return b; }));
  $('form').replaceChildren(...[tab.intro && el('p', { className: 'intro', textContent: tab.intro }), ...tab.fields.filter((f) => !(f[3] && f[3].when) || f[3].when(content)).map((f) => field(content, f))].filter(Boolean));
}

// ---------- שמירה
function problem() {
  const digits = (v) => v.replace(/\D/g, '').length;
  for (const t of TABS) for (const [path, label, , o = {}] of t.fields) {
    if (!path) continue;
    const [box, key] = walk(content, path), v = box[key];
    if (o.need && !v) return [t, `חסר: ${label}`];
    if (o.phone && v && (digits(v) < 9 || digits(v) > 15)) return [t, `המספר לא תקין: ${label}`];
  }
  const a = content.ad, COUPONS = TABS.find((t) => t.id === 'coupons'), codes = content.coupons.map((x) => x.code);
  for (const x of content.coupons) {
    if (!/^[\p{L}\p{N}-]{2,20}$/u.test(x.code)) return [COUPONS, x.code ? `הקוד ${x.code} לא תקין. צריך 2 עד 20 אותיות, מספרים או מקפים.` : 'יש קופון בלי קוד. כתוב קוד או מחק אותו.'];
    if (codes.filter((c) => c === x.code).length > 1) return [COUPONS, `הקוד ${x.code} מופיע פעמיים.`];
    if (!x.gives) return [COUPONS, `חסר מה הקוד ${x.code} נותן.`];
  }
  if (a.on && a.target !== 'url' && a.coupon && !content.coupons.some((x) => x.code === a.coupon && x.on)) return [TABS[0], `המודעה מקושרת לקוד ${a.coupon}, והוא נמחק, שונה או כבוי. בחר קוד אחר או "בלי קופון".`];
  if (a.on && !a.title && !a.text && !a.image) return [TABS[0], 'המודעה פעילה אבל ריקה. הוסף כותרת, טקסט או תמונה.'];
  if (a.on && a.button && a.target === 'url' && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(a.url)) return [TABS[0], 'חסר קישור תקין לכפתור של המודעה.'];
  if (a.on && a.button && a.target === 'whatsapp' && !content.whatsapp) return [TABS[0], 'כפתור המודעה מוביל לוואטסאפ, אבל לא הוגדר מספר.'];
  if (a.from && a.until && a.from > a.until) return [TABS[0], 'תאריך הסיום של המודעה מוקדם מתאריך ההתחלה.'];
}
const imagesIn = (json) => [...String(json).matchAll(/"img:([\w-]+)"/g)].map((m) => m[1]);
// מעלים תמונות חדשות, ומחליפים אותן במזהה
async function upload(node) {
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (typeof v === 'string' && v.startsWith('data:')) { const id = crypto.randomUUID(); await store.saveImage(id, v); node[k] = 'img:' + id; }
    else if (v && typeof v === 'object') await upload(v);
  }
}
$('save').addEventListener('click', async () => {
  const bad = problem();
  if (bad) { tab = bad[0]; draw(); preview(); say(bad[1], true); return; }
  busy = true; $('save').disabled = true; $('desk').inert = true; say('שומרים...');
  let failed = '';
  try {
    await upload(content);
    // הקודים לא נשמרים עם תוכן האתר, כי הוא פתוח לכולם
    const { coupons, ...site } = content, { coupons: old, ...was } = JSON.parse(savedJson);
    const json = JSON.stringify(site), before = JSON.stringify(was), same = json === before;
    await store.save(json, same ? '' : before, coupons, old.map((x) => x.code).filter((c) => !coupons.some((x) => x.code === c)));
    savedJson = JSON.stringify(content);
    if (!same) store.tidyImages([...imagesIn(json), ...imagesIn(before)]).catch(() => {});
  } catch (e) { console.error(e); failed = e.code === 'permission-denied' ? 'השמירה נדחתה: החשבון לא מורשה.' : 'השמירה נכשלה, והשינויים עדיין כאן. בדוק את החיבור ונסה שוב.'; }
  busy = false; $('desk').inert = false; draw(); changed();
  if (failed) say(failed, true); else say('פורסם. מי שנכנס עכשיו רואה את הגרסה החדשה.');
});
$('undo').addEventListener('click', async () => {
  try {
    const json = await store.loadPrevious();
    if (!json) { say('אין עדיין גרסה קודמת.', true); return; }
    content = { ...window.mergeContent(JSON.parse(json)), coupons: content.coupons }; draw(); changed();
    say('הגרסה הקודמת נטענה. לחץ על "שמירה ופרסום" כדי להחזיר אותה לאתר.');
  } catch (e) { console.error(e); say('הגרסה הקודמת לא נטענה. נסה שוב.', true); }
});
addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });
$('look').addEventListener('click', () => { document.body.classList.add('looking'); preview(); });
$('unlook').addEventListener('click', () => document.body.classList.remove('looking'));

// ---------- כניסה
const gate = (text, button) => { $('desk').hidden = true; $('gate').hidden = false; $('gateText').textContent = text; $('login').hidden = !button; $('login').textContent = button || ''; };
$('login').addEventListener('click', async () => {
  try { await store.login(); } catch (e) {
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    console.error(e);
    gate(e.code === 'auth/popup-blocked' ? 'הדפדפן חסם את חלון הכניסה. אשר חלונות קופצים לאתר הזה ונסה שוב.' : 'הכניסה לא הצליחה. נסה שוב.', 'כניסה עם Google');
  }
});
$('logout').addEventListener('click', () => { if (!dirty() || confirm('יש שינויים שלא פורסמו. לצאת בלי לשמור?')) { content = null; store.logout(); } });
store.onUser(async (user) => {
  if (!user) { content = null; gate('הכניסה פתוחה רק לבעל האתר.', 'כניסה עם Google'); return; }
  gate('טוענים את האתר...');
  try {
    await store.loadPrevious();
    const json = await store.load();
    content = { ...window.mergeContent(json ? JSON.parse(json) : null), coupons: await store.loadCoupons() };
    savedJson = JSON.stringify(content);
  } catch (e) {
    console.error(e);
    if (e.code === 'permission-denied') gate(`לחשבון ${user.email} אין הרשאה לנהל את האתר.`, 'כניסה עם חשבון אחר');
    else gate('לא הצלחנו לטעון את האתר. בדוק את החיבור ורענן את הדף.');
    return;
  }
  $('who').textContent = user.email;
  $('gate').hidden = true; $('desk').hidden = false;
  draw(); changed();
});
