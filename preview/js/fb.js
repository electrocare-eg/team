import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence, EmailAuthProvider, reauthenticateWithCredential, updatePassword }
  from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDoc, getDocs,
  setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, startAfter, startAt, endAt, getCountFromServer, serverTimestamp, onSnapshot, runTransaction, writeBatch }
  from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

import { firebaseConfig as PROD_CONFIG } from "./fb.config.prod.js?v=prev36";
import { firebaseConfig as TEST_CONFIG } from "./fb.config.test.js?v=prev36";

import { decideEnv } from "./env.js?v=prev36";
const IS_PREVIEW = (typeof location !== "undefined") && location.pathname.indexOf("/preview/") >= 0;
const DECISION = decideEnv(IS_PREVIEW, PROD_CONFIG, TEST_CONFIG);
if (!DECISION.ok) {
  /* fail-closed: التطبيق ما بيشتغلش خالص بدل ما يكتب في المشروع الغلط */
  const err = new Error("ENV_MISMATCH:" + DECISION.reason);
  err.envMismatch = DECISION.reason;
  throw err;
}
const firebaseConfig = DECISION.cfg;
export const ENV_NAME = DECISION.env;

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

/* ---------- عدّاد قراءات فايرستور (نسخة المعاينة بس) ----------
   كل قراءة مستند بتتعدّ: getDoc = 1 · getDocs = عدد المستندات (وأي استعلام بيرجع صفر بيتحسب 1)
   onSnapshot = مستندات اللقطة الأولى + التغييرات · getCountFromServer = 1 (تقديري) */
const __meter = (window.__FS_METER = window.__FS_METER || { rows: [], on: true });
function __colOf(ref) {
  try {
    if (!ref) return "?";
    if (typeof ref.path === "string" && ref.path) return ref.path;
    const q = ref._query || (ref.query && ref.query._query);
    if (q && q.path && typeof q.path.canonicalString === "function") {
      const c = q.path.canonicalString();
      return c || "?";
    }
    if (ref.type === "document" && ref.converter == null && ref.path) return ref.path;
    return ref.type || "?";
  } catch (e) { return "?"; }
}
function __log(kind, ref, docs, billed) {
  if (!__meter.on) return;
  __meter.rows.push({ screen: location.hash || "#/", kind, col: __colOf(ref), docs, billed, t: Date.now() });
}
const getDocM = async (ref) => { const s = await getDoc(ref); __log("getDoc", ref, s.exists() ? 1 : 0, 1); return s; };
const getDocsM = async (q) => { const s = await getDocs(q); __log("getDocs", q, s.size, Math.max(1, s.size)); return s; };
const getCountM = async (q) => { const s = await getCountFromServer(q); __log("count", q, s.data().count, 1); return s; };
const onSnapshotM = (ref, ...rest) => {
  let first = true;
  const cb = typeof rest[0] === "function" ? rest[0] : null;
  const wrapped = (snap) => {
    if (first) { __log("onSnapshot", ref, snap.size, Math.max(1, snap.size)); first = false; }
    else { const n = typeof snap.docChanges === "function" ? snap.docChanges().length : 0; __log("onSnapshot-change", ref, n, n); }
    if (cb) cb(snap);
  };
  const args = rest.slice();
  if (cb) args[0] = wrapped;
  return onSnapshot(ref, ...args);
};

export {
  getDocM,  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  signInWithEmailAndPassword, signOut, onAuthStateChanged,
  collection, doc, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, startAfter, startAt, endAt, serverTimestamp, runTransaction, writeBatch,
  getDocM as getDoc, getDocsM as getDocs, getCountM as getCountFromServer, onSnapshotM as onSnapshot
};
