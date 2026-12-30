# אתר העסק לבניית אתרים

קבצים סטטיים בלבד, בלי שלב build. מבקרים כותבים שם עסק, בוחרים תחום ורואים אתר לדוגמה שלם, במחשב ובטלפון, שאפשר לפתוח במסך מלא.

- **פרטי העסק:** `config.js` (שם, וואטסאפ, טלפון, מייל). בלי `WHATSAPP` או `MAILER` הטופס לא שולח, ואומר זאת.
- **הפניות:** בוואטסאפ נפתחת ללקוח הודעה מוכנה. במייל הפנייה נשלחת ברקע דרך `web-studio-mailer/Code.gs`, שרץ ב־Google Apps Script בחשבון של בעל האתר, ומגיעה עם כפתור וואטסאפ מול הלקוח. אחרי שינוי ב־`Code.gs` מעדכנים שם את הקוד ופורסים גרסה חדשה (ניהול הפריסות → עריכה), כדי שהכתובת ב־`MAILER` לא תשתנה.
- **אתרי הדוגמה:** `demos.js` (תוכן ומבנה) ו־`demos.css` (עיצוב). הצילומים נטענים ישירות מ־Unsplash, ברישיון חופשי.
- **השירותים:** המערך `SERVICES` ב־`app.js`.
- **צילומי העבודות:** `works/`, עם נתוני דוגמה בלבד.

## הרצה מקומית

```bash
cd web-studio && python3 -m http.server 8080
```

## העלאה לאוויר

כל עדכון ב־main עולה ל־https://ofeknave.github.io/KayDee/sites/ דרך `.github/workflows/deploy-daily-app.yml`.

ל־Firebase Hosting (https://kaydee.web.app) מעלה `.github/workflows/kaydee-hosting.yml`, אחרי שמגדירים ב־GitHub את ה־Secret בשם `KAYDEE_SERVICE_ACCOUNT` (תוכן קובץ ה־JSON מ־Firebase: Project settings → Service accounts → Generate new private key).
