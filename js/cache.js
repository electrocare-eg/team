/* كاش الجلسة واليوم — الهدف: كل مجموعة تتقرا مرة واحدة، والمخزن مرة في اليوم */
const S = new Map();

export function sessionGet(key, fetcher) {
  if (S.has(key)) return S.get(key);
  const p = Promise.resolve().then(fetcher).catch((e) => { S.delete(key); throw e; });
  S.set(key, p);
  return p;
}
export function sessionSet(key, value) { S.set(key, Promise.resolve(value)); }
export function sessionDrop(key) { S.delete(key); }
export function sessionClear() { S.clear(); }

const DAY_PREFIX = "ec-day:";
export function dayGet(key, fetcher) {
  const k = DAY_PREFIX + key;
  try {
    const raw = localStorage.getItem(k);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.day === new Date().toDateString() && o.value !== undefined) return Promise.resolve(o.value);
    }
  } catch (e) { /* كاش تالف — بنعيد التحميل */ }
  return Promise.resolve().then(fetcher).then((value) => {
    try { localStorage.setItem(k, JSON.stringify({ day: new Date().toDateString(), at: Date.now(), value })); } catch (e) {}
    return value;
  });
}
export function dayAt(key) {
  try {
    const raw = localStorage.getItem(DAY_PREFIX + key);
    if (!raw) return null;
    const o = JSON.parse(raw);
    return o && o.at ? new Date(o.at) : null;
  } catch (e) { return null; }
}
export function dayDrop(key) { try { localStorage.removeItem(DAY_PREFIX + key); } catch (e) {} }
