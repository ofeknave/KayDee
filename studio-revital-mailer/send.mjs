// שולח למנהלים מייל על פניות חדשות מ"רוצים אתר?" באתר סטודיו רויטל. רץ ב־GitHub Actions.
// קורא leads שעוד לא נשלחו (mailedAt == null), שולח מייל אחד לכתובת שב־private/leads, ומסמן אותן.
// ה־repo ציבורי ולכן גם הלוגים: לא מדפיסים כאן כתובות, שמות או טלפונים.
// משתני סביבה: REVITAL_SERVICE_ACCOUNT, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM (לא חובה).
// לבדיקות: FIRESTORE_EMULATOR_HOST ו־GCLOUD_PROJECT.
import admin from 'firebase-admin';
import nodemailer from 'nodemailer';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const env = process.env;

async function main() {
  admin.initializeApp(env.FIRESTORE_EMULATOR_HOST ? { projectId: env.GCLOUD_PROJECT } : { credential: admin.credential.cert(JSON.parse(env.REVITAL_SERVICE_ACCOUNT)) });
  const db = admin.firestore();
  const to = ((await db.doc('private/leads').get()).data() || {}).email;
  if (!to) return console.log('לא הוגדר מייל לקבלת פניות.');
  const docs = (await db.collection('leads').where('mailedAt', '==', null).limit(50).get()).docs;
  if (!docs.length) return console.log('אין פניות חדשות.');

  const leads = docs.map((d) => d.data()).sort((a, b) => a.createdAt - b.createdAt);
  const when = (t) => new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
  const lines = (l) => [['טלפון', l.phone], ['מייל', l.email], ['הודעה', l.note], ['נשלח', when(l.createdAt)]].filter((x) => x[1]);
  const port = Number(env.SMTP_PORT || 465);
  const mailer = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, ...(env.SMTP_PASS ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}) });
  await mailer.sendMail({
    from: env.MAIL_FROM || env.SMTP_USER,
    to,
    ...(leads.length === 1 && leads[0].email ? { replyTo: leads[0].email } : {}),
    subject: leads.length === 1 ? `פנייה חדשה: ${leads[0].name} רוצה אתר` : `${leads.length} פניות חדשות לאתר`,
    text: leads.map((l) => [l.name, ...lines(l).map((x) => x.join(': '))].join('\n')).join('\n\n'),
    html: `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px">${leads.map((l) => `<h3>${esc(l.name)}</h3>${lines(l).map(([k, v]) => `<p style="margin:4px 0;white-space:pre-wrap"><b>${k}:</b> ${esc(v)}</p>`).join('')}`).join('<hr>')}</div>`,
  });
  // מסמנים רק אחרי שליחה מוצלחת. פנייה שנמחקה בינתיים לא נוצרת מחדש.
  await Promise.all(docs.map((d) => d.ref.update({ mailedAt: Date.now() }).catch(() => {})));
  console.log(`נשלחו ${docs.length} פניות.`);
}
main().catch((e) => { console.error('השליחה נכשלה:', e.code || e.name); process.exit(1); });
