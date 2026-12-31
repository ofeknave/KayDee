# אתר העסק לבניית אתרים

קבצים סטטיים בלבד, בלי שלב build. מבקרים כותבים שם עסק, בוחרים תחום ורואים אתר לדוגמה שלם, במחשב ובטלפון, שאפשר לפתוח במסך מלא.

- **אזור הניהול:** `admin/`, בכניסה עם חשבון Google של בעל האתר. משם עורכים טקסטים, עבודות, שירותים, שאלות, פרטי קשר ואת המודעה הקופצת. התוכן נשמר ב־Firestore (`site/content`, והגרסה שלפניו ב־`site/previous`), תמונות ב־`images/`, וקודי קופון ב־`coupons/` (מסמך לכל קוד; אפשר לבדוק קוד, לא לקבל רשימה). ההרשאות ב־`web-studio-firebase/firestore.rules`.
- **ברירת המחדל של התוכן:** `content.js`. מה שנשמר בניהול גובר עליה.
- **חיבורים:** `config.js` (שולח המיילים ו־Firebase).
- **הפניות:** בוואטסאפ נפתחת ללקוח הודעה מוכנה. במייל הפנייה נשלחת ברקע דרך `web-studio-mailer/Code.gs`, שרץ ב־Google Apps Script בחשבון של בעל האתר, ומגיעה עם כפתור וואטסאפ מול הלקוח. אחרי שינוי ב־`Code.gs` מעדכנים שם את הקוד ופורסים גרסה חדשה (ניהול הפריסות → עריכה), כדי שהכתובת ב־`MAILER` לא תשתנה.
- **אתרי הדוגמה:** `demos.js` (תוכן ומבנה) ו־`demos.css` (עיצוב). הצילומים נטענים ישירות מ־Unsplash, ברישיון חופשי.
- **צילומי העבודות:** `works/`, עם נתוני דוגמה בלבד.

## הרצה מקומית

```bash
cd web-studio && python3 -m http.server 8080
```

## העלאה לאוויר

כל עדכון ב־main עולה ל־https://ofeknave.github.io/KayDee/sites/ דרך `.github/workflows/deploy-daily-app.yml`.

ל־Firebase Hosting (https://smartsites.web.app, וגם https://kaydee.web.app) מעלים מ־Cloud Shell:

```bash
cd ~/kd && git pull && firebase deploy --only hosting,firestore:rules --project kaydee-2d2c2
```
