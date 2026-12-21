/*
 * הגדרות האתר.
 *
 * STORE_NAME — השם שמופיע בראש האתר.
 *
 * FIREBASE_CONFIG — כל עוד הערך null, האתר עובד ב"מצב מקומי": המשתמשים, התפקידים והתאים נשמרים
 * בדפדפן הזה בלבד (טוב לניסיון). כדי שכל העובדים יראו את אותם נתונים מכל טלפון, ממלאים כאן את
 * הגדרות Firebase — ההוראות ב־README.md. (בתוך claude.ai האתר משתמש במסד הנתונים של Claude ולא ב־Firebase.) הערכים האלה אינם סודיים; האבטחה נעשית ב־firestore.rules.
 */
window.STORE_NAME = 'החנות שלי';
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCbF_ALogoz_EaKh6J5rk9qkh8hdWCJcXc",
  authDomain: "shop-management-d89a1.firebaseapp.com",
  projectId: "shop-management-d89a1",
  storageBucket: "shop-management-d89a1.firebasestorage.app",
  messagingSenderId: "508061795319",
  appId: "1:508061795319:web:1372eaf9ed5288917f24f2"
};
