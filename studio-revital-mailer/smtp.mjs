// הגדרות שרת המייל כמו שהודבקו ב־GitHub Secrets. מנקה רווחים ותווים נסתרים (סימני כיוון נדבקים בקלות מטקסט בעברית).
// ההסברים מתארים רק את צורת הערכים, אף פעם לא את התוכן: הלוגים ציבוריים.
const clean = (v) => String(v || '').replace(/[\s\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '');
export function smtpConfig(env) {
  const port = Number(clean(env.SMTP_PORT) || 465), user = clean(env.SMTP_USER), pass = clean(env.SMTP_PASS);
  return { host: clean(env.SMTP_HOST), port, secure: port === 465, ...(pass ? { auth: { user, pass } } : {}) };
}
export function explainAuth(env, code) {
  const { host, auth = {} } = smtpConfig(env), { user = '', pass = '' } = auth, out = [];
  if (!/^[^@]+@[^@]+\.[^@.]+$/.test(user)) out.push('SMTP_USER הוא לא כתובת מייל מלאה.');
  if (/gmail\.com$/.test(host) && !/^[a-z]{16}$/i.test(pass)) out.push('SMTP_PASS לא נראה כמו סיסמת אפליקציה (16 אותיות באנגלית).');
  if (!out.length) out.push('הצורה של SMTP_USER ושל SMTP_PASS תקינה, אז כנראה הסיסמה נוצרה בחשבון אחר, בוטלה, או שיש בה אות שגויה.');
  return `Gmail דחה את ההתחברות${code ? ` (${code})` : ''}. ${out.join(' ')}`;
}
