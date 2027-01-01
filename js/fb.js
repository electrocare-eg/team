import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, EmailAuthProvider, reauthenticateWithCredential, updatePassword }
  from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, getDocs,
  setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, startAfter, getCountFromServer, serverTimestamp, onSnapshot, runTransaction, writeBatch }
  from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB2JGEl1fuNhdnO0UGcFMnKt91dWFrOQ8o",
  authDomain: "electrocare-app-32457.firebaseapp.com",
  projectId: "electrocare-app-32457",
  storageBucket: "electrocare-app-32457.firebasestorage.app",
  messagingSenderId: "803761090590",
  appId: "1:803761090590:web:0b298c519af90486b43e0f"
};

/* لو الملف ده اتحمّل مرتين (خلط نسختين وقت النشر) لازم نستخدم نفس التهيئة بدل ما نعمل واحدة تانية */
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = (() => {
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    return getFirestore(app);
  }
})();
setPersistence(auth, browserLocalPersistence).catch(() => {});

export {
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  signInWithEmailAndPassword, signOut, onAuthStateChanged,
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, startAfter, getCountFromServer, serverTimestamp, onSnapshot, runTransaction, writeBatch
};
