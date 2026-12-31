(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const cfg = window.SITE || {};

  const many = (list, f) => list.map(f).join('');
  const KINDS = window.DEMOS; // אתרי הדוגמה, מתוך demos.js

  // ---------- התוכן: ברירת מחדל מ־content.js, ומעליו מה שנשמר בניהול (מסמך site/content ב־Firestore)
  const store = (key, value) => { try { return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value); } catch (e) { return null; } };
  const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  const previewing = new URLSearchParams(location.search).has('preview'); // בתוך עמוד הניהול
  const DOCS = cfg.FIREBASE && `https://firestore.googleapis.com/v1/projects/${cfg.FIREBASE.projectId}/databases/(default)/documents/`;
  const cached = previewing ? null : store('site-content');
  let C = window.mergeContent(parse(cached));

  // תמונה שהועלתה בניהול (img:<מזהה>) נשמרת במסמך משלה, ונטענת ממנו
  const pics = {};
  const picture = (src) => {
    if (!/^img:/.test(src)) return Promise.resolve(src);
    return pics[src] = pics[src] || fetch(DOCS + 'images/' + encodeURIComponent(src.slice(4))).then((r) => r.json()).then((d) => d.fields.data.stringValue);
  };
  const setImage = (img, src) => picture(src).then((s) => { img.src = s; }, () => img.remove());
  // רק קישורים בטוחים. כתובת בלי https:// מקבלת אותו
  const link = (u) => { u = String(u || '').trim(); return /^(https?:\/\/|mailto:|tel:|#)/i.test(u) ? u : /^[\w-]+(\.[\w-]+)+/.test(u) ? 'https://' + u : ''; };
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

  // ---------- עבודות
  const shot = (src, alt) => `<img data-src="${esc(src)}" alt="${esc(alt)}">`;
  const workBody = (w) => `<div>${w.kind ? `<p class="kind">${esc(w.kind)}</p>` : ''}<h3>${esc(w.title)}</h3><p>${esc(w.text)}</p>${
    w.points.length ? `<ul>${many(w.points, (x) => `<li>${esc(x)}</li>`)}</ul>` : ''}${
    link(w.url) ? `<a class="sq more" href="${esc(link(w.url))}" target="_blank" rel="noopener">${esc(w.urlText || 'לאתר')}</a>` : ''}</div>`;
  const wideWork = (w) => `<article class="work wide">${w.image || w.phone ? `<div class="duo${w.image && w.phone ? '' : ' one'}">${
    w.image ? `<div class="laptop">${shot(w.image, w.title + ' במחשב')}</div>` : ''}${w.phone ? `<div class="phone">${shot(w.phone, w.title + ' בטלפון')}</div>` : ''}</div>` : ''}${workBody(w)}</article>`;
  const cardWork = (w) => `<article class="work">${w.image || w.phone ? `<div class="crop">${shot(w.phone || w.image, w.title)}</div>` : ''}${workBody(w)}</article>`;

  // ---------- ציור התוכן. נקרא שוב כשמגיע תוכן חדש, ולכן לא נוגע במה שהמבקר כבר מילא
  let ways = [];
  function paint() {
    document.title = C.name + ' בניית אתרים';
    document.querySelectorAll('[data-name]').forEach((e) => { e.textContent = C.name; });
    document.querySelectorAll('[data-t]').forEach((e) => { const v = e.dataset.t.split('.').reduce((o, k) => o[k], C); e.textContent = v; e.hidden = !v; });
    Object.entries(C.show).forEach(([id, on]) => {
      $(id).hidden = !on;
      document.querySelectorAll(`a[href="#${id}"]`).forEach((a) => { a.hidden = !on || (a.dataset.t && !a.textContent); });
    });
    const [first, ...rest] = C.works.items;
    $('workList').innerHTML = (first ? wideWork(first) : '') + (rest.length ? `<div class="pair">${many(rest, cardWork)}</div>` : '');
    $('workList').querySelectorAll('img').forEach((img) => {
      img.onload = () => img.parentNode.classList.toggle('land', img.naturalWidth > img.naturalHeight);
      img.onerror = () => img.remove();
      setImage(img, img.dataset.src);
    });
    $('serviceCols').innerHTML = many(C.services.groups, (g) => `<div class="panel"><h3>${esc(g.title)}</h3>${many(g.items, (s) => `<a href="#contact" data-type="${esc(s.name)}"><b>${esc(s.name)}</b>${esc(s.text)}</a>`)}</div>`);
    const type = $('fType').value;
    $('fType').innerHTML = many(C.services.groups, (g) => `<optgroup label="${esc(g.title)}">${many(g.items, (s) => `<option>${esc(s.name)}</option>`)}</optgroup>`) + `<option>${UNSURE}</option>`;
    if (type) setType(type);
    $('steps').innerHTML = many(C.process.steps, (s) => `<li><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`);
    $('inc').innerHTML = many(C.process.inc, (x) => `<li>${esc(x)}</li>`);
    $('incBox').hidden = !C.process.inc.length;
    $('faqList').innerHTML = many(C.faq.items, (f, i) => `<details${i ? '' : ' open'}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`);
    ways = [];
    if (C.whatsapp) ways.push(['wa', 'שליחה בוואטסאפ']);
    if (cfg.MAILER) ways.push(['mail', 'שליחה במייל']);
    $('send').innerHTML = many(ways.length ? ways : [['none', 'שליחה']], ([id, t], i) => `<button class="${i ? 'sq' : 'pill'}" value="${id}">${t}</button>`);
    $('direct').innerHTML = [
      C.phone && `<a href="tel:+${intl(C.phone)}"><bdi dir="ltr">${esc(C.phone)}</bdi></a>`,
      C.email && `<a href="mailto:${esc(C.email)}"><bdi dir="ltr">${esc(C.email)}</bdi></a>`,
    ].filter(Boolean).join('');
    preview();
  }
  // ---------- פנייה
  const UNSURE = 'עוד לא יודעים';
  const setType = (type) => { $('fType').value = type; if ($('fType').selectedIndex < 0) $('fType').value = UNSURE; };
  const intl = (n) => '972' + String(n).replace(/\D/g, '').replace(/^(972|0)/, '');
  let about = '';
  // ---------- קוד קופון: נבדק מול Firestore, ונכנס לפנייה רק אם הוא קיים, פעיל ובתוקף
  let coupon = null, checking = Promise.resolve(), codeTimer, trial = null;
  const cleanCode = (v) => String(v || '').normalize('NFC').replace(/\s/g, '').toUpperCase();
  const couponLine = () => coupon.code + (coupon.gives ? ': ' + coupon.gives : '');
  async function findCode(code) {
    if (!/^[\p{L}\p{N}-]{2,20}$/u.test(code)) return null;
    let c;
    if (trial) c = trial.find((x) => x.code === code); // תצוגה מקדימה בניהול: גם קודים שעוד לא פורסמו
    else {
      const r = await fetch(DOCS + 'coupons/' + encodeURIComponent(code), { cache: 'no-store' });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('coupon ' + r.status);
      const f = (await r.json()).fields;
      c = { on: f.on.booleanValue, gives: f.gives.stringValue, until: f.until.stringValue };
    }
    return c && c.on && (!c.until || today() <= c.until) ? { code, gives: c.gives } : null;
  }
  const codeSays = (text, bad) => { $('codeMsg').textContent = text; $('codeMsg').classList.toggle('bad', !!bad); };
  const clearCode = () => { clearTimeout(codeTimer); coupon = null; $('fCode').setCustomValidity(''); codeSays(''); };
  function checkCode() {
    clearCode();
    const code = cleanCode($('fCode').value), same = () => cleanCode($('fCode').value) === code;
    preview();
    if (!code) return checking = Promise.resolve();
    codeSays('בודקים את הקוד...');
    return checking = findCode(code).then((c) => {
      if (!same()) return;
      coupon = c;
      if (c) codeSays('הקוד הופעל. ' + couponLine());
      else { codeSays('הקוד לא נכון או שכבר לא בתוקף.', true); $('fCode').setCustomValidity('הקוד לא נכון. אפשר לתקן אותו, או למחוק ולשלוח בלעדיו.'); }
      preview();
    }, () => { if (same()) codeSays('לא הצלחנו לבדוק את הקוד, ולכן הוא לא ייכנס לפנייה. אפשר לנסות שוב.', true); });
  }
  $('fCode').addEventListener('input', () => { clearCode(); checking = new Promise((done) => { codeTimer = setTimeout(() => checkCode().then(done), 450); }); });
  $('fCode').addEventListener('change', checkCode);
  const message = () => [
    `היי, ${$('fName').value.trim() ? 'שמי ' + $('fName').value.trim() + '. ' : ''}הגעתי דרך האתר של ${C.name}.`,
    $('fType').value === UNSURE ? 'אשמח לעזרה בבחירת האתר שמתאים לי.' : `מה צריך: ${$('fType').value}.`, about, $('fNote').value.trim(),
    coupon && `השתמשתי בקוד קופון ${couponLine()}`,
    $('fPhone').value.trim() && `הטלפון שלי: ${$('fPhone').value.trim()}`,
  ].filter(Boolean).join('\n');
  const preview = () => { $('bubble').textContent = message(); };
  const choose = (type, extra) => { setType(type); about = extra || ''; preview(); };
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
        body: JSON.stringify({ name: $('fName').value.trim(), phone: $('fPhone').value.trim(), type: $('fType').value, about, coupon: coupon ? couponLine() : '', note: $('fNote').value.trim(), site: $('fSite').value }),
      });
      if (!(await r.json()).ok) throw new Error('mailer');
      $('form').reset(); about = ''; clearCode(); preview();
      $('formMsg').textContent = 'הפנייה נשלחה. נחזור אליכם בהקדם.';
    } catch (err) {
      $('formMsg').textContent = 'הפנייה לא נשלחה. אפשר לנסות שוב' + (C.whatsapp ? ' או לשלוח בוואטסאפ.' : '.');
    }
    buttons.forEach((b) => { b.disabled = false; });
    sending = false;
  }
  let holding = false;
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (holding) return;
    const way = ways.find((w) => w[0] === (e.submitter && e.submitter.value)) || ways[0];
    if (!way) { $('formMsg').textContent = 'ההודעה לא נשלחה: עוד לא הוגדר מספר וואטסאפ או מייל לקבלת פניות.'; return; }
    if (cleanCode($('fCode').value) && !coupon) { // הקוד עוד בבדיקה
      holding = true; await checkCode(); holding = false;
      if (!$('form').reportValidity()) return;
    }
    if (way[0] === 'mail') { sendMail(); return; }
    Object.assign(document.createElement('a'), { href: `https://wa.me/${intl(C.whatsapp)}?text=${encodeURIComponent(message())}`, target: '_blank', rel: 'noopener' }).click();
    $('formMsg').textContent = 'ההודעה מוכנה. נשאר רק ללחוץ על שליחה.';
  });

  // ---------- המודעה הקופצת
  const ad = $('promo');
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };
  const adReady = (a) => a.on && (a.title || a.text || a.image) && (!a.from || a.from <= today()) && (!a.until || today() <= a.until);
  // מודעה ששונתה נחשבת חדשה, ומוצגת גם למי שכבר ראה את הקודמת
  const adKey = (a) => JSON.stringify([a.title, a.text, a.image, a.button, a.target, a.url]);
  const adSeen = (a) => { const s = parse(store('site-promo')); return !!s && s.key === adKey(a) && (a.every === 'once' || (a.every === 'day' && s.day === today())); };
  function fillAd(a, src, code) {
    const text = code ? '?text=' + encodeURIComponent(`היי, הגעתי דרך האתר של ${C.name}.\nהשתמשתי בקוד קופון ${code.code}${code.gives ? ': ' + code.gives : ''}`) : '';
    const url = a.target === 'url' ? link(a.url) : a.target === 'whatsapp' ? C.whatsapp && `https://wa.me/${intl(C.whatsapp)}${text}` : '#contact';
    $('promoTitle').textContent = a.title; $('promoTitle').hidden = !a.title;
    $('promoText').textContent = a.text; $('promoText').hidden = !a.text;
    $('promoImg').hidden = !src; if (src) $('promoImg').src = src; else $('promoImg').removeAttribute('src');
    $('promoImg').alt = a.title ? '' : a.text || 'מודעה';
    if (a.title) ad.setAttribute('aria-labelledby', 'promoTitle'); else { ad.removeAttribute('aria-labelledby'); ad.setAttribute('aria-label', 'מודעה'); }
    const go = $('promoGo');
    go.textContent = a.button; go.hidden = !a.button || !url; go.href = url || '#contact';
    if (a.target === 'contact') { go.removeAttribute('target'); go.removeAttribute('rel'); } else { go.target = '_blank'; go.rel = 'noopener'; }
    ad.querySelector('.promoIn').hidden = !a.title && !a.text && go.hidden;
  }
  ad.addEventListener('click', (e) => { if (e.target === ad || e.target.closest('[data-close]') || e.target.closest('#promoGo')) ad.close(); });
  // לחיצה על המודעה ממלאת את קוד הקופון שלה בטופס
  $('promoGo').addEventListener('click', () => { if (C.ad.target === 'contact' && C.ad.coupon) { $('fCode').value = C.ad.coupon; checkCode(); } });
  const adCode = (a) => a.target === 'whatsapp' && a.coupon ? findCode(cleanCode(a.coupon)).catch(() => null) : Promise.resolve(null);
  let adTimer;
  function planAd() {
    clearTimeout(adTimer);
    const a = C.ad;
    if (!adReady(a) || adSeen(a) || ad.open) return;
    const image = a.image ? picture(a.image).catch(() => '') : Promise.resolve('');
    const code = adCode(a);
    const show = () => Promise.all([image, code]).then(([src, c]) => {
      if (a !== C.ad || ad.open) return;
      // לא קופצים על חלון פתוח או על מי שממלא את הטופס. מנסים שוב אחר כך
      const busy = document.querySelector('dialog[open]') || (document.activeElement && document.activeElement.matches('input,textarea,select'));
      if (busy) { adTimer = setTimeout(show, 3000); return; }
      fillAd(a, src, c); ad.showModal();
      store('site-promo', JSON.stringify({ key: adKey(a), day: today() }));
    });
    adTimer = setTimeout(show, Math.max(0, Number(a.delay) || 0) * 1000);
  }

  paint();
  const ready = () => document.documentElement.classList.remove('wait');
  if (previewing) {
    document.documentElement.style.scrollbarWidth = 'none';
    // עמוד הניהול מצייר לכאן את מה שעוד לא נשמר
    window.previewSite = (content, withAd) => {
      C = window.mergeContent(content); trial = content.coupons || []; paint();
      if (!withAd) { if (ad.open) ad.close(); return; }
      Promise.all([picture(C.ad.image || '').catch(() => ''), adCode(C.ad)]).then(([src, c]) => { fillAd(C.ad, src, c); if (!ad.open) ad.showModal(); });
    };
    ready();
  } else if (DOCS) {
    fetch(DOCS + 'site/content', { cache: 'no-store' }).then((r) => {
      if (r.status === 404) return ''; // עוד לא נשמר כלום בניהול
      if (!r.ok) throw new Error('content ' + r.status);
      return r.json().then((d) => d.fields.json.stringValue);
    }).then((json) => {
      if (json !== cached) { C = window.mergeContent(parse(json)); paint(); store('site-content', json); }
    }).catch(() => {}).then(() => { ready(); planAd(); });
  } else { ready(); planAd(); }
})();
