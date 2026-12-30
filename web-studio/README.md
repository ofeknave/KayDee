# אתר העסק לבניית אתרים

קבצים סטטיים בלבד, בלי שלב build. מבקרים כותבים שם עסק, בוחרים תחום ורואים אתר לדוגמה משתנה במקום.

- **פרטי העסק:** `config.js` (שם, וואטסאפ, טלפון, מייל). בלי וואטסאפ או מייל הטופס לא שולח, ואומר זאת.
- **הפניות:** נפתחת ללקוח הודעה מוכנה בוואטסאפ או במייל. שום דבר לא נשמר באתר.
- **הדוגמאות והשירותים:** המערכים `KINDS`, `ART` ו־`SERVICES` ב־`app.js`.
- **צילומי העבודות:** `works/`, עם נתוני דוגמה בלבד.

## הרצה מקומית

```bash
cd web-studio && python3 -m http.server 8080
```

## העלאה לאוויר

כל עדכון ב־main עולה ל־https://ofeknave.github.io/KayDee/sites/ דרך `.github/workflows/deploy-daily-app.yml`.

ל־Firebase Hosting (https://kaydee.web.app) מעלה `.github/workflows/kaydee-hosting.yml`, אחרי שמגדירים ב־GitHub את ה־Secret בשם `KAYDEE_SERVICE_ACCOUNT` (תוכן קובץ ה־JSON מ־Firebase: Project settings → Service accounts → Generate new private key).
