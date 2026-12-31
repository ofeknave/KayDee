/*
 * שולח המיילים של אתר SmartSites. רץ ב־Google Apps Script (script.google.com) בחשבון של בעל האתר.
 * האתר שולח לכאן פנייה, והיא מגיעה במייל עם כפתור שפותח וואטסאפ מול הלקוח.
 * המיילים נשלחים רק לכתובת TO, ולכן אי אפשר להשתמש בו כדי לשלוח דואר לאחרים.
 */
const TO = 'nave.ofek18@gmail.com';
const MAX_PER_HOUR = 20; // הגנה מהצפה. ב־Gmail רגיל אפשר לשלוח 100 מיילים ביום

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const line = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const reply = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

// 050-1234567 וגם +972 50 123 4567 הופכים ל־972501234567
function intl(phone) {
  const d = phone.replace(/\D/g, '').replace(/^00/, '');
  if (/^\s*(\+|00)/.test(phone) || /^972/.test(d)) return d.replace(/^9720/, '972');
  return '972' + d.replace(/^0/, '');
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.site) return reply({ ok: true }); // שדה נסתר שרק בוטים ממלאים
    const name = line(d.name, 60), phone = line(d.phone, 20), type = line(d.type, 40), about = line(d.about, 120), coupon = line(d.coupon, 100);
    const note = String(d.note || '').trim().slice(0, 600);
    if (!name || !/^[\d\s()+-]+$/.test(phone) || !/^\d{9,15}$/.test(phone.replace(/\D/g, ''))) return reply({ ok: false, error: 'details' });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    const cache = CacheService.getScriptCache(), key = 'h' + Math.floor(Date.now() / 3600000);
    const count = Number(cache.get(key) || 0);
    if (count >= MAX_PER_HOUR) { lock.releaseLock(); return reply({ ok: false, error: 'busy' }); }
    cache.put(key, String(count + 1), 3600);
    lock.releaseLock();

    const wa = 'https://wa.me/' + intl(phone) + '?text=' + encodeURIComponent('היי ' + name + ', קיבלתי את הפנייה שלך דרך האתר של SmartSites.');
    const rows = [['שם', name], ['טלפון', phone], ['קוד קופון', coupon], ['מה בונים', type], ['דוגמה שאהבו', about], ['על האתר', note]].filter((r) => r[1]);
    const cell = 'padding:10px 0;border-bottom:1px solid #e3e8eb;vertical-align:top;font-size:16px;';
    const html = '<div dir="rtl" style="max-width:520px;margin:0 auto;font-family:Arial,sans-serif;color:#101820;text-align:right">'
      + '<h2 style="margin:0 0 12px;font-size:22px">פנייה חדשה מהאתר</h2><table role="presentation" width="100%" cellspacing="0" style="border-collapse:collapse">'
      + rows.map((r) => '<tr><td style="' + cell + 'width:110px;color:#5b6b75">' + r[0] + '</td><td style="' + cell + 'white-space:pre-line">'
        + (r[0] === 'טלפון' ? '<span dir="ltr">' + esc(r[1]) + '</span>' : esc(r[1])) + '</td></tr>').join('')
      + '</table><p style="margin:24px 0"><a href="' + esc(wa) + '" style="display:inline-block;padding:14px 30px;border-radius:99px;background:#128c4a;color:#ffffff;font-size:18px;font-weight:bold;text-decoration:none">מענה בוואטסאפ</a></p></div>';
    MailApp.sendEmail({
      to: TO, name: 'SmartSites - האתר', subject: 'פנייה חדשה מהאתר: ' + name + (coupon ? ' (עם קופון)' : ''),
      body: rows.map((r) => r[0] + ': ' + r[1]).join('\n') + '\n\nמענה בוואטסאפ: ' + wa, htmlBody: html,
    });
    return reply({ ok: true });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'failed' });
  }
}
