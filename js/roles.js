/* الأدوار والصلاحيات — وحدة صغيرة مستقلة عن Firebase.
   الشريط بيرسم منها قبل ما التطبيق الكبير يتحمّل، فمينفعش تعتمد على أي حاجة تانية. */
export const ROLES = {
  admin: "مدير النظام",
  ops: "المشرف",
  tech: "فني الصيانة",
  accountant: "المحاسب",
  inventory: "أمين المخزن"
};

const PERM = {
  admin:       ["bookings.read", "bookings.write", "wo.read.all", "wo.assign", "wo.write", "diag.write", "repair.write",
                "parts.read", "parts.write", "parts.approve", "invoices.read", "invoices.write", "payments.write",
                "warranty.read", "warranty.write", "reports.read", "users.manage", "settings.manage", "audit.read"],
  ops:         ["bookings.read", "bookings.write", "wo.read.all", "wo.assign", "wo.write", "reports.read", "warranty.read"],
  tech:        ["bookings.read.own", "wo.read.own", "wo.status", "diag.write", "repair.write", "parts.read", "parts.request"],
  accountant:  ["bookings.read", "wo.read.all", "invoices.read", "invoices.write", "payments.write", "reports.read", "warranty.read"],
  inventory:   ["parts.read", "parts.write", "parts.approve", "reports.read"]
};

export function can(user, perm) {
  if (!user || !user.role) return false;
  return (PERM[user.role] || []).includes(perm);
}
