import { auth, db, ENV_NAME, EmailAuthProvider, reauthenticateWithCredential, updatePassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, doc, getDoc, updateDoc, collection, getDocs, query, orderBy, limit, where } from "./fb.js?v=589";
import { $, el, toast, arNum, money, fmtDate, fmtDateTime, isToday, daysAgo, DEVICES, brandField, refreshBrandList, readBrand, loadBrands, WO_STATUS, statusPill, emptyState, loadingState, openSheet, waLink, phoneLink, appbar, arError } from "./ui.js?v=589";
import { renderInventory, inventoryCounts } from "./inventory.js?v=589";
import { navFor } from "./nav.js?v=589";
import { dayAt } from "./cache.js?v=589";
import { renderInvoices, renderInvoice, listInvoices, listPayments, openInvoiceForWorkOrder } from "./money.js?v=589";
import { renderCustody, renderTechCustody, listCustodyMovements, custodyBalances } from "./custody.js?v=589";
import { offlineRow } from "./offline.js?v=589";
import { importSheetBookings } from "./store.js?v=589";
import { ROLES, can, listBookings, createBooking, createWorkOrder, listWorkOrders, updateWorkOrder, updateBooking,

  listTechnicians, dashboardStats, logActivity, BOOKING_STATUS } from "./store.js?v=589";

/* الشاشات بتتحمّل عند فتحها — الرئيسية مش بتحمّل الـ25 موديول كلهم */
const _modCache = new Map();
const mod = (p) => { if (!_modCache.has(p)) _modCache.set(p, import(p)); return _modCache.get(p); };
const lazyFn = (p, name) => async (...a) => (await mod(p))[name](...a);
const renderRequests = lazyFn("./requests.js?v=589", "renderRequests");
const renderDevices = lazyFn("./devices.js?v=589", "renderDevices");
const renderDevice = lazyFn("./devices.js?v=589", "renderDevice");
const renderDeviceBrand = lazyFn("./devices.js?v=589", "renderDeviceBrand");
const renderCustomers = lazyFn("./crm.js?v=589", "renderCustomers");
const renderCustomer = lazyFn("./crm.js?v=589", "renderCustomer");
const renderSyncSettings = lazyFn("./sync.js?v=589", "renderSyncSettings");
const renderAudit = lazyFn("./audit.js?v=589", "renderAudit");
const renderCatalog = lazyFn("./admin.js?v=589", "renderCatalog");
const renderImport = lazyFn("./admin.js?v=589", "renderImport");
const renderRenumber = lazyFn("./admin.js?v=589", "renderRenumber");
const renderSettings = lazyFn("./settings.js?v=589", "renderSettings");
const renderTeamScreen = lazyFn("./team.js?v=589", "renderTeam");
const renderDxLibrary = lazyFn("./dx.js?v=589", "renderDxLibrary");
const renderDxDevice = lazyFn("./dx.js?v=589", "renderDxDevice");
const renderDxBrand = lazyFn("./dx.js?v=589", "renderDxBrand");
const renderModelRef = lazyFn("./models.js?v=589", "renderModelRef");
const renderCoverage = lazyFn("./models.js?v=589", "renderCoverage");
const renderSearch = lazyFn("./models.js?v=589", "renderSearch");
const renderRefrig = lazyFn("./eref.js?v=589", "renderRefrig");
const renderBoards = lazyFn("./eref.js?v=589", "renderBoards");
const renderQuality = lazyFn("./quality.js?v=589", "renderQuality");
const renderReconcile = lazyFn("./reconcile.js?v=589", "renderReconcile");
const renderTraining = lazyFn("./training.js?v=589", "renderTraining");
const renderCompressors = lazyFn("./compressors.js?v=589", "renderCompressors");
const renderRefs = lazyFn("./refs.js?v=589", "renderRefs");
const renderTechGuide = lazyFn("./techguide.js?v=589", "renderTechGuide");
const renderSymGuide = lazyFn("./symguide.js?v=589", "renderSymGuide");
const renderGaps = lazyFn("./gaps.js?v=589", "renderGaps");
const renderBrands = lazyFn("./brandhub.js?v=589", "renderBrands");
const renderBrandHub = lazyFn("./brandhub.js?v=589", "renderBrand");
const renderModelDb = lazyFn("./modeldb.js?v=589", "renderModelDb");
const renderBrandModels = lazyFn("./modeldb.js?v=589", "renderBrandModels");
const renderModelPage = lazyFn("./modeldb.js?v=589", "renderModelPage");
const renderDevicesHub = lazyFn("./devcard.js?v=589", "renderDevicesHub");
const renderDeviceCard = lazyFn("./devcard.js?v=589", "renderDeviceCard");
const renderFinder = lazyFn("./finder.js?v=589", "renderFinder");
const renderRule = lazyFn("./steps.js?v=589", "renderRule");
const renderCalc = lazyFn("./calc.js?v=589", "renderCalc");
const renderDiagTree = lazyFn("./tree.js?v=589", "renderDiagTree");
const renderDiagFaults = lazyFn("./faults.js?v=589", "renderDiagFaults");
const renderDiagnose = lazyFn("./diagnose.js?v=589", "renderDiagnose");
const renderDiagSymptoms = lazyFn("./diagnose.js?v=589", "renderDiagSymptoms");
const renderDiagRun = lazyFn("./diagnose.js?v=589", "renderDiagRun");
const renderDiagCode = lazyFn("./diagnose.js?v=589", "renderDiagCode");
const renderDiagLights = lazyFn("./diagnose.js?v=589", "renderDiagLights");
const renderDiagTestMode = lazyFn("./diagnose.js?v=589", "renderDiagTestMode");
const renderDiagComponents = lazyFn("./diagnose.js?v=589", "renderDiagComponents");
const renderDiagTables = lazyFn("./diagnose.js?v=589", "renderDiagTables");
const renderDiagTable = lazyFn("./diagnose.js?v=589", "renderDiagTable");
const renderDiagSchools = lazyFn("./diagnose.js?v=589", "renderDiagSchools");
const renderDiagCooling = lazyFn("./diagnose.js?v=589", "renderDiagCooling");
const renderDiagChat = lazyFn("./diagnose.js?v=589", "renderDiagChat");
const renderDiagChatPicker = lazyFn("./diagnose.js?v=589", "renderDiagChatPicker");
const renderAHT = lazyFn("./aht.js?v=589", "renderAHT");
const renderPlateSearch = lazyFn("./plate.js?v=589", "renderPlateSearch");
const renderPlateReview = lazyFn("./plate.js?v=589", "renderPlateReview");
const renderModelsByDevice = lazyFn("./plate.js?v=589", "renderModelsByDevice");
/*end lazy*/

const root = $("#root");
/* إشارة «أول أرقام ظهرت» — الـservice worker بيستنى عليها قبل ما يحمّل ملفات الأوفلاين */
let _firstDataDone = false; const _firstDataWaiters = [];
function markFirstData() { try { clearTimeout(window.__ecWatchdog); } catch (e) {} if (_firstDataDone) return; _firstDataDone = true; try { performance.mark("ec:data"); } catch (e) {} _firstDataWaiters.splice(0).forEach((f) => { try { f(); } catch (e) {} }); }
function afterFirstData(fn) { if (_firstDataDone) { try { fn(); } catch (e) {} } else _firstDataWaiters.push(fn); }
let ME = null;
let CACHE = { bookings: [], wos: [], techs: [] };

/* ---------------- boot ---------------- */
onAuthStateChanged(auth, async (user) => {
  $("#boot").hidden = true;
  root.hidden = false;
  if (!user) { ME = null; try { localStorage.removeItem("ec-last-me"); } catch (e) {} renderLogin(); return; }
  /* مسار سريع: آخر دور معروف — الشريط بيظهر فورًا وبعدين نتحقق من المستند */
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem("ec-last-me") || "null"); } catch (e) { cached = null; }
  if (cached && cached.uid === user.uid && cached.role) {
    ME = cached;
    try { render(); } catch (e) {}
  }
  let snap;
  try {
    snap = await getDoc(doc(db, "users", user.uid));
  } catch (err) {
    /* الحساب مش مسموح له يقرا حتى مستنده — رسالة عربي مفهومة بدل خطأ إنجليزي */
    const denied = err && (err.code === "permission-denied" || /insufficient permissions/i.test(String(err.message || "")));
    renderBootProblem(denied, user.email);
    return;
  }
  if (!snap.exists() || snap.data().active === false) {
    try { localStorage.removeItem("ec-last-me"); } catch (e) {}
    ME = { uid: user.uid, email: user.email, name: user.email, role: "", pending: true };
    renderPending(); return;
  }
  const d = snap.data();
  ME = { uid: user.uid, email: user.email, name: d.name || (user.email || "").split("@")[0], ...d };
  try { localStorage.setItem("ec-last-me", JSON.stringify({ uid: user.uid, email: user.email, name: ME.name, role: ME.role })); } catch (e) {}
  /* ماركات الأجهزة مش لازمة لأول رسم — بنحمّلها في الخلفية بدل ما نستناها */
  loadBrands().then(() => { try { refreshBrandList(); } catch (e) {} }).catch(() => {});
  /* لو المسار هيتغير، hashchange هو اللي هيرندر — مش هنرندر مرتين */
  const want = location.hash && location.hash !== "#/" ? location.hash : "#/home";
  if (cached && cached.role === ME.role) { if (location.hash !== want) location.hash = want; }
  else if (location.hash === want) render(); else location.hash = want;
});

/* ---------------- مشكلة في فتح الحساب ---------------- */
function renderBootProblem(denied, email) {
  const boot = $("#boot"); if (boot) boot.hidden = true;
  root.hidden = false;
  root.replaceChildren(el("div", { class: "login" },
    el("div", { class: "login-card" },
      el("div", { class: "logo" }, el("img", { src: "icon-192.png", alt: "" }),
        el("div", {}, el("h1", {}, "إلكتروكير تيم"), el("div", { class: "tiny", style: "color:#2ED9C3" }, "نظام التشغيل الداخلي"))),
      el("h2", { style: "margin:14px 0 6px;font-size:17px;font-weight:700" }, denied ? "الحساب ده مش مسموح له يفتح التطبيق" : "مش قادر أفتح بياناتك دلوقتي"),
      el("p", { class: "sub", style: "margin:0 0 6px" }, denied
        ? "إنت داخل بحساب " + (email || "") + "، بس صلاحياتك مش بتسمح بقراءة بيانات الشغل. كلّم مدير النظام في إلكتروكير وهو يظبط صلاحياتك."
        : "في مشكلة في الاتصال ببيانات الشغل. جرّب تحدّث الصفحة، ولو كرّرت كلّم مدير النظام في إلكتروكير."),
      el("div", { class: "tiny", style: "color:var(--mut);margin-bottom:12px" }, "مش هتقدر تكمل لحد ما الصلاحية تتظبط."),
      el("button", { class: "btn ghost block", onclick: async () => { await signOut(auth); } }, "تسجيل خروج"))));
}

/* ---------------- login ---------------- */
function renderLogin() {
  try { clearTimeout(window.__ecWatchdog); } catch (e) {}
  const boot = $("#boot"); if (boot) boot.hidden = true;
  root.replaceChildren(el("div", { class: "login" },
    el("div", { class: "login-card" },
      el("div", { class: "logo" }, el("img", { src: "icon-192.png", alt: "" }),
        el("div", {}, el("h1", {}, "إلكتروكير تيم"), el("div", { class: "tiny", style: "color:#2ED9C3" }, "نظام التشغيل الداخلي"))),
      el("p", { class: "sub" }, "دخول الموظفين — كل موظف بحسابه."),
      el("label", {}, "الإيميل"),
      el("input", { id: "email", type: "email", autocomplete: "username", placeholder: "اكتب إيميلك" }),
      el("label", {}, "كلمة السر"),
      el("input", { id: "pass", type: "password", autocomplete: "current-password", placeholder: "••••••••" }),
      el("div", { id: "loginErr", class: "login-err" }),
      el("button", { class: "btn primary block", id: "loginBtn" }, "دخول"),
      el("div", { class: "tiny", style: "text-align:center;margin-top:14px;color:#7e8ea1" }, "نسيت كلمة السر؟ كلم مدير النظام.")
    )
  ));
  const go = async () => {
    const email = $("#email").value.trim(), pass = $("#pass").value;
    const err = $("#loginErr"); err.textContent = "";
    if (!email || !pass) { err.textContent = "اكتب الإيميل وكلمة السر."; return; }
    $("#loginBtn").disabled = true;
    try { await signInWithEmailAndPassword(auth, email, pass); }
    catch (e) {
      err.textContent = e.code === "auth/invalid-credential" || e.code === "auth/wrong-password" || e.code === "auth/user-not-found"
        ? "الإيميل أو كلمة السر غلط."
        : e.code === "auth/too-many-requests" ? "محاولات كتير — استنى شوية وجرّب تاني."
        : e.code === "auth/user-disabled" ? "الحساب ده موقوف. كلّم مدير النظام."
        : e.code === "auth/network-request-failed" ? "مفيش اتصال بالنت. اتأكد من الشبكة وجرّب تاني."
        : e.code === "auth/invalid-email" ? "الإيميل ده مش صحيح."
        : "مش قادر أدخل دلوقتي. جرّب تاني، ولو كرّرت كلّم مدير النظام.";
      $("#loginBtn").disabled = false;
    }
  };
  $("#loginBtn").onclick = go;
  $("#pass").onkeydown = (e) => { if (e.key === "Enter") go(); };
}

function renderPending() {
  const boot = $("#boot"); if (boot) boot.hidden = true;
  root.replaceChildren(el("div", { class: "login" },
    el("div", { class: "login-card" },
      el("h1", {}, "حسابك لسه مش متفعّل"),
      el("p", { class: "sub" }, "الحساب موجود بس مدير النظام لسه ما حددش دورك. كلمه يفعّلك."),
      el("div", { class: "tiny", style: "color:#8fa0b3;margin:10px 0" }, ME?.email || ""),
      el("button", { class: "btn dark block", onclick: () => signOut(auth) }, "تسجيل خروج")
    )
  ));
}

/* ---------------- shell ---------------- */
/* صلاحية كل مسار — حارس على مستوى الراوتر، مش بس إخفاء الزرار */
const ROUTE_PERMS = {
  work: "bookings.read",
  wo: "bookings.read",
  mywork: "wo.read.own",
  parts: "parts.read",
  requests: "parts.read",
  invoices: "invoices.read",
  audit: "audit.read",
  team: "users.manage",
  reconcile: null   // محمي جوه الشاشة نفسها (مدير بس)
};

const NAV = [
  { key: "home", label: "الرئيسية", icon: "M4 11l8-7 8 7v9H4z" },
  { key: "work", label: "الشغل", icon: "M7 4h10v3H7zM5 7h14v13H5zM9 12h6M9 16h4" },
  { key: "diag", label: "التشخيص", icon: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8" }
];

function shell(active, ...content) {
  /* «أكواد الأعطال» بقت تاب في الشريط، و«الأجهزة» بقت من «المزيد» */
  const activeKey = active;
  /* القائمة حسب صلاحيات الدور — الشاشة اللي مش من حقه ما تظهرش */
  const items = navFor((perm) => can(ME, perm), 5);
  const nav = el("nav", { class: "tabs" },
    items.map((n) => el("button", { class: n.key === activeKey ? "on" : "", onclick: () => { location.hash = "#/" + n.key; } },
      el("span", { html: `<svg viewBox="0 0 24 24"><path d="${n.icon}"/></svg>` }), n.label))
  );
  /* أيقونة الحساب ثابتة فوق في رأس كل شاشة */
  const acct = el("button", {
    class: "acct-btn", title: "الحساب",
    onclick: () => { location.hash = "#/account"; }
  }, el("span", { html: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>' }));
  return el("div", {}, acct, ...content, nav);
}

function renderAccount() {
  openSheet("حسابي", ME.email, (close) => el("div", {},
    el("div", { class: "kv" },
      el("dt", {}, "الاسم"), el("dd", {}, ME.name || "—"),
      el("dt", {}, "الدور"), el("dd", {}, ROLES[ME.role] || "—"),
      el("dt", {}, "الإيميل"), el("dd", {}, ME.email || "—")),
    el("button", { class: "btn ghost block", style: "margin:6px 0", onclick: () => openChangePassword() }, "تغيير كلمة السر"),
    el("div", { class: "actions" },
      el("button", { class: "btn danger", onclick: async () => { close(); await signOut(auth); } }, "تسجيل خروج"))
  ));
}

/* شريط تقدم رفيع بدل الشاشة البيضا وقت أي تنقل أو بحث */
let BUSY_T = 0;
function busy(on) {
  document.body.classList.toggle("busy", !!on);
  if (on) { clearTimeout(BUSY_T); BUSY_T = setTimeout(() => document.body.classList.remove("busy"), 8000); }
}

/* ---------------- router ---------------- */
async function render() {
  if (!ME) return;
  /* حارس الترتيب: على شبكة بطيئة ممكن رندر قديم يخلص بعد الجديد ويقلب الشاشة.
     كل رندر بياخد رقم، واللي رقمه مش الأحدث بيوقف قبل ما يكتب على الشاشة. */
  const myHash = location.hash || "#/home";
  /* لو المسار اتغير والرندر ده لسه شغال، ما نكتبش على الشاشة — الرندر الجديد هو اللي يكتب */
  const setRoot = (...nodes) => { if ((location.hash || "#/home") === myHash) root.replaceChildren(...nodes); };
  const route = (location.hash || "#/home").replace("#/", "").split("/");
  const page = route[0] || "home";
  busy(true);
  /* أول رسم فوري: الشريط والهيكل قبل أي قراءة بيانات */
  if (root.childNodes.length === 0) setRoot(shell(page, el("div", { class: "page" }, loadingState())));
  /* حارس المسارات: لو الدور مش من حقه الصفحة، ما يفتحهاش أصلًا */
  const need = ROUTE_PERMS[page];
  if (need && !can(ME, need)) {
    setRoot(shell("home", el("div", { class: "page" },
      el("h2", { class: "title" }, "الصفحة دي مش من صلاحياتك"),
      el("div", { class: "subtitle" }, "لو محتاجها، كلّم مدير النظام."),
      el("button", { class: "btn primary block", onclick: () => { location.hash = "#/home"; } }, "رجوع للرئيسية"))));
    return;
  }
  try {
    if (page === "home") { const v = await renderHome(); return setRoot(shell("home", v)); }
    if (page === "faults") { const v = await renderDiagFaults(route[1], route[2]); return setRoot(shell("faults", v)); }
    if (page === "mywork") return await renderWorkOrders(true);
    if (page === "work") { const v = await renderWork(); return setRoot(shell("work", v)); }
    if (page === "bookings") return route[1] ? await renderBookingDetail(route[1]) : await renderBookings();
    if (page === "wo") return route[1] ? await renderWorkOrder(route[1]) : await renderWorkOrders();
    if (page === "team") return await renderTeam();
    if (page === "parts") return await renderParts();
    if (page === "requests") { const v = await renderRequests(ME); return setRoot(shell("requests", v)); }
    if (page === "devices") {
      if (route[2]) { const v = await renderDeviceBrand(route[1], route[2]); return setRoot(shell("more", v)); }
      if (route[1]) { const v = await renderDevice(route[1]); return setRoot(shell("more", v)); }
      const v = await renderDevices(); return setRoot(shell("more", v));
    }
    if (page === "dx") {
      if (route[1]) { const v = await renderDxDevice(ME, decodeURIComponent(route[1])); return setRoot(shell("more", v)); }
      const v = await renderDxLibrary(ME); return setRoot(shell("more", v));
    }
    if (page === "brand") { const v = await renderDxBrand(ME, decodeURIComponent(route[1] || "")); return setRoot(shell("more", v)); }
    if (page === "md") { const v = await renderModelRef(route[1], ME); return setRoot(shell("more", v)); }
    if (page === "coverage") { const v = await renderCoverage(); return setRoot(shell("more", v)); }
    if (page === "boards") { const v = await renderBoards(); return setRoot(shell("more", v)); }
    if (page === "refrig") { const v = await renderRefrig(); return setRoot(shell("more", v)); }
    if (page === "search") { const v = await renderSearch(); return setRoot(shell("search", v)); }
    if (page === "quality") { const v = await renderQuality(ME); return setRoot(shell("more", v)); }
    if (page === "reconcile") { const v = await renderReconcile(ME); return setRoot(shell("more", v)); }
    if (page === "training") { const v = await renderTraining(ME); return setRoot(shell("training", v)); }
    if (page === "compressors") { const v = await renderCompressors(ME); return setRoot(shell("more", v)); }
    if (page === "refs") { const v = await renderRefs(ME); return setRoot(shell("more", v)); }
    if (page === "techguide") { const v = await renderTechGuide(ME); return setRoot(shell("techguide", v)); }
    if (page === "sym") { const v = await renderSymGuide(route[1] ? decodeURIComponent(route[1]) : ""); return setRoot(shell("more", v)); }
    if (page === "gaps") { const v = await renderGaps(); return setRoot(shell("more", v)); }
    if (page === "brands") { const v = route[1] ? await renderBrandHub(route[1]) : await renderBrands(); return setRoot(shell("more", v)); }
    if (page === "calc") { const v = await renderCalc(route[1]); return setRoot(shell("more", v)); }
    if (page === "rule") { const v = await renderRule(route[1], route[2], route[3]); return setRoot(shell("more", v)); }
    if (page === "find") { const v = await renderFinder(route[1]); return setRoot(shell("search", v)); }
    if (page === "dev") { const v = route[1] ? await renderDeviceCard(route[1]) : await renderDevicesHub(); return setRoot(shell("more", v)); }
    if (page === "model") { const v = route[2] ? await renderModelPage(route[1], decodeURIComponent(route[2])) : route[1] ? await renderBrandModels(decodeURIComponent(route[1])) : await renderModelDb(); return setRoot(shell("more", v)); }
    if (page === "aht") { const v = await renderAHT(); return setRoot(shell("more", v)); }
    if (page === "custody") {
      if (route[1]) { const v = await renderTechCustody(ME, route[1]); return setRoot(shell("more", v)); }
      const v = await renderCustody(ME); return setRoot(shell("more", v));
    }
    if (page === "invoices") {
      if (route[1]) { const v = await renderInvoice(ME, route[1]); return setRoot(shell("more", v)); }
      const v = await renderInvoices(ME); return setRoot(shell("more", v));
    }
    if (page === "diag") {
      const v = route[1] === "s" ? await renderDiagSymptoms(route[2])
        : route[1] === "r" ? await renderDiagRun(route[2], route[3])
        : route[1] === "c" ? await renderDiagCode(route[2], route[3], route[4])
        : route[1] === "l" ? await renderDiagLights(route[2])
        : route[1] === "t" ? await renderDiagTestMode(route[2])
        : route[1] === "k" ? await renderDiagComponents(route[2])
        : route[1] === "ref" ? (route[2] ? await renderDiagTable(route[2]) : await renderDiagTables())
        : route[1] === "sch" ? await renderDiagSchools()
        : route[1] === "cf" ? await renderDiagCooling()
        : route[1] === "chat" ? (route[2] ? await renderDiagChat(route[2]) : await renderDiagChatPicker())
        : route[1] === "tree" ? await renderDiagTree(route[2] ? decodeURIComponent(route[2]) : null)
        : route[1] === "faults" ? await renderDiagFaults(route[2], route[3])
        : await renderDiagnose();
      return setRoot(shell(route[1] === "faults" ? "faults" : "diag", v));
    }
    if (page === "settings") { const v = await renderSettings(ME); return setRoot(shell("more", v)); }
    if (page === "audit") { const v = await renderAudit(ME); return setRoot(shell("more", v)); }
    if (page === "catalog") { const v = await renderCatalog(ME); return setRoot(shell("more", v)); }
    if (page === "import") { const v = await renderImport(ME); return setRoot(shell("more", v)); }
    if (page === "renumber") { const v = await renderRenumber(ME); return setRoot(shell("more", v)); }
    if (page === "sync") { const v = await renderSyncSettings(ME); return setRoot(shell("more", v)); }
    if (page === "customers") {
      if (route[1]) { const v = await renderCustomer(ME, route[1]); return setRoot(shell("more", v)); }
      const v = await renderCustomers(ME); return setRoot(shell("more", v));
    }
    if (page === "plate") { const v = await renderPlateSearch(); return setRoot(shell("search", v)); }
    if (page === "plate-review") { const v = await renderPlateReview(); return setRoot(shell("more", v)); }
    if (page === "models") { const v = await renderModelsByDevice(decodeURIComponent(route[1] || "")); return setRoot(shell("techguide", v)); }
    if (page === "about") { const v = await renderAbout(); return setRoot(shell("more", v)); }
    if (page === "account") { const v = await renderAccountPage(); return setRoot(shell(null, v)); }
    /* #/codes كان مسار مكرر لـ#/faults — بنحوّل بدل ما نشيله جامد */
    if (page === "codes") { location.replace("#/faults" + (route[1] ? "/" + route[1] : "") + (route[2] ? "/" + route[2] : "")); return; }
    if (page === "more") return await renderMore();
    location.hash = "#/home";
  } catch (e) {
    console.error(e);
    /* شاشة خطأ واضحة على نفس التاب + زرار «جرّب تاني» — مش رسالة عامة ولا وقفة على «جاري التحميل» */
    setRoot(shell(null, el("div", { class: "page" },
      emptyState(arError(e)),
      el("button", { class: "btn primary block", style: "margin-top:10px", onclick: () => render() }, "جرّب تاني"))));
  } finally {
    busy(false);
  }
}
window.addEventListener("hashchange", render);

/* ---------------- home ---------------- */
/* لوحة إدارة اليوم: الرقم اللي يهم صاحب الشغل كبير، والتفصيل تحته صغير، وكل كارت بيفتح شاشته */
const invTotalOf = (inv) => Math.max(0, Math.round((Number(inv.inspectionFee || 0) + Number(inv.repairCost || 0) + Number(inv.partsCost || 0) - Number(inv.discount || 0)) * 100) / 100);
const homeBig = (label, value, sub, href, hint) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:12px", onclick: () => { location.hash = href; } },
  el("div", { class: "t-meta", style: "font-weight:600" }, label),
  el("div", { style: "font-size:30px;font-weight:700;line-height:1.25;margin-top:2px" }, value),
  sub ? el("div", { class: "t-meta", style: "margin-top:2px" }, sub) : null,
  hint ? el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, hint) : null);
const homeRow = (title, sub, href, tone) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px", onclick: () => { location.hash = href; } },
  el("div", { class: "m-tx" },
    el("div", { class: "t-title", style: "font-size:14.5px;color:" + (tone || "inherit") }, el("bdi", { dir: "auto", class: "bidi" }, title)),
    sub ? el("div", { class: "t-meta", style: "margin-top:3px" }, el("bdi", { dir: "auto", class: "bidi" }, sub)) : null),
  el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));

async function renderHome() {
  const page = el("div", { class: "page" }, loadingState());
  /* مفيش catch صامت: أي جزء فشل بيتقال للمستخدم بالاسم، والباقي بيفضل شغال */
  const fails = [];
  const s = await dashboardStats(ME).catch((e) => { fails.push("أوامر الشغل"); return { wos: [] }; });
  CACHE.wos = s.wos || [];
  let bookings = [];
  /* الرئيسية مش محتاجة كل الحجوزات — آخر 60 بيكفّوا (كان 300) */
  try { bookings = await listBookings(60); CACHE.bookings = bookings; } catch (e) { fails.push("الحجوزات"); bookings = CACHE.bookings || []; }
  const isTest = (b) => /اختبار|يتشال/.test(String(b.name || ""));
  const realBookings = bookings.filter((b) => !isTest(b));
  const todayBookings = realBookings.filter((b) => isToday(b.createdAt));
  const isTestWo = (w) => /اختبار|يتشال/.test(JSON.stringify(w));
  /* نفس تعريف شاشة أوامر الشغل بالظبط — الرقم لازم يطابق اللي جوه الشاشة */
  const closedWo = (w) => ["تم إغلاق الطلب", "ملغي"].includes(String(w.status || ""));
  const openAll = (s.wos || []).filter((w) => !closedWo(w));
  const openWo = openAll.filter((w) => !isTestWo(w));
  const testWoCount = openAll.length - openWo.length;
  const lateWo = openWo.filter((w) => {
    const t = w.createdAt?.toDate ? w.createdAt.toDate() : null;
    return t && (Date.now() - t.getTime()) > 3 * 86400000;
  });

  /* الفلوس: بنقرا الفواتير اللي عليها متبقي بس + مدفوعات النهاردة — مش كل الفواتير وكل المدفوعات */
  let dueRows = [], paidToday = 0, moneyCapped = false;
  try {
    const sd = await getDocs(query(collection(db, "invoices"), where("due", ">", 0), limit(300)));
    dueRows = sd.docs.map((d) => ({ id: d.id, ...d.data() }));
    moneyCapped = sd.size >= 300;
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const sp = await getDocs(query(collection(db, "payments"), where("createdAt", ">=", startOfDay), limit(300)));
    paidToday = sp.docs.reduce((a, d) => a + Number(d.data().amount || 0), 0);
  } catch (e) { fails.push("الفواتير والمدفوعات"); }
  const dueTotal = dueRows.reduce((a, inv) => a + Number(inv.due || 0), 0);

  /* المخزون: عدّ لحظي من Firestore — 3 قراءات بدل 1,225 مستند */
  let lowStock = 0, outOfStock = 0, depleted = 0, noThreshold = 0, noQty = 0, invAt = null, invTotal = 0, invAvail = 0, invLive = false;
  try {
    const c = await inventoryCounts();
    outOfStock = c.zero; noQty = c.notCounted; invTotal = c.total; invAvail = c.positive; invAt = new Date(c.at); invLive = true;
  } catch (e) {
    /* لو العدّ فشل: منرجعش لقراءة الأصناف — بنقول للمستخدم إن الرقم مش محمّل */
    fails.push("المخزون");
  }

  let custodyItems = 0;
  try { custodyItems = custodyBalances(await listCustodyMovements()).length; } catch (e) { fails.push("عهدة الفنيين"); }

  /* القوايم بتتقرا بحد 300 — لو وصلنا الحد يبقى فيه بيانات أكتر مش محسوبة */
  const capped = [];
  if (bookings.length >= 60) capped.push("الحجوزات");
  if (moneyCapped) capped.push("الفواتير المستحقة");
  if ((s.wos || []).length >= 300) capped.push("أوامر الشغل");

  const moves = [];
  realBookings.slice(0, 6).forEach((b) => moves.push({ at: b.createdAt, kind: "حجز", title: b.name || "بدون اسم", sub: [b.orderCode, b.device].filter(Boolean).join(" · "), href: "#/bookings/" + b.id }));
  (s.wos || []).filter((w) => !isTestWo(w)).slice(0, 6).forEach((w) => moves.push({ at: w.createdAt, kind: "أمر شغل", title: w.customerName || "—", sub: [w.woCode, w.status].filter(Boolean).join(" · "), href: "#/wo/" + w.id }));
  moves.sort((a, b) => {
    const ta = a.at?.toDate ? a.at.toDate().getTime() : 0, tb = b.at?.toDate ? b.at.toDate().getTime() : 0;
    return tb - ta;
  });
  const lastThree = moves.slice(0, 3);

  const nothingToday = !todayBookings.length && !openWo.length && !paidToday && !dueTotal && !lowStock && !outOfStock && !custodyItems;

  page.replaceChildren(
    appbar("الرئيسية", null, { hideBack: true, hideSearch: true }),
    ENV_NAME === "prod-fallback"
      ? el("div", { class: "t-meta", style: "margin:-4px 0 10px;color:#8a6200;background:#fff7e6;padding:8px 10px;border-radius:10px" },
        "المعاينة شغالة على مشروع الإنتاج مؤقتًا — لحد ما مشروع الاختبار يجهز.")
      : null,
    fails.length ? el("div", { class: "ds-card", style: "padding:14px;margin-bottom:12px;border-color:#f0d0d0;background:#fdf6f6" },
      el("div", { class: "t-meta", style: "color:#8a2b2b;font-weight:700" }, "الأرقام دي مش محمّلة دلوقتي: " + fails.join(" · ")),
      el("button", { class: "btn ghost", style: "margin-top:8px", onclick: () => { render(); } }, "جرّب تاني")) : null,
    capped.length ? el("div", { class: "t-meta", style: "margin:-4px 0 10px;color:#8a6200" },
      "في بيانات أكتر مش محسوبة — الرقم مبني على أول 300 " + capped.join(" و")) : null,
    /* الفلوس مش شغل الفني — بتظهر بس للي معاه صلاحية قراءة الفواتير */
    can(ME, "invoices.read")
      ? homeBig("إيراد اليوم", money(paidToday), "مستحق على العملاء: " + money(dueTotal) + " · " + arNum(dueRows.length) + " فاتورة", "#/invoices", dueRows.length ? "اضغط تشوف الفواتير والتحصيل" : null)
      : null,
    homeBig("حجوزات النهاردة", arNum(todayBookings.length), todayBookings.length ? "آخرها: " + (todayBookings[0].name || "—") : "مفيش حجز جديد النهاردة", "#/bookings", "اضغط تفتح الحجوزات"),
    homeBig("أوامر شغل مفتوحة", arNum(openWo.length), (lateWo.length ? "منها " + arNum(lateWo.length) + " متأخرة أكتر من 3 أيام" : "مفيش أوامر متأخرة") + (testWoCount ? " · +" + arNum(testWoCount) + " أمر اختبار مش محسوب" : ""), can(ME, "bookings.read") ? "#/wo" : "#/mywork", can(ME, "bookings.read") ? "اضغط تفتح أوامر الشغل" : "اضغط تفتح أوامرك"),
    (lowStock || outOfStock || noQty || invLive || custodyItems || (dueRows.length && can(ME, "invoices.read")) || noThreshold || noQty)
      ? el("div", {},
        el("div", { class: "t-section", style: "margin:6px 0 8px" }, "تنبيهات"),
        invLive ? el("div", { class: "t-meta", style: "margin:-4px 0 8px;color:var(--mut)" },
          "المخزون بعدّ لحظي — " + arNum(invTotal) + " صنف · آخر تحديث " + fmtDateTime(invAt)) : null,
        outOfStock ? homeRow("متسجل صفر", arNum(outOfStock) + " صنف متسجل صفر", "#/parts", "#8a6200") : null,
        invAvail ? homeRow("متاح في المخزن", arNum(invAvail) + " صنف رصيده أكبر من صفر", "#/parts", "#0f7a5a") : null,
        noQty ? homeRow("مفيش كمية متسجلة", arNum(noQty) + " صنف من غير كمية في المخزن", "#/parts", "var(--mut)") : null,
        invLive ? homeRow("تحت الحد الأدنى والنافد", "بيتحسبوا في شاشة المخزن من الأصناف نفسها", "#/parts", "var(--mut)") : null,
        custodyItems ? homeRow("قطع في عهدة الفنيين", arNum(custodyItems) + " صنف في العهدة", "#/custody", "#8a6200") : null,
        (dueRows.length && can(ME, "invoices.read")) ? homeRow("فواتير متأخرة", money(dueTotal) + " على " + arNum(dueRows.length) + " فاتورة", "#/invoices", "#8a6200") : null)
      : null,
    lastThree.length
      ? el("div", {},
        el("div", { class: "t-section", style: "margin:14px 0 8px" }, "آخر حركة"),
        ...lastThree.map((m) => homeRow(m.kind + " — " + m.title, m.sub + " · " + fmtDate(m.at), m.href)))
      : null,
    nothingToday ? emptyState("مفيش شغل النهاردة — أول حجز جديد أو أمر شغل هيظهر هنا.") : null,
    can(ME, "bookings.write") ? el("button", { class: "btn primary block", style: "margin-top:6px", onclick: () => openNewBooking() }, "+ حجز جديد") : null
  );
  markFirstData();
  return page;
}

/* ---------------- bookings ---------------- */
const bookCount = (n) => (n === 1 ? "حجز واحد مسجّل" : n === 2 ? "حجزين مسجّلين" : n >= 3 && n <= 10 ? arNum(n) + " حجوزات مسجّلة" : arNum(n) + " حجز مسجّل");
let bookingFilter = "الكل", bookingQuery = "";

async function renderBookings() {
  if (!root.childNodes.length) root.replaceChildren(shell("bookings", el("div", { class: "page" }, loadingState())));
  let all = [];
  let staleAt = 0;
  try {
    all = await listBookings(300);
    CACHE.bookings = all;
    try { localStorage.setItem("ec_book_sync", String(Date.now())); } catch (_) {}
  } catch (e) {
    all = CACHE.bookings || [];
    try { staleAt = Number(localStorage.getItem("ec_book_sync") || 0); } catch (_) {}
  }
  const draw = () => {
    const q = bookingQuery.trim();
    const isTest = (b) => /اختبار|يتشال/.test(String(b.name || ""));
    let list = all.filter((b) => (bookingFilter === "اختبارات" ? isTest(b) : !isTest(b) && (bookingFilter === "الكل" || b.status === bookingFilter)));
    if (bookingFilter === "النهاردة") list = all.filter((b) => !isTest(b) && isToday(b.createdAt));
    if (q) list = list.filter((b) => [b.name, b.phone, b.orderCode, b.device, b.village, b.address].join(" ").includes(q));
    const listNode = el("div", {}, list.length ? list.map(bookingCard) : emptyState("مفيش حجوزات في القسم ده."));
    $("#bList").replaceChildren(listNode);
  };
  root.replaceChildren(shell("bookings",
    el("div", { class: "page" },
      el("header", { class: "appbar" }, el("span", { style: "width:36px" }),
        el("div", { class: "ab-title" }, "الحجوزات"),
        can(ME, "bookings.write") ? el("button", { onclick: () => openNewBooking(), html: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' }) : null,
        el("button", { onclick: () => { const w = $("#bSearchWrap"); if (!w) return; w.hidden = !w.hidden; if (!w.hidden) w.querySelector("input").focus(); }, html: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>' }),
        el("button", { onclick: () => openSheet("أدوات الحجوزات", "", () => el("div", {},
          el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/sync"; } }, el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "المزامنة مع الشيت"))),
          el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/import"; } }, el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "استيراد الحجوزات"))),
          el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/renumber"; } }, el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "إعادة ترقيم الحجوزات"))))),
          html: '<svg viewBox="0 0 24 24"><path d="M12 6h.01M12 12h.01M12 18h.01"/></svg>' })),
      el("div", { class: "chips" }, ["الكل", ...BOOKING_STATUS, "النهاردة", "اختبارات"].map((f) =>
        el("button", { class: "chip" + (f === bookingFilter ? " on" : ""), onclick: (e) => {
          bookingFilter = f;
          [...e.target.parentNode.children].forEach((c) => c.classList.remove("on"));
          e.target.classList.add("on"); draw();
        } }, f))),
      staleAt || navigator.onLine === false
        ? el("div", { class: "t-meta", style: "margin:-4px 0 10px" },
            staleAt ? "مفيش نت — آخر تحديث للحجوزات: " + fmtDateTime(new Date(staleAt)) : "مفيش نت — الحجوزات الجديدة مش هتنزل دلوقتي")
        : null,
      el("div", { class: "search", id: "bSearchWrap", hidden: true, style: "margin-bottom:12px" },
        el("input", { placeholder: "دوّر بالاسم أو التليفون أو كود الطلب", oninput: (e) => { bookingQuery = e.target.value; draw(); } })),
      el("div", { id: "bList" })
    )));
  draw();
}

function bookingCard(b) {
  return el("div", { class: "card tap", onclick: () => location.hash = "#/bookings/" + b.id },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, b.name || "بدون اسم"),
        el("div", { class: "muted" }, [b.device, b.village || b.address].filter(Boolean).join(" — "))),
      statusPill(b.status)),
    el("div", { class: "row between", style: "margin-top:8px" },
      el("span", { class: "tiny" }, b.orderCode || "بدون كود"),
      el("span", { class: "tiny" }, fmtDate(b.createdAt) + (b.source && b.source !== "order" ? " · " + b.source : "")))
  );
}

async function renderBookingDetail(id) {
  if (!root.childNodes.length) root.replaceChildren(shell("bookings", el("div", { class: "page" }, loadingState())));
  const snap = await getDoc(doc(db, "bookings", id));
  if (!snap.exists()) { root.replaceChildren(shell("bookings", el("div", { class: "page" }, emptyState("الحجز مش موجود.")))); return; }
  const b = { id: snap.id, ...snap.data() };
  const kv = (k, v) => (v ? [el("dt", {}, k), el("dd", {}, v)] : []);
  root.replaceChildren(shell("bookings",
    el("div", { class: "page" },
      el("button", { class: "back", onclick: () => location.hash = "#/bookings" }, "→ رجوع للحجوزات"),
      el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, b.name || "—"), statusPill(b.status)),
        el("div", { class: "tiny", style: "margin-top:2px" }, (b.orderCode || "بدون كود") + " · " + (b.customerCode || "")),
        el("div", { class: "actions" },
          b.phone ? el("a", { class: "btn sm primary", href: "tel:" + phoneLink(b.phone) }, "اتصال") : null,
          b.phone ? el("a", { class: "btn sm ghost", href: waLink(b.phone), target: "_blank" }, "واتساب") : null)),
      el("div", { class: "card" },
        el("dl", { class: "kv" },
          kv("التليفون", b.phone), kv("المركز", b.city), kv("القرية/الحي", b.village), kv("العنوان", b.address),
          kv("الجهاز", b.device), kv("ماركة الجهاز", b.brand), kv("العطل", b.problem), kv("ملاحظات", b.notes), kv("الميعاد المناسب", b.preferredTime),
          kv("عرفت عننا منين", b.heardFrom), kv("المصدر", b.source), kv("كود التوصية", b.referralCode),
          kv("تاريخ الحجز", fmtDateTime(b.createdAt)), kv("آخر تحديث", fmtDateTime(b.updatedAt)))),
      can(ME, "wo.assign") ? el("div", { class: "actions" },
        b.workOrderId
          ? el("button", { class: "btn primary", onclick: () => location.hash = "#/wo/" + b.workOrderId }, "افتح أمر الشغل " + (b.workOrderCode || ""))
          : el("button", { class: "btn primary", onclick: () => openCreateWO(b) }, "إنشاء أمر شغل"))
        : null,
      can(ME, "bookings.write") ? el("div", { class: "actions" },
        el("button", { class: "btn ghost", onclick: () => openEditBooking(b) }, "تعديل")) : null
    )));
}

function openEditBooking(b) {
  openSheet("تعديل الحجز", b.orderCode, (close) => {
    const f = el("div", {},
      field("الاسم", "name", b.name),
      field("التليفون", "phone", b.phone, "tel"),
      field("الجهاز", "device", b.device, "text", DEVICES),
      brandField(b.brand || "", b.device),
      field("العطل", "problem", b.problem, "textarea"),
      field("ملاحظات", "notes", b.notes, "textarea"),
      el("div", { class: "field" }, el("label", {}, "الحالة"),
        el("select", { id: "f_status" }, BOOKING_STATUS.map((s) => el("option", { value: s, selected: s === b.status }, s)))),
      el("button", { class: "btn primary block", onclick: async () => {
        const patch = {
          name: $("#f_name").value.trim(), phone: $("#f_phone").value.replace(/\D/g, ""),
          device: $("#f_device").value.trim(), brand: readBrand(), problem: $("#f_problem").value.trim(),
          notes: $("#f_notes").value.trim(), status: $("#f_status").value
        };
        await updateBooking(b.id, patch, ME, "تعديل بيانات الحجز");
        close(); toast("اتحفظ"); render();

      } }, "حفظ")
    );
    f.querySelector("#f_device").addEventListener("change", (e) => refreshBrandList("f_brand", e.target.value));
    return f;
  });
}

/* 2027-01-02T14:00 → ٢ يناير ٢٠٢٧ · ٢:٠٠ م */
function fmtAppt(v) {
  if (!v) return "—";
  const d = new Date(String(v).length <= 16 ? v : v);
  if (isNaN(d.getTime())) return String(v);
  const h = d.getHours(), m = d.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return fmtDate(d) + " · " + h12 + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "ص" : "م");
}

function field(label, id, value = "", type = "text", options = null) {
  let input;
  if (type === "textarea") input = el("textarea", { id: "f_" + id }, value || "");
  else if (options) {
    input = el("select", { id: "f_" + id }, el("option", { value: "" }, "اختر…"),
      options.map((o) => el("option", { value: o, selected: o === value }, o)));
  } else input = el("input", { id: "f_" + id, type, value: value || "" });
  return el("div", { class: "field" }, el("label", {}, label), input);
}

/* ---------------- new booking ---------------- */
function openNewBooking() {
  openSheet("حجز جديد", "للحجوزات اللي جاية من تليفون أو واتساب أو عميل مباشر", (close) => {
    const body = el("div", {},
      field("اسم العميل", "name"),
      field("التليفون", "phone", "", "tel"),
      el("div", { class: "grid2" }, field("المركز", "city"), field("القرية/الحي", "village")),
      field("العنوان", "address"),
      el("div", { class: "grid2" }, field("الجهاز", "device", "", "text", DEVICES), brandField("", "")),
      field("العطل", "problem", "", "textarea"),
      field("ملاحظات", "notes", "", "textarea"),
      field("الميعاد المناسب", "preferredTime"),
      el("div", { class: "field" }, el("label", {}, "المصدر"),
        el("select", { id: "f_source" }, ["تليفون", "واتساب", "عميل مباشر", "فيسبوك", "إنستجرام", "تيك توك", "توصية"].map((s) => el("option", { value: s }, s)))),
      field("عرفت عننا منين؟", "heardFrom"),
      el("div", { class: "tiny", style: "margin:6px 0 10px" }, "الحجز هيتسجل بكود طلب وكود عميل جديدين، وهيتحفظ محليًا لحد ما مزامنة الشيت تتفعّل."),
      el("button", { class: "btn primary block", id: "saveBooking" }, "حفظ الحجز")
    );
    body.querySelector("#f_device").addEventListener("change", (e) => refreshBrandList("f_brand", e.target.value));
    body.querySelector("#saveBooking").onclick = async (e) => {
      const name = $("#f_name").value.trim(), phone = $("#f_phone").value.trim();
      if (!name || !phone) { toast("الاسم والتليفون مطلوبين", true); return; }
      if (phone.replace(/\D/g, "").length < 9) { toast("رقم التليفون مش كامل", true); return; }
      e.target.disabled = true;
      try {
        const b = await createBooking({
          name, phone, city: $("#f_city").value.trim(), village: $("#f_village").value.trim(),
          address: $("#f_address").value.trim(), device: $("#f_device").value, brand: readBrand(), problem: $("#f_problem").value.trim(),
          notes: $("#f_notes").value.trim(), preferredTime: $("#f_preferredTime").value.trim(),
          heardFrom: $("#f_heardFrom").value.trim(), source: $("#f_source").value
        }, ME, "manual");
        close(); toast("الحجز اتسجل — " + b.orderCode);
        location.hash = "#/bookings/" + b.id;
      } catch (err) { console.error(err); toast("مقدرتش أحفظ: " + arError(err), true); e.target.disabled = false; }
    };
    return body;
  });
}

/* ---------------- work orders ---------------- */
function woCard(w) {
  return el("div", { class: "card tap", onclick: () => location.hash = "#/wo/" + w.id },
    el("div", { class: "row between" },
      el("div", {}, el("h3", {}, w.customerName || "—"),
        el("div", { class: "muted" }, [w.device, w.village].filter(Boolean).join(" — "))),
      statusPill(w.status)),
    el("div", { class: "row between", style: "margin-top:8px" },
      el("span", { class: "tiny" }, w.woCode || ""),
      el("span", { class: "tiny" }, w.technicianName ? "الفني: " + w.technicianName : "غير مسند"))
  );
}

async function renderWorkOrders(own = false) {
  if (!root.childNodes.length) root.replaceChildren(shell("wo", el("div", { class: "page" }, loadingState())));
  /* الفني: listWorkOrders بترجّع أوامره هو بس (technicianId == uid) */
  const wos = await listWorkOrders(ME, 300);
  CACHE.wos = wos;
  const open = wos.filter((w) => !["تم إغلاق الطلب", "ملغي"].includes(w.status));
  root.replaceChildren(shell("wo",
    el("div", { class: "page" },
      el("h2", { class: "title" }, own ? "أوامري" : "أوامر الشغل"),
      el("div", { class: "subtitle" }, arNum(open.length) + " مفتوح من " + arNum(wos.length)),
      wos.length ? wos.map(woCard) : emptyState(own ? "مفيش أوامر شغل مسندة لك دلوقتي." : "مفيش أوامر شغل. اعمل أمر شغل من حجز معتمد.")
    )));
}

async function renderWorkOrder(id) {
  if (!root.childNodes.length) root.replaceChildren(shell("wo", el("div", { class: "page" }, loadingState())));
  const snap = await getDoc(doc(db, "work_orders", id));
  if (!snap.exists()) { root.replaceChildren(shell("wo", el("div", { class: "page" }, emptyState("أمر الشغل مش موجود.")))); return; }
  const w = { id: snap.id, ...snap.data() };
  const d = w.diagnostics || {}, r = w.repair || {};
  const { APPLIANCE_MAP, openDiagnosisForWorkOrder } = await mod("./dx.js?v=589");
  root.replaceChildren(shell("wo",
    el("div", { class: "page" },
      el("button", { class: "back", onclick: () => location.hash = "#/wo" }, "→ رجوع لأوامر الشغل"),
      el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, w.customerName || "—"), statusPill(w.status)),
        el("div", { class: "tiny" }, w.woCode + " · " + (w.orderCode || "")),
        el("div", { class: "actions" },
          w.phone ? el("a", { class: "btn sm primary", href: "tel:" + phoneLink(w.phone) }, "اتصال") : null,
          w.phone ? el("a", { class: "btn sm ghost", href: waLink(w.phone), target: "_blank" }, "واتساب") : null)),
      el("div", { class: "card" },
        el("dl", { class: "kv" },
          el("dt", {}, "الجهاز"), el("dd", {}, w.device || "—"),
          el("dt", {}, "ماركة الجهاز"), el("dd", {}, w.brand || "—"),
          el("dt", {}, "العطل"), el("dd", {}, w.problem || "—"),
          el("dt", {}, "العنوان"), el("dd", {}, [w.village, w.address].filter(Boolean).join(" — ") || "—"),
          el("dt", {}, "الفني"), el("dd", {}, w.technicianName || "غير مسند"),
          el("dt", {}, "الأولوية"), el("dd", {}, w.priority || "عادي"),
          el("dt", {}, "الميعاد"), el("dd", {}, fmtAppt(w.scheduledAt)))),
      can(ME, "diag.write") ? el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, "الفحص والتشخيص"),
          el("span", { class: "tiny" }, ["الجهاز: " + (w.device || "—"), "ماركة الجهاز: " + (w.brand || "—")].join(" · ")),
          el("button", { class: "btn sm ghost", onclick: () => openDiagnostics(w) }, d.savedAt ? "تعديل" : "تسجيل")),
        el("div", { class: "actions", style: "margin-top:8px" },
          el("button", { class: "btn primary sm", onclick: () => openDiagnosisForWorkOrder(w, ME, () => render()) }, "ابدأ التشخيص"),
          APPLIANCE_MAP[w.device] ? el("button", { class: "btn ghost sm", onclick: () => location.hash = "#/dx/" + encodeURIComponent(APPLIANCE_MAP[w.device]) }, "المكتبة الفنية") : null),
        (() => {
          /* confirmed ممكن يكون كائن أو نص — لازم يظهر صح في الحالتين، ومن غير «undefined» */
          const cf = d.confirmed;
          if (!cf) return null;
          const cfName = typeof cf === "string" ? cf : (cf.componentName || cf.name || "");
          const cfPart = typeof cf === "string" ? "" : (cf.partRef || "");
          const cfEv = typeof cf === "string" ? "" : (cf.evidence || "");
          if (!cfName) return null;
          return el("div", { class: "card", style: "background:#E9FBF8;margin-top:8px" },
            el("div", { class: "tiny" }, "تشخيص مدعوم بدليل موثق"),
            el("div", { style: "margin-top:4px" }, cfName + (cfPart ? " · " + cfPart : "")),
            cfEv ? el("div", { class: "tiny" }, cfEv) : null);
        })() || (d.tests && d.tests.length ? el("div", { class: "card", style: "background:#FFF6E5;margin-top:8px" },
            el("div", { class: "tiny" }, "احتمال قائم — محتاج تأكيد"),
            el("div", { class: "tiny", style: "margin-top:4px" }, "آخر اختبار: " + (d.tests[d.tests.length - 1].componentName || "") + " · " + (d.tests[d.tests.length - 1].method || "") + " = " + (d.tests[d.tests.length - 1].value || "") + " " + (d.tests[d.tests.length - 1].unit || "")),
            el("div", { class: "tiny" }, "مفيش قيمة مرجعية موثقة للموديل — فمفيش تأكيد نهائي.")) : null),
        d.savedAt ? el("div", { class: "tiny", style: "margin-top:6px" },
          "آخر تحديث: " + fmtDateTime(d.savedAt) + (d.fault ? " · العطل: " + d.fault : ""))
          : el("div", { class: "muted", style: "margin-top:6px" }, "لسه ما اتسجلش فحص.")) : null,
      can(ME, "repair.write") ? el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, "تقرير الإصلاح"),
          el("button", { class: "btn sm ghost", onclick: () => openRepair(w) }, r.savedAt ? "تعديل" : "تسجيل")),
        r.savedAt ? el("div", { class: "tiny", style: "margin-top:6px" }, "آخر تحديث: " + fmtDateTime(r.savedAt) + (r.action ? " · " + r.action : ""))
          : el("div", { class: "muted", style: "margin-top:6px" }, "لسه ما اتسجلش إصلاح.")) : null,
      can(ME, "wo.status") || can(ME, "wo.write") ? el("div", { class: "card" },
        el("h3", {}, "الحالة"),
        el("div", { class: "status-flow" }, WO_STATUS.filter((s) => s !== "ملغي").map((s) =>
          el("button", { class: s === w.status ? "on" : "", onclick: async () => {
            if (s === w.status) return;
            await updateWorkOrder(w.id, { status: s }, ME, s);
            toast("الحالة: " + s); render();

          } }, s === w.status ? "✓ " + s : s)))) : null,
      (can(ME, "wo.assign") || can(ME, "invoices.write")) ? el("div", { class: "actions" },
        can(ME, "invoices.write") ? el("button", { class: "btn primary", onclick: () => openInvoiceForWorkOrder(ME, w) }, "فاتورة") : null,
        can(ME, "wo.assign") ? el("button", { class: "btn ghost", onclick: () => openAssign(w) }, w.technicianName ? "إعادة توزيع" : "تعيين فني") : null) : null
    )));
}

async function openAssign(w) {
  const techs = await listTechnicians();
  openSheet("تعيين فني", w.woCode, (close) => el("div", {},
    techs.length === 0 ? emptyState("مفيش فنيين متسجلين. أضف فني من شاشة الفريق.") :
    el("div", {}, techs.map((t) => el("button", { class: "btn ghost block", style: "margin-bottom:8px;justify-content:flex-start",
      onclick: async () => {
        await updateWorkOrder(w.id, { technicianId: t.id, technicianName: t.name, status: "تم تعيين الفني" }, ME, "تعيين " + t.name);
        close(); toast("اتعين " + t.name); render();

      } }, t.name)))
  ));
}

function openDiagnostics(w) {
  const d = w.diagnostics || {};
  openSheet("الفحص والتشخيص", w.device + " — " + w.woCode, (close) => {
    const body = el("div", {},
      brandField(w.brand || d.brand || "", w.device),
      field("حالة الجهاز عند الوصول", "cond", d.condition),
      field("الأعراض الظاهرة", "symptoms", d.symptoms, "textarea"),
      field("خطوات الفحص", "steps", d.steps, "textarea"),
      field("القياسات", "measures", d.measures, "textarea"),
      field("العطل المؤكد", "fault", d.fault),
      field("التوصية الفنية", "rec", d.recommendation, "textarea"),
      el("button", { class: "btn primary block", onclick: async () => {
        const brand = readBrand();
        /* دمج مع الموجود: flowId و tests و confirmed مش بتاعت الفورم ده وممنوع تتمسح */
        const diagnostics = {
          ...(w.diagnostics || {}),
          brand,
          condition: $("#f_cond").value.trim(), symptoms: $("#f_symptoms").value.trim(),
          steps: $("#f_steps").value.trim(), measures: $("#f_measures").value.trim(),
          fault: $("#f_fault").value.trim(), recommendation: $("#f_rec").value.trim(),
          savedAt: new Date().toISOString(), by: ME.name || ME.email
        };
        const brandChanged = brand && brand !== (w.brand || "");
        await updateWorkOrder(w.id, brandChanged ? { diagnostics, brand } : { diagnostics }, ME,
          brandChanged ? "تسجيل تشخيص · ماركة: " + brand : "تسجيل تشخيص");
        if (brandChanged) {
          try {
            if (w.deviceId && w.customerId) {
              await updateDoc(doc(db, "customers", w.customerId, "devices", w.deviceId), { brand });
            }
          } catch (err) { console.warn("device brand", err); }
        }
        close(); toast(brandChanged ? "التشخيص اتسجل · ماركة الجهاز: " + brand : "التشخيص اتسجل"); render();

      } }, "حفظ التشخيص")
    );
    return body;
  });
}

function openRepair(w) {
  const r = w.repair || {};
  openSheet("تقرير الإصلاح", w.woCode, (close) => el("div", {},
    field("الإجراء المنفذ", "action", r.action, "textarea"),
    field("قطع الغيار المستخدمة", "parts", r.parts, "textarea"),
    field("الاختبار النهائي", "test", r.test, "textarea"),
    field("النتيجة", "result", r.result),
    field("ملاحظات الفني", "notes", r.notes, "textarea"),
    el("button", { class: "btn primary block", onclick: async () => {
      const repair = {
        action: $("#f_action").value.trim(), parts: $("#f_parts").value.trim(),
        test: $("#f_test").value.trim(), result: $("#f_result").value.trim(),
        notes: $("#f_notes").value.trim(), savedAt: new Date().toISOString(), by: ME.name || ME.email
      };
      await updateWorkOrder(w.id, { repair }, ME, "تسجيل إصلاح");
      close(); toast("تقرير الإصلاح اتسجل"); render();

    } }, "حفظ التقرير")
  ));
}

function openCreateWO(b) {
  openSheet("إنشاء أمر شغل", b.orderCode + " — " + (b.name || ""), (close) => {
    const wrap = el("div", {},
      field("الأولوية", "priority", "عادي", "text", ["عادي", "مستعجل", "طارئ"]),
      field("الميعاد", "scheduled", "", "datetime-local"),
      el("div", { class: "field" }, el("label", {}, "الفني"), el("select", { id: "f_tech" }, el("option", { value: "" }, "بعدين — غير مسند"))),
      el("button", { class: "btn primary block", id: "mkwo" }, "إنشاء")
    );
    listTechnicians().then((techs) => {
      const sel = wrap.querySelector("#f_tech");
      techs.forEach((t) => sel.append(el("option", { value: t.id }, t.name)));
    });
    wrap.querySelector("#mkwo").onclick = async () => {
      const techId = $("#f_tech").value;
      const tech = (await listTechnicians()).find((t) => t.id === techId);
      const wo = await createWorkOrder(b, ME, {
        priority: $("#f_priority").value, scheduledAt: $("#f_scheduled").value,
        technicianId: techId, technicianName: tech?.name || ""
      });
      close(); toast("أمر الشغل اتكون — " + wo.woCode);
      location.hash = "#/wo/" + wo.id;
    };
    return wrap;
  });
}

/* ---------------- team ---------------- */
async function renderTeam() {
  root.replaceChildren(shell("team", await renderTeamScreen(ME)));
}

async function renderParts() {
  try {
    const view = await renderInventory(ME);
    root.replaceChildren(shell("more", view));
  } catch (e) {
    console.error("inventory", e);
    root.replaceChildren(shell("more", el("div", { class: "page" },
      emptyState("شاشة المخزن مش جاهزة دلوقتي — " + arError(e)))));
  }
}

/* ---------------- more ---------------- */
async function renderMore() {
  const IC = {
    guide: "M4 5h16v14H4zM8 9h8M8 13h5",
    comp: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8",
    refs: "M5 4h9l5 5v11H5zM14 4v5h5",
    train: "M4 6.5 12 3l8 3.5-8 3.5-8-3.5zM6 10v6c0 1.7 2.7 3 6 3s6-1.3 6-3v-6",
    aht: "M4 5h16v11H4zM8 20h8M12 16v4",
    parts: "M4 7h16v13H4zM4 7l4-3h8l4 3",
    users: "M8 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 2.2-5 5-5s5 2 5 5",
    book: "M4 5h7v15H4zM13 5h7v15h-7z",
    gear: "M12 15a3 3 0 100-6 3 3 0 000 6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4",
    info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8h.01M11 12h1v5h1"
  };
  const row = (icon, label, href, ongo) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right", onclick: ongo || (() => { location.hash = href; }) },
    el("span", { class: "m-ic", html: '<svg viewBox="0 0 24 24"><path d="' + (IC[icon] || IC.info) + '"/></svg>' }),
    el("div", { class: "m-tx" }, el("div", { class: "t-title" }, label)),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));
  root.replaceChildren(shell("more", el("div", { class: "page" },
    el("h2", { class: "title", style: "margin-bottom:10px" }, "المزيد"),
    (can(ME, "wo.read.own") && !can(ME, "bookings.read")) ? row("book", "أوامري", "#/mywork") : null,
    el("div", { class: "t-section" }, "المكتبة الفنية"),
    row("guide", "دليلك الفني", "#/techguide"),
    row("comp", "دليل الضواغط", "#/compressors"),
    row("refs", "المراجع الفنية", "#/refs"),
    row("book", "جداول الأعراض", "#/sym"),
    row("book", "الماركات", "#/brands"),
    row("parts", "الموسوعة الفنية — موديل بموديل", "#/model"),
    row("parts", "بطاقات الأجهزة", "#/dev"),
    row("guide", "بحث شامل", "#/find"),
    row("comp", "حاسبة القياس", "#/calc"),
    row("info", "نواقص البيانات", "#/gaps"),
    row("train", "تدريب واختبار", "#/training"),
    row("book", "الموسوعة الفنية — موديل بموديل", null, () => { location.href = "tech.html?v=589"; }),
    row("parts", "الأجهزة", "#/devices"),
    el("div", { class: "t-section" }, "الشغل"),
    row("parts", "المخزن وقطع الغيار", "#/parts"),
    row("users", "العملاء والأجهزة", "#/customers"),
    row("book", "عهدة الفنيين", "#/custody"),
    row("log", "الفواتير والتحصيل", "#/invoices"),
    el("div", { class: "t-section" }, "الإدارة"),
    row("users", "الفريق والصلاحيات", "#/team"),
    can(ME, "users.manage") ? row("log", "النسخ الاحتياطي والمزامنة", "#/sync") : null,
    offlineRow(),
    row("gear", "الإعدادات", "#/settings"),
    row("log", "مطابقة المخزون", "#/reconcile"),
    row("log", "سجل النشاط", "#/audit"),
    row("info", "عن التطبيق", "#/about")
  )));
}

/* الحساب والإدارة — من أيقونة في الهيدر، مش باب رابع */
async function renderAccountPage() {
  const row = (label, sub, href, onclick) => el("button", {
    class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px",
    onclick: onclick || (() => { location.hash = href; }),
  },
    el("div", { class: "m-tx" },
      el("div", { class: "t-title" }, label),
      sub ? el("div", { class: "t-meta", style: "margin-top:4px" }, sub) : null),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));
  return el("div", { class: "page" },
    appbar("الحساب", null, { hideSearch: true }),
    el("div", { class: "ds-card" },
      el("div", { class: "t-title" }, ME.name || "—"),
      el("div", { class: "t-meta", style: "margin-top:4px" }, (ROLES[ME.role] || "") + (ME.email ? " · " + ME.email : ""))),
    /* إعدادات/سجل/عن التطبيق موجودين في «المزيد» — مفيش تكرار هنا */
    el("div", { class: "t-section" }, "الحساب"),
    row("الإعدادات", "الحساب والمزامنة", "#/settings"),
    row("تغيير كلمة السر", "", null, () => openChangePassword()),
    row("تسجيل خروج", "", null, async () => { await signOut(auth); }));
}

/* باب الشغل: الحجوزات وأوامر الشغل والعملاء والمخزن والعهدة والفواتير + الإدارة */
async function renderWork() {
  const row = (label, sub, href) => el("button", {
    class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px",
    onclick: () => { location.hash = href; },
  },
    el("div", { class: "m-tx" },
      el("div", { class: "t-title" }, label),
      sub ? el("div", { class: "t-meta", style: "margin-top:4px" }, sub) : null),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));
  return el("div", { class: "page" },
    appbar("الشغل", null, { hideBack: true, account: true }),
    row("الحجوزات", "حجوزات النهاردة وكل الحجوزات", "#/bookings"),
    row("أوامر الشغل", "الشغل المفتوح والمكتمل", "#/wo"),
    row("العملاء والأجهزة", "ملفات العملاء وأجهزتهم", "#/customers"),
    row("المخزن وقطع الغيار", "القطع والأسعار", "#/parts"),
    row("عهدة الفنيين", "العهدة اللي مع كل فني", "#/custody"),
    row("الفواتير والتحصيل", "الفواتير والمبالغ", "#/invoices"));
}

async function renderAbout() {
  const line = (label, value, href) => el("a", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;text-decoration:none", href },
    el("div", { class: "m-tx" }, el("div", { class: "t-meta" }, label), el("div", { class: "t-title", dir: "ltr", style: "text-align:right" }, value)));
  return el("div", { class: "page" },
    el("header", { class: "appbar" },
      el("button", { onclick: () => { location.hash = "#/more"; }, html: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>' }),
      el("div", { class: "ab-title" }, "عن التطبيق"),
      el("span", { style: "width:36px" })),
    el("div", { class: "ds-card" },
      el("div", { class: "t-title" }, "إلكتروكير تيم"),
      el("div", { class: "t-meta", style: "margin-top:6px;line-height:1.8" },
        "تطبيق فريق الصيانة: الحجوزات وأوامر الشغل والمكتبة الفنية وتدريب الفنيين.")),
    el("div", { class: "t-section" }, "التواصل"),
    line("واتساب", "01095625658", "https://wa.me/201095625658"),
    line("اتصال", "01555943492", "tel:01555943492"));
}

render();



function openChangePassword() {
  openSheet("تغيير كلمة السر", ME.email, (close) => {
    const body = el("div", {},
      el("div", { class: "field" }, el("label", {}, "كلمة السر الحالية"), el("input", { id: "cp_old", type: "password", autocomplete: "current-password" })),
      el("div", { class: "field" }, el("label", {}, "كلمة السر الجديدة"), el("input", { id: "cp_new", type: "password", autocomplete: "new-password" })),
      el("div", { class: "field" }, el("label", {}, "تأكيد الجديدة"), el("input", { id: "cp_new2", type: "password", autocomplete: "new-password" })),
      el("div", { class: "tiny", style: "margin-bottom:10px" }, "٨ حروف على الأقل، وفيه حرف كبير وصغير ورقم."),
      el("button", { class: "btn primary block", id: "cp_save" }, "حفظ")
    );
    body.querySelector("#cp_save").onclick = async (e) => {
      const oldP = document.getElementById("cp_old").value;
      const n1 = document.getElementById("cp_new").value, n2 = document.getElementById("cp_new2").value;
      if (n1.length < 8) { toast("كلمة السر قصيرة", true); return; }
      if (n1 !== n2) { toast("التأكيد مش مطابق", true); return; }
      e.target.disabled = true;
      try {
        const cred = EmailAuthProvider.credential(ME.email, oldP);
        await reauthenticateWithCredential(auth.currentUser, cred);
        await updatePassword(auth.currentUser, n1);
        toast("كلمة السر اتغيرت");
        close();
      } catch (err) {
        toast(err.code === "auth/wrong-password" || err.code === "auth/invalid-credential" ? "كلمة السر الحالية غلط" : "مقدرتش أغير: " + arError(err), true);
        e.target.disabled = false;
      }
    };
    return body;
  });
}

