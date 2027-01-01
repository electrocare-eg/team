/* القائمة حسب الدور — دالة واحدة قابلة للاختبار من غير متصفح.
   القاعدة: الشاشة اللي الدور مش من حقه ما تظهرش أصلًا في الشريط.
   «الرئيسية» أول الشريط و«الحساب» آخره لكل الأدوار، و«المزيد» محجوز جواه عشان
   مكتبة الأدوات ما تبقاش من غير مدخل. */
export const NAV_ITEMS = [
  { key: "home", label: "الرئيسية", icon: "M4 11l8-7 8 7v9H4z", perm: null, pin: "first" },
  { key: "work", label: "الشغل", icon: "M7 4h10v3H7zM5 7h14v13H5zM9 12h6M9 16h4", perm: "bookings.read" },
  { key: "parts", label: "المخزن", icon: "M4 7h16v13H4zM4 7l2-3h12l2 3M9 12h6", perm: "parts.read" },
  { key: "requests", label: "الطلبات", icon: "M7 4h10v16H7zM10 8h4M10 12h4M10 16h2", perm: "parts.read" },
  { key: "invoices", label: "الفواتير", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", perm: "invoices.read" },
  { key: "diag", label: "التشخيص", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8", perm: null },
  { key: "more", label: "المزيد", icon: "M5 12h14M12 5v14", perm: null },
  { key: "account", label: "الحساب", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5", perm: null, pin: "last" }
];

export function navFor(canFn, max = 6) {
  const allowed = NAV_ITEMS.filter((n) => n.pin || !n.perm || canFn(n.perm));
  const first = allowed.filter((n) => n.pin === "first");
  const last = allowed.filter((n) => n.pin === "last");
  let middle = allowed.filter((n) => !n.pin);
  const room = max - first.length - last.length;
  if (middle.length > room) {
    const more = middle.find((n) => n.key === "more");
    const others = middle.filter((n) => n.key !== "more");
    middle = [...others.slice(0, Math.max(0, room - (more ? 1 : 0))), ...(more ? [more] : [])];
  }
  return [...first, ...middle, ...last];
}
