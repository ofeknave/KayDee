# סטודיו רויטל

אתר ואפליקציית ניהול לסטודיו למחול. קבצים סטטיים בלבד, בלי שלב build.

- **האתר:** לוח שיעורים שבועי עם סינון לפי סגנון וגיל, הודעות ופרטי קשר.
- **הרשמה:** ברגיל נרשמים לסטודיו בכללי, והניהול משבץ לשיעורים. בעריכת שיעור אפשר להפעיל "הרשמה נפרדת לשיעור הזה".
- **מוזיקת רקע:** `song.mp3` מתנגן בלולאה. דפדפנים חוסמים צליל אוטומטי, ולכן הוא מתחיל בדרך כלל בלחיצה הראשונה. כפתור התו מכבה ומדליק, והבחירה נשמרת.
- **לוגו:** בתיקייה `brand/`, כווקטור (`.svg`) וכ־PNG גדול, עם רקע שחור ובלי רקע.
- **ניהול** (`#manage`): אישור בקשות, תלמידים, נוכחות, שיעורים, הודעות ופרטי הסטודיו. מקום בשיעור נתפס רק אחרי אישור.

## הרצה מקומית

```bash
cd studio-revital && python3 -m http.server 8080
```

## מצב הדגמה

כל עוד `FIREBASE_CONFIG = null` ב־`config.js`, הכל נשמר בדפדפן הזה בלבד, אין סיסמה לניהול, והרשמות **לא מגיעות לסטודיו**. מערכת השעות היא דוגמה.

## חיבור אמיתי (Firebase)

1. <https://console.firebase.google.com> → **Add project** (פרויקט נפרד לסטודיו).
2. **Authentication → Sign-in method** → מפעילים **Email/Password**. אחר כך **Users → Add user** ויוצרים חשבון לניהול. מעתיקים את ה־**User UID**.
3. **Firestore Database → Create database** (Production mode). בלשונית **Rules** מדביקים את `firestore.rules` → **Publish**.
4. בלשונית **Data** יוצרים collection בשם `admins`, עם מסמך שה־Document ID שלו הוא ה־UID (שדה כלשהו, למשל `name`).
5. **Project settings → Your apps → Web** → מעתיקים את `firebaseConfig` ל־`config.js`.
6. **Authentication → Settings → Authorized domains** → מוסיפים `ofeknave.github.io`.
7. נכנסים לניהול ומזינים שיעורים ופרטי סטודיו.

טופס ההרשמה פתוח לכולם. אם מגיע ספאם, מפעילים Firebase App Check.

## גלריה ומפה

תמונות מעלים בלשונית "גלריה" (עד 60). הן מכווצות בדפדפן ונשמרות ב־Firestore, כי Firebase Storage דורש מסלול בתשלום. המפה מופיעה כשממלאים כתובת ב"פרטי הסטודיו".

## הרשמות בוואטסאפ ומיילים על פניות

אחרי הרשמה נפתחת ללקוח הודעת וואטסאפ מוכנה אל הטלפון שב"פרטי הסטודיו", והלקוח לוחץ על שליחה. הבקשה נשמרת בכל מקרה בלשונית "בקשות". לא נשלח עליה מייל.

GitHub מכבה תזמונים אחרי 60 יום בלי שינוי בפרויקט, ולכן ה־workflow מפעיל את עצמו מחדש פעם בשבוע. אם המיילים בכל זאת נעצרים ליומיים, אזור הניהול מציג אזהרה.

"השארת פרטים" (פרטי הסטודיו ← שורת "רוצים אתר?") פותחת ללקוח טופס, והפניות מופיעות בלשונית "פניות". כדי שיישלחו גם במייל, `studio-revital-mailer/` רץ ב־GitHub Actions בערך כל 10 דקות. מגדירים פעם אחת ב־GitHub: **Settings → Secrets and variables → Actions**:

| Secret | מה שמים |
|---|---|
| `REVITAL_SERVICE_ACCOUNT` | כל תוכן קובץ ה־JSON מ־Firebase: Project settings → Service accounts → Generate new private key |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` |
| `SMTP_USER` | כתובת ה־Gmail ששולחת |
| `SMTP_PASS` | App Password של Gmail (לא הסיסמה הרגילה) |

הקובץ והסיסמה סודיים: רק ב־Secrets, לא בקוד ולא בצ'אט. בלעדיהם ה־workflow מדלג. ה־`SMTP_*` משותפים עם `daily-app-mailer`.

## העלאה לאוויר

האתר נמצא ב־https://studiorevital.web.app (Firebase Hosting). כל עדכון של `studio-revital/` ב־main עולה לבד דרך `.github/workflows/studio-revital-hosting.yml`, עם ה־Secret `REVITAL_SERVICE_ACCOUNT`. הכתובת הישנה ב־GitHub Pages מפנה לחדשה (`studio-revital-moved/`).
