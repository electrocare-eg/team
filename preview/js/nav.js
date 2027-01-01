/* القائمة حسب الدور — دالة واحدة قابلة للاختبار من غير متصفح.
   القاعدة: الشاشة اللي الدور مش من حقه ما تظهرش أصلًا في الشريط. */
export const NAV_ITEMS = [
  { key: "home", label: "الرئيسية", icon: "M4 11l8-7 8 7v9H4z", perm: null, always: true },
  { key: "work", label: "الشغل", icon: "M7 4h10v3H7zM5 7h14v13H5zM9 12h6M9 16h4", perm: "bookings.read" },
  { key: "parts", label: "المخزن", icon: "M4 7h16v13H4zM4 7l2-3h12l2 3M9 12h6", perm: "parts.read" },
  { key: "requests", label: "الطلبات", icon: "M7 4h10v16H7zM10 8h4M10 12h4M10 16h2", perm: "parts.read" },
  { key: "invoices", label: "الفواتير", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", perm: "invoices.read" },
  { key: "diag", label: "التشخيص", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8", perm: null },
  { key: "more", label: "المزيد", icon: "M5 12h14M12 5v14", perm: null, always: true }
];

/* MAX = أقصى عدد أزرار في الشريط السفلي على الموبايل */
export function navFor(canFn, max = 5) {
  const allowed = NAV_ITEMS.filter((n) => n.always || !n.perm || canFn(n.perm));
  if (allowed.length <= max) return allowed;
  /* لو زاد العدد: الرئيسية + أول (max-2) مسموح + المزيد */
  const first = allowed.filter((n) => n.always);
  const middle = allowed.filter((n) => !n.always);
  return [...first.slice(0, 1), ...middle.slice(0, max - 2), first[first.length - 1]];
}
