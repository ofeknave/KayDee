// קורא את ה־JSON של Service Account כמו שהודבק ב־GitHub Secrets, וסולח לטעויות הדבקה נפוצות.
// בהודעות השגיאה יש רק תיאור של הבעיה, אף פעם לא חלק מהתוכן: הלוגים ציבוריים.
export function parseServiceAccount(raw, name = 'REVITAL_SERVICE_ACCOUNT') {
  let s = String(raw || '').replace(/^\uFEFF/, '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  if (/^"type"/.test(s)) s = '{' + s; // הסוגר הפותח לא הועתק
  if (/^\{/.test(s) && !/\}$/.test(s) && /"universe_domain"\s*:\s*"[^"]*",?$/.test(s)) s = s.replace(/,$/, '') + '}';
  // ירידות שורה אמיתיות בתוך המפתח במקום \n
  s = s.replace(/("private_key"\s*:\s*")([^"]*)(")/, (_, a, key, b) => a + key.replace(/\r?\n/g, '\\n') + b);
  let sa;
  try { sa = JSON.parse(s); } catch (e) { throw new Error(name + ' לא תקין: ' + why(s)); }
  if (typeof sa === 'string') return parseServiceAccount(sa, name); // הודבק עם מירכאות מסביב
  if (!sa || !sa.private_key || !sa.client_email || !sa.project_id) throw new Error(name + ' לא תקין: זה JSON, אבל לא קובץ של Service Account.');
  return sa;
}
function why(s) {
  if (/^-----BEGIN/.test(s)) return 'הודבק רק המפתח, וצריך את כל הקובץ.';
  if (/^[A-Za-z]:\\|\.json"?$/.test(s) && s.length < 400) return 'הודבק שם הקובץ, וצריך את התוכן שלו.';
  if (/firebase-admin|initializeApp|require\(/.test(s)) return 'הודבקה דוגמת הקוד מהעמוד, וצריך את תוכן הקובץ שירד.';
  if (/apiKey|firebaseConfig/.test(s)) return 'הודבק firebaseConfig, וצריך את הקובץ מ־Service accounts.';
  if (!s.includes('{') && !s.includes('"')) return `זה לא תוכן של קובץ JSON (${s.length < 100 ? 'טקסט קצר מדי' : 'אין בו סוגריים מסולסלים'}).`;
  if (!s.startsWith('{')) return 'חסרה ההתחלה של הקובץ, או שיש טקסט לפניה.';
  if (!s.endsWith('}')) return 'חסר הסוף של הקובץ, או שיש טקסט אחריו.';
  return 'ההתחלה והסוף במקום, אבל משהו באמצע השתבש.';
}
