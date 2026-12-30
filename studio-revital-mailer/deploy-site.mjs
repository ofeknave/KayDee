// מעלה אתר סטטי (SITE_DIR, ברירת מחדל studio-revital) ל־Firebase Hosting, לכתובת https://<SITE_ID>.web.app. רץ ב־GitHub Actions.
// יוצר את האתר ב־Firebase אם הוא עוד לא קיים, ובסוף בודק שהכתובת מגישה את הגרסה שהועלתה.
// משתני סביבה: REVITAL_SERVICE_ACCOUNT או KAYDEE_SERVICE_ACCOUNT, SITE_ID, SITE_DIR (לא חובה), CHECK_NAMES (לא חובה). לבדיקות: HOSTING_API, TEST_TOKEN, SKIP_CHECK.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import admin from 'firebase-admin';
import { parseServiceAccount } from './service-account.mjs';

const env = process.env, SITE = env.SITE_ID, API = env.HOSTING_API || 'https://firebasehosting.googleapis.com/v1beta1/';
const ROOT = fileURLToPath(new URL(`../${env.SITE_DIR || 'studio-revital'}/`, import.meta.url));
const SKIP = /^(README\.md|firestore\.rules|brand\/)/; // לא חלק מהאתר

async function main() {
  const secret = env.KAYDEE_SERVICE_ACCOUNT ? 'KAYDEE_SERVICE_ACCOUNT' : 'REVITAL_SERVICE_ACCOUNT';
  const sa = parseServiceAccount(env[secret], secret);
  const token = env.TEST_TOKEN || (await admin.credential.cert(sa).getAccessToken()).access_token;
  const call = async (method, path, body) => {
    const r = await fetch(API + path, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(`${method} ${path.split('?')[0].replace(sa.project_id, '…')}: ${r.status} ${(data.error && data.error.message) || ''}`), { status: r.status });
    return data;
  };

  const own = `projects/${sa.project_id}/sites`;
  // CHECK_NAMES: רק בודק אילו שמות פנויים (validateOnly), בלי ליצור או להעלות כלום
  if (env.CHECK_NAMES) {
    for (const name of env.CHECK_NAMES.split(/[\s,]+/).filter(Boolean)) console.log(name, await call('POST', `${own}?siteId=${encodeURIComponent(name)}&validateOnly=true`, {}).then(() => 'פנוי', (e) => (/reserved|already/i.test(e.message) ? 'תפוס' : e.message)));
    return;
  }
  const exists = await call('GET', `${own}/${SITE}`).then(() => true, (e) => { if (e.status === 404) return false; throw e; });
  if (!exists) { await call('POST', `${own}?siteId=${SITE}`, {}); console.log(`נוצר האתר ${SITE}.web.app`); }

  const files = {}, byHash = {};
  readdirSync(ROOT, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).forEach((f) => {
    const full = `${f.parentPath || f.path}/${f.name}`.replace(/\/+/g, '/'), rel = full.slice(ROOT.length);
    if (SKIP.test(rel) || rel.startsWith('.')) return;
    const gz = gzipSync(readFileSync(full), { level: 9 }), hash = createHash('sha256').update(gz).digest('hex');
    files['/' + rel] = hash; byHash[hash] = gz;
  });
  // תמיד לבדוק אם יש גרסה חדשה, כדי שעדכונים יופיעו מיד. השיר גדול ולא משתנה, ולכן נשמר ליום.
  const config = { headers: [{ glob: '**', headers: { 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } }, { glob: '**/*.mp3', headers: { 'Cache-Control': 'public, max-age=86400' } }] };
  const version = (await call('POST', `sites/${SITE}/versions`, { config })).name;
  const need = await call('POST', `${version}:populateFiles`, { files });
  for (const hash of need.uploadRequiredHashes || []) {
    const r = await fetch(`${need.uploadUrl}/${hash}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' }, body: byHash[hash] });
    if (!r.ok) throw new Error(`העלאת קובץ נכשלה: ${r.status}`);
  }
  await call('PATCH', `${version}?updateMask=status`, { status: 'FINALIZED' });
  await call('POST', `sites/${SITE}/releases?versionName=${encodeURIComponent(version)}`, {});
  console.log(`הועלו ${Object.keys(files).length} קבצים.`);

  if (env.SKIP_CHECK) return;
  const want = readFileSync(ROOT + 'index.html', 'utf8');
  for (let i = 0; i < 24; i++) {
    const got = await fetch(`https://${SITE}.web.app/`, { cache: 'no-store' }).then((r) => r.text(), () => '');
    if (got === want) return console.log(`באוויר: https://${SITE}.web.app/`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error('הקבצים הועלו, אבל הכתובת עוד לא מגישה אותם. אתר חדש יכול לקחת כמה דקות.');
}
main().catch((e) => { console.error('ההעלאה נכשלה:', e.message); process.exit(1); });
