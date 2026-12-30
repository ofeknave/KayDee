(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const cfg = window.SITE || {};
  const brand = cfg.BUSINESS_NAME || 'KayDee';

  // ---------- איורים לאתרי הדוגמה
  const svg = (inner) => `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
  const many = (list, f) => list.map(f).join('');
  const ART = {
    food: svg(`<rect width="400" height="400" fill="#f2b632"/><path d="M0 300L400 190V400H0z" fill="#e39c1c"/>
      <path d="M214 236L420 442l40-40L250 200z" fill="#a86c08" opacity=".45"/><path d="M285 270l135 128 30-32-138-126z" fill="#22262b"/>
      <circle cx="204" cy="212" r="152" fill="#a86c08" opacity=".45"/><circle cx="192" cy="196" r="152" fill="#22262b"/><circle cx="192" cy="196" r="136" fill="#3a4047"/><circle cx="192" cy="196" r="126" fill="#c8321c"/>
      <path d="M78 150a126 126 0 0 1 228-8c-60-40-160-44-228 8z" fill="#e2502f"/>
      ${many([[140, 150, 1], [250, 172, .9], [176, 256, .95]], ([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-46-8c4-34 42-46 66-28s34 34 20 56-46 34-66 18-24-22-20-46z" fill="#fff8e8"/><circle cx="2" cy="4" r="20" fill="#ffb01f"/><path d="M-10-3a14 14 0 0 1 14-10" stroke="#ffe08a" stroke-width="5" stroke-linecap="round" fill="none"/></g>`)}
      ${many([[196, 108, 20], [92, 214, -40], [246, 246, 60], [204, 204, 10], [280, 118, 80], [120, 262, 30]], ([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M-14 0Q0-14 14 0 0 14-14 0z" fill="#3f8f3a"/>`)}`),
    hair: svg(`<rect width="400" height="400" fill="#f4a9bd"/><circle cx="215" cy="190" r="160" fill="#fbd3dd"/>
      <g transform="rotate(-24 200 200)"><path d="M84 66h64v290H84z" fill="#c86c85" transform="translate(12 12)"/><rect x="84" y="60" width="30" height="292" rx="10" fill="#31203f"/>${many(Array.from({ length: 18 }, (_, i) => 66 + i * 15.6), (y) => `<rect x="108" y="${y}" width="44" height="7" rx="3" fill="#31203f"/>`)}</g>
      <g transform="rotate(20 250 200)"><g transform="translate(10 12)" fill="#c86c85"><path d="M226 40l40 190-20 10zM300 40l-40 190 20 10z"/></g>
      <path d="M224 34q-10 90 28 196l22-12z" fill="#dfe6ec"/><path d="M302 34q10 90-28 196l-22-12z" fill="#aebac5"/><circle cx="263" cy="212" r="8" fill="#31203f"/>
      <path d="M250 226l-16 40M276 226l16 40" stroke="#e8432f" stroke-width="16" stroke-linecap="round"/><ellipse cx="222" cy="298" rx="25" ry="35" fill="none" stroke="#e8432f" stroke-width="15"/><ellipse cx="304" cy="298" rx="25" ry="35" fill="none" stroke="#e8432f" stroke-width="15"/></g>`),
    clinic: svg(`<rect width="400" height="400" fill="#d8c9b2"/><path d="M40 0h170v236H40z" fill="#fdf3dc"/><path d="M40 0h170v236L40 150z" fill="#bfdcea"/><path d="M121 0v236M40 116h170" stroke="#f7ecd8" stroke-width="8"/>
      <rect y="310" width="400" height="90" fill="#a98a63"/><ellipse cx="230" cy="350" rx="150" ry="16" fill="#86693f"/>
      <path d="M150 326l-10 32M310 326l10 32" stroke="#4a2f1b" stroke-width="10" stroke-linecap="round"/>
      <path d="M146 180q0-50 50-50h68q50 0 50 50v110H146z" fill="#2f6b66"/><path d="M264 130q50 0 50 50v110h-36V180q0-50-30-50z" fill="#24544f"/>
      <rect x="150" y="250" width="160" height="50" rx="16" fill="#3f8780"/><path d="M122 226q0-20 20-20t20 20v104h-20q-20 0-20-20zM298 226q0-20 20-20t20 20v84q0 20-20 20h-20z" fill="#2f6b66"/><path d="M138 300h184v30H138z" fill="#24544f"/>
      <rect x="196" y="184" width="66" height="62" rx="12" fill="#f0b45a" transform="rotate(-8 229 215)"/>
      <path d="M372 340V200" stroke="#3b6b35" stroke-width="6"/>${many([[372, 210, -70], [372, 200, -115], [372, 240, -160], [372, 240, -30], [372, 270, -150], [372, 270, -38]], ([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0Q34-28 78 0 34 28 0 0z" fill="#4d8b45"/>`)}<path d="M340 320h64l-8 62h-48z" fill="#c9603c"/>`),
    shop: svg(`<rect width="400" height="400" fill="#3557d6"/><circle cx="290" cy="110" r="78" fill="#ffd9c4"/><rect y="310" width="400" height="90" fill="#2340ad"/><rect y="300" width="400" height="22" fill="#f6efe4"/>
      <path d="M92 300q-52-64-6-124 16-20 10-56h60q-6 36 10 56 46 60-6 124z" fill="#f6efe4"/><path d="M130 120h26q-6 36 10 56 46 60-6 124h-34q50-64 6-124-8-20-2-56z" fill="#d9cbb6"/><path d="M62 214q64 24 128 0M60 236q66 24 132 0" stroke="#ff6d4a" stroke-width="8" fill="none"/>
      <path d="M126 122Q120 60 90 26M126 122q4-50 40-84" stroke="#1b2c70" stroke-width="5" fill="none"/>${many([[90, 28, -120], [104, 58, -170], [166, 38, -50], [146, 70, -10], [116, 84, -165]], ([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0Q20-18 46 0 20 18 0 0z" fill="#ffd9c4"/>`)}
      <path d="M214 226h108v44q0 30-30 30h-48q-30 0-30-30z" fill="#ff6d4a"/><path d="M288 226h34v44q0 30-30 30h-22q18-6 18-30z" fill="#d94d2c"/><path d="M322 238q34-2 34 22t-38 22" stroke="#d94d2c" stroke-width="11" fill="none"/><ellipse cx="268" cy="226" rx="54" ry="9" fill="#8f2c14"/>`),
    build: svg(`<rect width="400" height="400" fill="#eef0ee"/><path d="M0 0h400v330H0z" fill="#f7e9cf"/><path d="M60 0h170v262q-20 14-42 2t-44 6-44-2-40-4z" fill="#1f7a8c"/><path d="M60 0h36v262q-16 8-36-6z" fill="#2a92a6"/>
      <rect y="330" width="400" height="70" fill="#b98b56"/><path d="M0 330h400v12H0z" fill="#fff"/>
      <g transform="translate(16 14)" opacity=".18"><rect x="52" y="222" width="190" height="62" rx="16"/><path d="M242 252h40v60h-90v60" stroke="#000" stroke-width="13" fill="none"/></g>
      <path d="M240 252h46v62h-94v44" stroke="#59636b" stroke-width="12" fill="none" stroke-linejoin="round"/><rect x="50" y="220" width="192" height="64" rx="16" fill="#19687a"/><rect x="50" y="220" width="192" height="22" rx="11" fill="#3aa5ba"/><rect x="178" y="344" width="28" height="70" rx="10" fill="#f08a24"/>
      <path d="M296 270h84l-8 88h-68z" fill="#cfd6da"/><path d="M350 270h30l-8 88h-30z" fill="#a9b4ba"/><ellipse cx="338" cy="270" rx="42" ry="10" fill="#1f7a8c"/><path d="M297 268q40-78 82 0" fill="none" stroke="#59636b" stroke-width="5"/>`),
    event: svg(`<rect width="400" height="400" fill="#f3c7a2"/><circle cx="200" cy="214" r="92" fill="#fff0d6"/><path d="M0 262q90-50 190-14t210-22v174H0z" fill="#b98aa0"/><path d="M0 306q120-36 220-6t180-12v112H0z" fill="#7d5277"/><path d="M160 400l26-98h28l26 98z" fill="#f7e6da"/>
      <path d="M92 356V172a108 108 0 0 1 216 0v184" fill="none" stroke="#5a3322" stroke-width="12"/>
      ${many([[92, 230, 20], [90, 196, 24], [96, 160, 28], [112, 124, 30], [140, 92, 32], [178, 70, 32], [220, 68, 30], [256, 88, 27], [284, 116, 22], [302, 146, 17]], ([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${['#fff6ee', '#e2587a', '#f9a9b4'][i % 3]}"/><circle cx="${x - r * .2}" cy="${y - r * .15}" r="${r * .5}" fill="${['#f7dccb', '#c23b60', '#ee8296'][i % 3]}"/><path transform="translate(${x + r * .7} ${y + r * .6}) rotate(${i * 50})" d="M0 0Q14-12 32 0 14 12 0 0z" fill="#4f7a4a"/>`)}
      ${many([[60, 352], [340, 352]], ([x, y]) => `<path d="M${x - 7} ${y}h14v40h-14z" fill="#fff6ee"/><path d="M${x} ${y - 24}q14 16 0 24-14-8 0-24z" fill="#ffc247"/>`)}`),
  };

  // b רקע, i טקסט, a כפתור, c טקסט בכפתור, s/t שורה תחתונה, f גופן, r פינות
  const KINDS = [
    { id: 'food', label: 'מסעדה או קפה', name: 'שולחן פינתי', type: 'אתר תדמית', nav: ['תפריט', 'איפה אנחנו'], cta: 'הזמנת שולחן', title: 'בוקר טוב מתחיל במחבת', sub: 'ארוחות בוקר, מאפים וקפה.', row: [['פתוח היום', '08:00 עד 16:00'], ['תפריט', 'גם טבעוני'], ['משלוחים', 'בכל העיר']], css: '--b:#fff6df;--i:#2a1608;--a:#c8321c;--c:#fff;--s:#2a1608;--t:#fff6df;--f:"Suez One",serif;--w:400;--r:99px' },
    { id: 'hair', label: 'יופי ומספרה', name: 'סטודיו נועה', type: 'אתר תדמית', nav: ['טיפולים', 'גלריה'], cta: 'קביעת תור', title: 'תספורת שמחזיקה גם מחר', sub: 'תספורות, צבע והחלקות.', row: [['תור פנוי', 'היום ב־17:30'], ['תספורת', '45 דקות'], ['צבע', 'ייעוץ לפני']], css: '--b:#fff;--i:#31203f;--a:#e8432f;--c:#fff;--s:#31203f;--t:#fff;--f:"Secular One",sans-serif;--w:400;--r:4px' },
    { id: 'clinic', label: 'קליניקה', name: 'קליניקת אלון', type: 'אתר תדמית', nav: ['על הטיפול', 'שאלות'], cta: 'שיחת היכרות', title: 'מקום שקט לדבר בו', sub: 'טיפול רגשי למבוגרים ולנוער.', row: [['פגישה', '50 דקות'], ['איפה', 'בקליניקה או בזום'], ['שעות', 'גם בערב']], css: '--b:#f7f1e6;--i:#1d3b38;--a:#2f6b66;--c:#fff;--s:#e6d9c3;--t:#1d3b38;--f:"Frank Ruhl Libre",serif;--w:500;--r:8px' },
    { id: 'shop', label: 'חנות', name: 'כלי בית', type: 'חנות אונליין', nav: ['כל המוצרים', 'מבצעים'], cta: 'לחנות', title: 'קרמיקה לשולחן של כל יום', sub: 'ספלים, קערות ואגרטלים.', row: [['ספל', '₪68'], ['אגרטל', '₪190'], ['משלוח', 'חינם מעל ₪300']], css: '--b:#f6efe4;--i:#16235c;--a:#ff6d4a;--c:#2b0d04;--s:#fff;--t:#16235c;--f:"Fredoka",sans-serif;--w:600;--r:12px' },
    { id: 'build', label: 'שיפוצים ובית', name: 'לוי שיפוצים', type: 'דף נחיתה', nav: ['פרויקטים', 'שירותים'], cta: 'הצעת מחיר', title: 'צבע, גבס וקרמיקה בלי הפתעות', sub: 'שיפוצים לדירות ולעסקים.', row: [['ביקור בבית', 'בתיאום'], ['הצעת מחיר', 'בכתב'], ['אזור', 'המרכז']], css: '--b:#fff;--i:#0f2f37;--a:#f08a24;--c:#241000;--s:#1a6677;--t:#fff;--f:"Noto Sans Hebrew",sans-serif;--w:900;--r:4px' },
    { id: 'event', label: 'אירוע פרטי', name: 'מאיה ויואב', type: 'אתר לאירוע', nav: ['איך מגיעים', 'תמונות'], cta: 'אישור הגעה', title: 'מתחתנים, ואתם מוזמנים', sub: 'חופה בשקיעה, אחר כך רוקדים.', row: [['קבלת פנים', '18:00'], ['חופה', '19:15'], ['חניה', 'במקום']], css: '--b:#fff6ee;--i:#4a2440;--a:#7d3d63;--c:#fff;--s:#f3c7a2;--t:#4a2440;--f:"Frank Ruhl Libre",serif;--w:700;--r:99px' },
  ];

  const SERVICES = [
    ['לעסקים', [['אתר תדמית', 'מי אתם, מה אתם מציעים ואיך יוצרים קשר.'], ['דף נחיתה', 'עמוד אחד לקמפיין או לשירות, שמביא פניות.'], ['חנות אונליין', 'מוצרים, סל קניות ותשלום.'], ['מערכת ניהול', 'הרשמות, תורים, עובדים או מלאי, עם כניסה לצוות.']]],
    ['לאנשים פרטיים', [['אתר לאירוע', 'הזמנה, אישורי הגעה, ניווט ותמונות.'], ['תיק עבודות', 'לצלמים, מעצבות, מוזיקאים ולמי שמחפש עבודה.'], ['אתר אישי', 'בלוג, קורות חיים או דף עם כל הקישורים.'], ['כלי לשימוש אישי', 'מעקב, רשימות או כל רעיון שצריך לו מסך.']]],
  ];

  // ---------- שם העסק
  document.querySelectorAll('[data-name]').forEach((e) => { e.textContent = brand; });
  document.title = brand + ' בניית אתרים';

  // ---------- הדוגמה החיה
  let kind = KINDS[0];
  const typed = () => $('bizName').value.trim();
  const mini = (k, name) => `<div class="mini" style="${esc(k.css)}">
    <div class="m-top"><b>${esc(name)}</b>${many(k.nav, (n) => `<span>${n}</span>`)}<span class="m-btn">${k.cta}</span></div>
    <div class="m-hero"><div class="m-txt"><strong>${k.title}</strong><span>${k.sub}</span><span class="m-btn">${k.cta}</span></div><div class="m-art">${ART[k.id]}</div></div>
    <div class="m-row">${many(k.row, ([a, b]) => `<div><b>${a}</b>${b}</div>`)}</div></div>`;
  function draw() {
    const name = typed() || kind.name;
    $('big').innerHTML = mini(kind, name);
    $('url').textContent = 'www.' + (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'האתר-שלכם') + '.co.il';
    $('stage').setAttribute('aria-label', `דוגמה לאתר בתחום ${kind.label} בשם ${name}`);
  }
  $('kinds').innerHTML = many(KINDS, (k) => `<label><input type="radio" name="kind" id="k-${k.id}" value="${k.id}"${k === kind ? ' checked' : ''}><span>${k.label}</span></label>`);
  $('kinds').addEventListener('change', (e) => { kind = KINDS.find((k) => k.id === e.target.value); draw(); });
  $('bizName').addEventListener('input', draw);
  draw();

  // ---------- שירותים
  $('serviceCols').innerHTML = many(SERVICES, ([t, list]) => `<div class="panel"><h3>${t}</h3>${many(list, ([n, d]) => `<a href="#contact" data-type="${n}"><b>${n}</b>${d}</a>`)}</div>`);
  $('fType').innerHTML = many(SERVICES, ([t, list]) => `<optgroup label="${t}">${many(list, ([n]) => `<option>${n}</option>`)}</optgroup>`) + '<option>עוד לא יודעים</option>';

  // ---------- פנייה
  let about = '';
  const message = () => [
    `היי, ${$('fName').value.trim() ? 'שמי ' + $('fName').value.trim() + '. ' : ''}הגעתי דרך האתר של ${brand}.`,
    $('fType').value === 'עוד לא יודעים' ? 'אשמח לעזרה בבחירת האתר שמתאים לי.' : `מה צריך: ${$('fType').value}.`, about, $('fNote').value.trim(),
    $('fPhone').value.trim() && `הטלפון שלי: ${$('fPhone').value.trim()}`,
  ].filter(Boolean).join('\n');
  const preview = () => { $('bubble').textContent = message(); };
  const choose = (type, extra) => { $('fType').value = type; about = extra || ''; preview(); };
  $('wantThis').addEventListener('click', () => choose(kind.type, `אהבתי את הדוגמה של ${kind.label}${typed() ? ', בשם ' + typed() : ''}.`));
  $('serviceCols').addEventListener('click', (e) => { const a = e.target.closest('[data-type]'); if (a) choose(a.dataset.type); });
  // ---------- חלון ההודעה בפתיחה
  const note = $('note');
  $('start').addEventListener('click', () => note.showModal());
  note.addEventListener('click', (e) => {
    const b = e.target.closest('[data-start]');
    if (b) { choose(b.dataset.start); note.close(); $('contact').scrollIntoView(); $('fName').focus({ preventScroll: true }); }
    else if (e.target === note || e.target.closest('[data-close]')) note.close();
  });
  $('form').addEventListener('input', preview);
  preview();

  const intl = (n) => '972' + String(n).replace(/\D/g, '').replace(/^(972|0)/, '');
  const ways = [];
  if (cfg.WHATSAPP) ways.push(['wa', 'שליחה בוואטסאפ', () => `https://wa.me/${intl(cfg.WHATSAPP)}?text=${encodeURIComponent(message())}`]);
  if (cfg.MAILER) ways.push(['mail', 'שליחה במייל']);
  $('send').innerHTML = many(ways.length ? ways : [['none', 'שליחה']], ([id, t], i) => `<button class="${i ? 'sq' : 'pill'}" value="${id}">${t}</button>`);

  // מספר טלפון: ספרות, רווחים, מקפים ו־+, בין 9 ל־15 ספרות
  const phoneOk = (v) => /^[\d\s()+-]+$/.test(v) && /^\d{9,15}$/.test(v.replace(/\D/g, ''));
  const checkPhone = () => { const v = $('fPhone').value.trim(); $('fPhone').setCustomValidity(!v || phoneOk(v) ? '' : 'מספר הטלפון לא תקין. למשל: 050-1234567'); };
  $('fPhone').addEventListener('input', checkPhone);

  // שליחה במייל: הפרטים נשלחים ברקע לשולח המיילים (web-studio-mailer), והלקוח נשאר באתר
  let sending = false;
  async function sendMail() {
    if (sending) return;
    sending = true;
    const buttons = [...$('send').children];
    buttons.forEach((b) => { b.disabled = true; });
    $('formMsg').textContent = 'שולחים...';
    try {
      const r = await fetch(cfg.MAILER, {
        method: 'POST', // text/plain כדי שהדפדפן לא ישלח בקשת OPTIONS, ש־Apps Script לא עונה עליה
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ name: $('fName').value.trim(), phone: $('fPhone').value.trim(), type: $('fType').value, about, note: $('fNote').value.trim(), site: $('fSite').value }),
      });
      if (!(await r.json()).ok) throw new Error('mailer');
      $('form').reset(); about = ''; preview();
      $('formMsg').textContent = 'הפנייה נשלחה. נחזור אליכם בהקדם.';
    } catch (err) {
      $('formMsg').textContent = 'הפנייה לא נשלחה. אפשר לנסות שוב' + (cfg.WHATSAPP ? ' או לשלוח בוואטסאפ.' : '.');
    }
    buttons.forEach((b) => { b.disabled = false; });
    sending = false;
  }
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const way = ways.find((w) => w[0] === (e.submitter && e.submitter.value)) || ways[0];
    if (!way) { $('formMsg').textContent = 'ההודעה לא נשלחה: עוד לא הוגדר מספר וואטסאפ או מייל לקבלת פניות.'; return; }
    if (way[0] === 'mail') { sendMail(); return; }
    Object.assign(document.createElement('a'), { href: way[2](), target: '_blank', rel: 'noopener' }).click();
    $('formMsg').textContent = 'ההודעה מוכנה. נשאר רק ללחוץ על שליחה.';
  });
  $('direct').innerHTML = [
    cfg.PHONE && `<a href="tel:+${intl(cfg.PHONE)}"><bdi dir="ltr">${esc(cfg.PHONE)}</bdi></a>`,
    cfg.EMAIL && `<a href="mailto:${esc(cfg.EMAIL)}"><bdi dir="ltr">${esc(cfg.EMAIL)}</bdi></a>`,
  ].filter(Boolean).join('');
})();
