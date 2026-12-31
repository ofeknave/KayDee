(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const cfg = window.SITE || {};
  const brand = cfg.BUSINESS_NAME || 'SmartSites';

  const many = (list, f) => list.map(f).join('');
  const KINDS = window.DEMOS; // אתרי הדוגמה, מתוך demos.js

  const SERVICES = [
    ['לעסקים', [['אתר תדמית', 'מי אתם, מה אתם מציעים ואיך יוצרים קשר.'], ['דף נחיתה', 'עמוד אחד לקמפיין או לשירות, שמביא פניות.'], ['חנות אונליין', 'מוצרים, סל קניות ותשלום.'], ['מערכת ניהול', 'הרשמות, תורים, עובדים או מלאי, עם כניסה לצוות.']]],
    ['לאנשים פרטיים', [['אתר לאירוע', 'הזמנה, אישורי הגעה, ניווט ותמונות.'], ['תיק עבודות', 'לצלמים, מעצבות, מוזיקאים ולמי שמחפש עבודה.'], ['אתר אישי', 'בלוג, קורות חיים או דף עם כל הקישורים.'], ['כלי לשימוש אישי', 'מעקב, רשימות או כל רעיון שצריך לו מסך.']]],
  ];

  // ---------- שם העסק
  document.querySelectorAll('[data-name]').forEach((e) => { e.textContent = brand; });
  document.title = brand + ' בניית אתרים';

  // ---------- הדוגמה החיה: אותו אתר במחשב, בטלפון ובמסך מלא
  let kind = KINDS[0];
  const typed = () => $('bizName').value.trim();
  const site = () => `<div class="demo d-${kind.id}">${kind.page(esc(typed() || kind.name))}</div>`;
  // מקטינים עמוד שרוחבו --vw פיקסלים לרוחב המסגרת. --run הוא כמה אפשר לגלול בה במעבר עכבר
  const fit = () => document.querySelectorAll('.view').forEach((v) => {
    const s = v.firstElementChild, k = v.clientWidth / s.offsetWidth;
    s.style.scale = k;
    v.style.setProperty('--run', Math.min(0, v.clientHeight - s.offsetHeight * k) + 'px');
  });
  function draw() {
    const name = typed() || kind.name;
    $('big').innerHTML = $('small').innerHTML = site();
    $('url').textContent = 'www.' + (name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'האתר-שלכם') + '.co.il';
    $('openDemo').setAttribute('aria-label', `פתיחת הדוגמה במסך מלא: ${kind.label}, ${name}`);
    fit();
  }
  $('kinds').innerHTML = many(KINDS, (k) => `<label><input type="radio" name="kind" id="k-${k.id}" value="${k.id}"${k === kind ? ' checked' : ''}><span>${k.label}</span></label>`);
  $('kinds').addEventListener('change', (e) => { kind = KINDS.find((k) => k.id === e.target.value); draw(); });
  $('bizName').addEventListener('input', draw);
  draw();
  const sizes = new ResizeObserver(fit);
  document.querySelectorAll('.view').forEach((v) => sizes.observe(v));

  const full = $('full');
  $('openDemo').addEventListener('click', () => { $('live').innerHTML = site(); full.showModal(); $('live').scrollTop = 0; document.documentElement.style.overflow = 'hidden'; });
  full.addEventListener('close', () => { if (full.open) return; $('live').innerHTML = ''; document.documentElement.style.overflow = ''; });
  $('closeDemo').addEventListener('click', () => full.close());
  $('live').addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]'), add = e.target.closest('[data-add]'), pick = e.target.closest('[data-pick]');
    if (go) { e.preventDefault(); $('live').querySelector(`[data-id="${go.dataset.go}"]`).scrollIntoView({ block: 'start' }); }
    if (add) { const c = $('live').querySelector('[data-cart]'); c.textContent = Number(c.textContent) + 1; add.textContent = 'נוסף לסל'; }
    if (pick) { pick.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === pick)); $('live').querySelector('[data-said]').textContent = pick.dataset.pick; }
  });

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
  const wantIt = () => choose(kind.type, `אהבתי את הדוגמה של ${kind.label}${typed() ? ', בשם ' + typed() : ''}.`);
  $('wantThis').addEventListener('click', wantIt);
  $('wantFull').addEventListener('click', () => { full.close(); wantIt(); $('contact').scrollIntoView(); });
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
