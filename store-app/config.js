/*
 * הגדרות האתר.
 *
 * APP_NAME — השם שמופיע במסך הכניסה.
 * STORE_NAME — השם שיקבל הסניף הראשון כשהנתונים מהגרסה הקודמת (חנות אחת) עוברים לחנות הראשונה.
 * DEV_EMAILS — המיילים שמקבלים את תפקיד dev: הכי גבוה — מוסיף חנויות וקובע מנהל לכל חנות.
 *   (צריך להופיע גם ב־firestore.rules. בתוך claude.ai ה־dev הוא בעל/ת ה־Artifact.)
 *
 * FIREBASE_CONFIG — כל עוד הערך null, האתר עובד ב"מצב מקומי": המשתמשים, התפקידים והתאים נשמרים
 * בדפדפן הזה בלבד (טוב לניסיון). כדי שכל העובדים יראו את אותם נתונים מכל טלפון, ממלאים כאן את
 * הגדרות Firebase — ההוראות ב־README.md. (בתוך claude.ai האתר משתמש במסד הנתונים של Claude ולא ב־Firebase.) הערכים האלה אינם סודיים; האבטחה נעשית ב־firestore.rules.
 */
window.APP_NAME = 'ניהול חנות';
window.STORE_NAME = 'החנות שלי';
window.DEV_EMAILS = ['nave.ofek18@gmail.com'];
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCbF_ALogoz_EaKh6J5rk9qkh8hdWCJcXc",
  authDomain: "shop-management-d89a1.firebaseapp.com",
  projectId: "shop-management-d89a1",
  storageBucket: "shop-management-d89a1.firebasestorage.app",
  messagingSenderId: "508061795319",
  appId: "1:508061795319:web:1372eaf9ed5288917f24f2"
};
