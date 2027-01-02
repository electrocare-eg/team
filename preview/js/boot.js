/* أول رسم فوري — الشريط والهيكل قبل أي تحميل لـFirebase.
   بيقرا آخر دور معروف من localStorage (نفس مفتاح app.js)، وبعدين يحمّل التطبيق. */
import { el, loadingState } from "./ui.js?v=551";
import { navFor } from "./nav.js?v=551";
import { can } from "./roles.js?v=551";

const root = document.getElementById("root");
let cached = null;
try { cached = JSON.parse(localStorage.getItem("ec-last-me") || "null"); } catch (e) { cached = null; }

if (root && cached && cached.role) {
  const acct = el("button", { class: "acct-btn", title: "الحساب", onclick: () => { location.hash = "#/account"; } },
    el("span", { html: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>' }));
  const items = navFor((perm) => can(cached, perm), 5);
  const nav = el("nav", { class: "tabs" },
    items.map((n) => el("button", { class: n.key === "home" ? "on" : "", onclick: () => { location.hash = "#/" + n.key; } },
      el("span", { html: `<svg viewBox="0 0 24 24"><path d="${n.icon}"/></svg>` }), n.label))
  );
  root.replaceChildren(el("div", {}, acct, el("div", { class: "page" }, loadingState()), nav));
  root.hidden = false;
  try { performance.mark("ec:shell"); } catch (e) {}
  const boot = document.getElementById("boot");
  if (boot) boot.hidden = true;
}

/* مش مسجل دخول؟ شاشة الدخول تظهر فورًا مش بعد ما Firebase يرد */
if (root && !(cached && cached.role)) {
  const card = el("div", { class: "login" },
    el("div", { class: "login-card" },
      el("div", { class: "logo" }, el("img", { src: "icon-192.png", alt: "" }),
        el("div", {}, el("h1", {}, "إلكتروكير تيم"), el("div", { class: "tiny", style: "color:#2ED9C3" }, "نظام التشغيل الداخلي"))),
      el("p", { class: "sub" }, "دخول الموظفين — كل موظف بحسابه."),
      el("label", {}, "الإيميل"),
      el("input", { id: "email", type: "email", autocomplete: "username", placeholder: "اكتب إيميلك" }),
      el("label", {}, "كلمة السر"),
      el("input", { id: "pass", type: "password", autocomplete: "current-password", placeholder: "••••••••" }),
      el("div", { id: "loginErr", class: "login-err" }, "بنجهّز الدخول…"),
      el("button", { class: "btn primary block", id: "loginBtn", disabled: true }, "دخول")
    ));
  root.replaceChildren(card);
  root.hidden = false;
  const bootEl = document.getElementById("boot");
  if (bootEl) bootEl.hidden = true;
}

/* التطبيق نفسه (ومعه Firebase) بيتحمّل بعد ما الشريط ظهر */
import("./app.js?v=551").catch(() => {});

/* الأوفلاين: تسجيل الـservice worker من هنا (boot.js بيشتغل دايمًا — مش لازم المستخدم يكون مسجل أو الأرقام ظهرت) */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const startSW = () => {
    const go = () => { try { navigator.serviceWorker.register("./sw.js").catch(() => {}); } catch (e) {} };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 6000 }); else setTimeout(go, 3000);
  };
  setTimeout(startSW, 6000);
}
