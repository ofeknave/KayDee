// שולח למנהלים מייל על מה שהגיע מאתר סטודיו רויטל. רץ ב־GitHub Actions. שני סוגים, כל אחד במייל נפרד:
//   registrations: בקשות הרשמה שמחכות לאישור. נשלחות ל־private/registrations, ואם לא נקבע שם כלום, ל־private/leads
//   leads:         פניות מ"רוצים אתר?". נשלחות ל־private/leads
// אחרי שליחה מוצלחת כל מסמך מסומן ב־mailedAt, כדי שלא יישלח פעמיים.
// ה־repo ציבורי ולכן גם הלוגים: לא מדפיסים כאן כתובות, שמות או טלפונים.
// משתני סביבה: REVITAL_SERVICE_ACCOUNT, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (לא חובה).
// לבדיקות: FIRESTORE_EMULATOR_HOST ו־GCLOUD_PROJECT.
import admin from 'firebase-admin';
import nodemailer from 'nodemailer';
import { parseServiceAccount } from './service-account.mjs';
import { smtpConfig, explainAuth } from './smtp.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const env = process.env;

const SITE = 'https://studiorevital.web.app/#manage';
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const when = (t) => new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
const digits = (p) => p.replace(/\D/g, '').replace(/^(972|0)/, '');
const link = (href, text) => `<a href="${esc(href)}" style="display:inline-block;margin:0 0 8px 8px;padding:10px 18px;border-radius:22px;background:#e8bd55;color:#1a1204;font-weight:bold;text-decoration:none">${text}</a>`;
const card = ({ phone, email, lines }) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e6dcc3;border-radius:12px;margin:0 0 16px"><tr><td style="padding:8px 20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines.map(([k, v]) => `<tr><td width="80" valign="top" style="padding:12px 0;border-bottom:1px solid #f0e9d8;color:#7a6a45">${k}</td><td style="padding:12px 0;border-bottom:1px solid #f0e9d8;font-weight:bold;white-space:pre-wrap;word-break:break-word">${k === 'טלפון' || k === 'מייל' ? `<span dir="ltr">${esc(v)}</span>` : esc(v)}</td></tr>`).join('')}</table>
<p style="margin:20px 0 0">${phone ? link('https://wa.me/972' + digits(phone), 'וואטסאפ') + link('tel:+972' + digits(phone), 'חיוג') : ''}${email ? link('mailto:' + encodeURIComponent(email), 'מענה במייל') : ''}</p></td></tr></table>`;
const page = (title, cards, foot) => `<!doctype html><html lang="he" dir="rtl"><body style="margin:0;background:#f6f1e4"><div dir="rtl" style="max-width:560px;margin:0 auto;padding:20px 16px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1204;text-align:right">
<h1 style="margin:0 0 16px;padding:18px 20px;border-radius:12px;background:#0b0b0c;color:#e8bd55;font-size:22px">${title}</h1>
${cards}
<p style="margin:0;color:#7a6a45;font-size:14px">${foot}</p></div></body></html>`;

async function main() {
  admin.initializeApp(env.FIRESTORE_EMULATOR_HOST ? { projectId: env.GCLOUD_PROJECT } : { credential: admin.credential.cert(parseServiceAccount(env.REVITAL_SERVICE_ACCOUNT)) });
  const db = admin.firestore();
  const smtp = smtpConfig(env), mailer = nodemailer.createTransport(smtp);
  const address = async (id) => ((await db.doc('private/' + id).get()).data() || {}).email;
  const leadsTo = await address('leads'), regTo = (await address('registrations')) ?? leadsTo; // מייל ריק = כיבוי בכוונה

  // docs: מסמכים שעוד לא נשלחו. row: מסמך ← { name, phone, email, lines }
  const send = async (label, to, docs, row, one, many, foot) => {
    if (!to) return console.log(`${label}: לא הוגדר מייל.`);
    const sorted = docs.sort((a, b) => a.data().createdAt - b.data().createdAt).slice(0, 50);
    if (!sorted.length) return console.log(`${label}: אין חדשות.`);
    const rows = sorted.map((d) => row(d.data())).map((r) => ({ ...r, lines: r.lines.filter((x) => x[1]) }));
    const single = rows.length === 1, title = single ? one[0] : `${rows.length} ${many}`;
    await mailer.sendMail({
      from: env.MAIL_FROM || (smtp.auth ? smtp.auth.user : env.SMTP_USER),
      to,
      ...(single && rows[0].email ? { replyTo: rows[0].email } : {}),
      subject: single ? one[1](rows[0]) : title,
      text: rows.map((r) => r.lines.map((x) => x.join(': ')).join('\n')).join('\n\n'),
      html: page(title, rows.map(card).join(''), foot),
    });
    // מסמנים רק אחרי שליחה מוצלחת. מסמך שנמחק בינתיים לא נוצר מחדש.
    await Promise.all(sorted.map((d) => d.ref.update({ mailedAt: Date.now() }).catch(() => {})));
    console.log(`${label}: נשלחו ${sorted.length}.`);
  };

  const pending = (await db.collection('registrations').where('status', '==', 'pending').get()).docs.filter((d) => !d.data().mailedAt);
  const classes = pending.length ? Object.fromEntries((await db.collection('classes').get()).docs.map((d) => [d.id, d.data()])) : {};
  const what = (r) => { const k = classes[r.classId]; return !k || k.general ? r.className : `${k.name}, יום ${DAYS[k.day]} בשעה ${k.time}`; };
  const jobs = [
    () => send('בקשות הרשמה', regTo, pending, (r) => ({
      name: r.studentName, phone: r.phone,
      lines: [['שם', r.studentName], ['גיל', String(r.age)], ['הורה', r.contactName], ['טלפון', r.phone], ['נרשמים ל', what(r)], ['סוג', r.kind === 'trial' ? 'שיעור ניסיון' : 'הרשמה קבועה'], ['הערה', r.note], ['התקבל', when(r.createdAt)]],
    }), ['בקשת הרשמה חדשה', (r) => `בקשת הרשמה חדשה: ${r.name}`], 'בקשות הרשמה חדשות', `כדי לאשר: <a href="${SITE}" style="color:#7a5a10">אזור הניהול</a>, בלשונית "בקשות".`),
    async () => send('פניות לאתר', leadsTo, (await db.collection('leads').where('mailedAt', '==', null).get()).docs, (l) => ({
      name: l.name, phone: l.phone, email: l.email,
      lines: [['שם', l.name], ['טלפון', l.phone], ['מייל', l.email], ['מה צריך', l.note], ['התקבל', when(l.createdAt)]],
    }), ['פנייה חדשה לאתר', (l) => `פנייה חדשה: ${l.name} רוצה אתר`], 'פניות חדשות לאתר', 'נשלח מהטופס "רוצים אתר?" באתר סטודיו רויטל. כל הפניות נמצאות גם באזור הניהול, בלשונית "פניות".'),
  ];
  // תקלה באחד לא עוצרת את השני
  let failed;
  for (const job of jobs) await job().catch((e) => { failed = e; });
  if (failed) throw failed;
  await db.doc('private/mailer').set({ okAt: Date.now() }); // סימן חיים: בלעדיו אזור הניהול מזהיר שהמיילים נעצרו
}
const HINTS = { EDNS: 'SMTP_HOST שגוי.', ESOCKET: 'אין חיבור לשרת המייל. בודקים את SMTP_HOST ואת SMTP_PORT.', ECONNECTION: 'אין חיבור לשרת המייל. בודקים את SMTP_HOST ואת SMTP_PORT.', EENVELOPE: 'כתובת השולח או הנמען לא תקינה.' };
main().catch((e) => { console.error('השליחה נכשלה:', String(e.message).startsWith('REVITAL_SERVICE_ACCOUNT') ? e.message : [e.code || e.name, e.code === 'EAUTH' ? explainAuth(env, e.responseCode) : HINTS[e.code]].filter(Boolean).join(' ')); process.exit(1); });
