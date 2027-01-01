import { db, collection, doc, getDocs, setDoc, deleteDoc, serverTimestamp } from "./fb.js?v=prev10";
import { el, toast, arNum, fmtDate, openSheet, emptyState, loadingState } from "./ui.js?v=prev10";
import { can, ROLES, listUsers, editRecord, logActivity, nextTechNumber } from "./store.js?v=prev10";

export async function renderTeam(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const users = await listUsers().catch(() => []);
  const techs = users.filter((u) => u.role === "tech");
  const others = users.filter((u) => u.role !== "tech");
  const activeAdmins = users.filter((u) => u.role === "admin" && u.active !== false);
  /* المسح: مش لحسابك، ومش لآخر مدير نظام مفعّل */
  const canRemove = (u) => can(ME, "users.manage") && u.id !== ME.uid && (u.role !== "admin" || activeAdmins.length > 1);

  const row = (u) => el("div", { class: "card" },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, u.name || u.email || "—"),
        el("div", { class: "muted" }, [u.phone, u.specialty].filter(Boolean).join(" · ") || u.email || "")),
      el("span", { class: "pill " + (u.active === false ? "late" : "done") }, (u.active === false ? "موقوف · " : "") + (ROLES[u.role] || "بدون دور"))),
    can(ME, "users.manage")
      ? el("div", { class: "actions" },
          el("button", { class: "btn sm ghost", onclick: async () => {
            try {
              await editRecord("users", u.id, u, { active: u.active === false }, ME, u.email || u.id, ["active"]);
              toast(u.active === false ? "اتفعّل" : "اتوقف"); location.reload();
            } catch (err) { toast("مقدرتش: " + (err.code || err.message || err), true); }
          } }, u.active === false ? "تفعيل" : "إيقاف"),
          canRemove(u) ? el("button", { class: "btn sm danger", onclick: () => removeUser(ME, u) }, "مسح") : null)
      : null);

  page.replaceChildren(
    el("div", { class: "row between" },
      el("div", {}, el("h2", { class: "title" }, "الفريق"),
        el("div", { class: "subtitle" }, arNum(techs.length) + " فني · " + arNum(users.length) + " حساب")),
      can(ME, "users.manage")
        ? el("button", { class: "btn primary sm", onclick: () => openAddTech(ME) }, "+ إضافة فني")
        : null),
    el("div", { class: "section-title" }, "الفنيون"),
    ...(techs.length ? techs.map(row) : [emptyState("مفيش فنيين لسه.")]),
    el("div", { class: "section-title" }, "باقي الحسابات"),
    ...(others.length ? others.map(row) : [emptyState("—")])
  );
  return page;
}

async function removeUser(ME, u) {
  if (u.id === ME.uid) { toast("مش ممكن تمسح حسابك انت.", true); return; }
  const label = u.name || u.email || u.id;
  if (!confirm(`مسح «${label}» نهائي؟\n\nهيتشال من التطبيق، وهيتوقف دخوله خالص. مش هيقدر يدخل تاني.`)) return;
  try {
    await deleteDoc(doc(db, "users", u.id));
  } catch (err) {
    toast("مقدرتش أمسح: " + (err.code || err.message || err), true);
    return;
  }
  try { await logActivity(ME, "مسح حساب", u.email || u.id, label); } catch (err) {}
  toast("اتمسح — الحساب اتوقف ومش هيقدر يدخل");
  setTimeout(() => location.reload(), 900);
}

function genPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnopqrstuvwxyz", digits = "23456789", sym = "!@#$%*";
  const pick = (s) => s[Math.floor(Math.random() * s.length)];
  let p = pick(upper) + pick(lower) + pick(digits) + pick(sym);
  for (let i = 0; i < 6; i++) p += pick(upper + lower + digits);
  return p.split("").sort(() => Math.random() - 0.5).join("");
}

function openAddTech(ME) {
  openSheet("إضافة فني", "بيتعمل له حساب دخول بإيميل داخلي", (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "الاسم"), el("input", { id: "t_name" })),
      el("div", { class: "field" }, el("label", {}, "التليفون"), el("input", { id: "t_phone", inputmode: "tel" })),
      el("div", { class: "field" }, el("label", {}, "التخصص (اختياري)"), el("input", { id: "t_spec", placeholder: "ثلاجات / غسالات / تكييف" })),
      el("button", { class: "btn primary block", id: "t_save" }, "إنشاء الحساب")
    );
    body.querySelector("#t_save").onclick = async (e) => {
      const name = document.getElementById("t_name").value.trim();
      const phone = document.getElementById("t_phone").value.replace(/\D/g, "");
      if (!name) { toast("اكتب اسم الفني", true); return; }
      e.target.disabled = true;
      try {
        const n = await nextTechNumber();
        const email = `tech${n}@electrocare.local`;
        const password = genPassword();
        const appMod = await import("https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js");
        const authMod = await import("https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js");
        const secondary = appMod.initializeApp({
          apiKey: "AIzaSyB2JGEl1fuNhdnO0UGcFMnKt91dWFrOQ8o",
          authDomain: "electrocare-app-32457.firebaseapp.com",
          projectId: "electrocare-app-32457",
          appId: "1:803761090590:web:0b298c519af90486b43e0f"
        }, "provision-" + Date.now());
        const secAuth = authMod.getAuth(secondary);
        const cred = await authMod.createUserWithEmailAndPassword(secAuth, email, password);
        const uid = cred.user.uid;
        try { await authMod.signOut(secAuth); } catch (err) {}
        try { await appMod.deleteApp(secondary); } catch (err) {}

        await setDoc(doc(db, "users", uid), {
          name, phone, email, role: "tech", active: true,
          specialty: document.getElementById("t_spec").value.trim(),
          createdAt: serverTimestamp(), createdBy: ME.uid
        });
        await logActivity(ME, "إضافة فني", email, name);
        close();
        showCredentials(name, email, password, phone);
      } catch (err) {
        toast("مقدرتش أعمل الحساب: " + (err.code || err.message || err), true);
        e.target.disabled = false;
      }
    };
    return body;
  });
}

function showCredentials(name, email, password, phone) {
  openSheet("بيانات دخول " + name, "تظهر مرة واحدة — ابعتهم للفني دلوقتي", (close) => {
    const box = el("div", {},
      el("div", { class: "card", style: "background:#F4F7FA" },
        el("div", { class: "kv" },
          el("dt", {}, "الإيميل"), el("dd", { dir: "ltr" }, email),
          el("dt", {}, "الباسورد"), el("dd", { dir: "ltr" }, password))),
      el("div", { class: "actions" },
        el("button", { class: "btn primary sm", onclick: async () => {
          try { await navigator.clipboard.writeText(`الإيميل: ${email}\nالباسورد: ${password}`); toast("اتنسخ"); }
          catch (err) { toast("النسخ مش متاح — حدد النص وانسخه", true); }
        } }, "انسخ"),
        phone ? el("a", { class: "btn ghost sm", target: "_blank",
          href: `https://wa.me/2${phone.replace(/^0/, "")}?text=${encodeURIComponent(`أهلاً ${name}، دي بيانات دخولك على تطبيق إلكتروكير تيم:\nالإيميل: ${email}\nالباسورد: ${password}\n\nنزّل التطبيق من: https://electrocare-eg.github.io/team/`)}` }, "ابعت واتساب") : null),
      el("div", { class: "tiny", style: "margin-top:10px" }, "لو ضاعت البيانات: أوقف الحساب واعمل حساب جديد، أو غيّر الباسورد من داخل حساب الفني."));
    return box;
  });
}
