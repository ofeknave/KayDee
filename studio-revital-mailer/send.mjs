// שולח למנהלים מייל על פניות חדשות מ"רוצים אתר?" באתר סטודיו רויטל. רץ ב־GitHub Actions.
// קורא leads שעוד לא נשלחו (mailedAt == null), שולח מייל אחד לכתובת שב־private/leads, ומסמן אותן.
// ה־repo ציבורי ולכן גם הלוגים: לא מדפיסים כאן כתובות, שמות או טלפונים.
// משתני סביבה: REVITAL_SERVICE_ACCOUNT, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (לא חובה).
// לבדיקות: FIRESTORE_EMULATOR_HOST ו־GCLOUD_PROJECT.
import admin from 'firebase-admin';
import nodemailer from 'nodemailer';
import { parseServiceAccount } from './service-account.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const env = process.env;

async function main() {
  admin.initializeApp(env.FIRESTORE_EMULATOR_HOST ? { projectId: env.GCLOUD_PROJECT } : { credential: admin.credential.cert(parseServiceAccount(env.REVITAL_SERVICE_ACCOUNT)) });
  const db = admin.firestore();
  const to = ((await db.doc('private/leads').get()).data() || {}).email;
  if (!to) return console.log('לא הוגדר מייל לקבלת פניות.');
  const docs = (await db.collection('leads').where('mailedAt', '==', null).limit(50).get()).docs;
  if (!docs.length) return console.log('אין פניות חדשות.');

  const leads = docs.map((d) => d.data()).sort((a, b) => a.createdAt - b.createdAt);
  const when = (t) => new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
  const digits = (p) => p.replace(/\D/g, '').replace(/^(972|0)/, '');
  const lines = (l) => [['שם', l.name], ['טלפון', l.phone], ['מייל', l.email], ['מה צריך', l.note], ['התקבל', when(l.createdAt)]].filter((x) => x[1]);
  const link = (href, text) => `<a href="${esc(href)}" style="display:inline-block;margin:0 0 0 8px;padding:10px 18px;border-radius:22px;background:#e8bd55;color:#1a1204;font-weight:bold;text-decoration:none">${text}</a>`;
  const card = (l) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e6dcc3;border-radius:12px;margin:0 0 16px"><tr><td style="padding:8px 20px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines(l).map(([k, v]) => `<tr><td width="80" valign="top" style="padding:12px 0;border-bottom:1px solid #f0e9d8;color:#7a6a45">${k}</td><td style="padding:12px 0;border-bottom:1px solid #f0e9d8;font-weight:bold;white-space:pre-wrap;word-break:break-word">${k === 'טלפון' || k === 'מייל' ? `<span dir="ltr">${esc(v)}</span>` : esc(v)}</td></tr>`).join('')}</table>
<p style="margin:20px 0 0">${l.phone ? link('https://wa.me/972' + digits(l.phone), 'וואטסאפ') + link('tel:+972' + digits(l.phone), 'חיוג') : ''}${l.email ? link('mailto:' + encodeURIComponent(l.email), 'מענה במייל') : ''}</p></td></tr></table>`;
  const port = Number(env.SMTP_PORT || 465);
  const mailer = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, ...(env.SMTP_PASS ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS.replace(/\s/g, '') } } : {}) });
  await mailer.sendMail({
    from: env.MAIL_FROM || env.SMTP_USER,
    to,
    ...(leads.length === 1 && leads[0].email ? { replyTo: leads[0].email } : {}),
    subject: leads.length === 1 ? `פנייה חדשה: ${leads[0].name} רוצה אתר` : `${leads.length} פניות חדשות לאתר`,
    text: leads.map((l) => lines(l).map((x) => x.join(': ')).join('\n')).join('\n\n'),
    html: `<!doctype html><html lang="he" dir="rtl"><body style="margin:0;background:#f6f1e4"><div dir="rtl" style="max-width:560px;margin:0 auto;padding:20px 16px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1204;text-align:right">
<h1 style="margin:0 0 16px;padding:18px 20px;border-radius:12px;background:#0b0b0c;color:#e8bd55;font-size:22px">${leads.length === 1 ? 'פנייה חדשה לאתר' : leads.length + ' פניות חדשות לאתר'}</h1>
${leads.map(card).join('')}
<p style="margin:0;color:#7a6a45;font-size:14px">נשלח מהטופס "רוצים אתר?" באתר סטודיו רויטל. כל הפניות נמצאות גם באזור הניהול, בלשונית "פניות".</p></div></body></html>`,
  });
  // מסמנים רק אחרי שליחה מוצלחת. פנייה שנמחקה בינתיים לא נוצרת מחדש.
  await Promise.all(docs.map((d) => d.ref.update({ mailedAt: Date.now() }).catch(() => {})));
  console.log(`נשלחו ${docs.length} פניות.`);
}
const HINTS = { EAUTH: 'Gmail דחה את ההתחברות. בודקים את SMTP_USER ואת SMTP_PASS (סיסמת אפליקציה).', EDNS: 'SMTP_HOST שגוי.', ESOCKET: 'אין חיבור לשרת המייל. בודקים את SMTP_HOST ואת SMTP_PORT.', ECONNECTION: 'אין חיבור לשרת המייל. בודקים את SMTP_HOST ואת SMTP_PORT.', EENVELOPE: 'כתובת השולח או הנמען לא תקינה.' };
main().catch((e) => { console.error('השליחה נכשלה:', String(e.message).startsWith('REVITAL_SERVICE_ACCOUNT') ? e.message : [e.code || e.name, HINTS[e.code]].filter(Boolean).join(' ')); process.exit(1); });
