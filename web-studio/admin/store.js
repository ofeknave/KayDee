// הכניסה והשמירה מול Firebase. מי רשאי לשמור נקבע בשרת, ב־firestore.rules, ולא כאן
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, serverTimestamp, setDoc, writeBatch } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const app = initializeApp(window.SITE.FIREBASE);
const auth = getAuth(app);
const db = getFirestore(app);
auth.languageCode = 'iw';

export const onUser = (f) => onAuthStateChanged(auth, f);
export const login = () => signInWithPopup(auth, new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' }));
export const logout = () => signOut(auth);

const read = async (id) => { const d = await getDocFromServer(doc(db, 'site', id)); return d.exists() ? d.data().json : ''; };
export const load = () => read('content');
// המסמך previous פתוח רק למנהל, ולכן גם משמש לבדיקה שהחשבון מורשה
export const loadPrevious = () => read('previous');

export async function save(json, before) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'site', 'content'), { json, at: serverTimestamp() });
  if (before) batch.set(doc(db, 'site', 'previous'), { json: before, at: serverTimestamp() });
  await batch.commit();
}

export const saveImage = (id, data) => setDoc(doc(db, 'images', id), { data });
export const loadImage = async (id) => (await getDocFromServer(doc(db, 'images', id))).data().data;
// מוחקים תמונות שאף גרסה לא משתמשת בהן
export async function tidyImages(used) {
  const all = await getDocsFromServer(collection(db, 'images'));
  await Promise.all(all.docs.filter((d) => !used.includes(d.id)).map((d) => deleteDoc(d.ref)));
}
