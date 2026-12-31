/* اختبار قبول فهم المساعد — بيتشغل بـ node tools/chat_eval.mjs
   ٢٥ جملة (٥ شكاوى × ٥ صيغ) + ٢٠ إدخال اسم جهاز (٥ أجهزة × ٤ صيغ كتابة).
   النجاح = يوصل للعَرَض الصح مباشرة، أو يسأل سؤال توضيح والصح موجود في اختياراته. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const chat = await import(path.join(root, "js/chat.js"));

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const front = readJson("seed/diag/diag/front.json");
const extra = readJson("seed/diag/kb_extra.json");
const S = (i) => (typeof i === "number" ? extra.s[i] || "" : "");
const idx = chat.buildIndex(front.symptoms);

const CASES = [
  ["no_spin", ["مش بتعصر والهدام بتطلع مبلولة", "الغسالة مبتعصرش", "مش بتعصر خالص والموتور بيزوم", "العصر ضعيف والهدوم لسه مبلولة", "بتلف بس مش بتعصر"]],
  ["no_drain", ["مش بتصرف المية", "ميه واقفة جوه الحلة", "بعد الغسيل بلاقي مية واقفة", "الميه مش بتطلع من الغسالة", "الحلة فيها مية ومش بتفضى"]],
  ["leak", ["بتسرب مية من تحت", "فيه مية بتنقط من تحت الغسالة", "الغسالة بترش ميه على الارض", "بقعة ميه تحت الغسالة بعد الغسيل", "الميه بتنزل من تحت الجهاز"]],
  ["noise", ["بتعمل صوت عالي وقت العصر", "بتزقزق جامد", "فيه خبط وصوت غريب وهي شغالة", "صوتها بقي عالي اوي", "بتعمل صوت زنة عالية"]],
  ["no_fill", ["مش بتسحب مية", "مفيش مية داخلة", "الحلة مش بتتملى", "الميه مش بتوصل للغسالة", "بتاخد وقت طويل اوي عشان تتملى"]],
];

const DEV = [
  ["home", ["تلاجه", "تلاجة", "ثلاجه", "ثلاجة"]],
  ["front", ["غساله اماميه", "غسالة امامية", "غساله اتوماتيك اماميه", "غسالة أوتوماتيك أمامية"]],
  ["cooker_gas", ["بوتجاج", "بوتاجاز", "بوتجاز", "بوتاجاذ"]],
  ["mw", ["مكروويف", "ميكرويف", "ميكروويف", "مايكروويف"]],
  ["wh_electric", ["سخانه كهرباء", "سخان كهرباء", "سخان كهربائي", "سخان مياه كهربائي"]],
];

let direct = 0, ask = 0, wrong = 0;
const rows = [], fails = [];
for (const [want, list] of CASES) {
  for (const s of list) {
    const r = chat.matchComplaint(s, idx);
    const got = r.symptoms[0] ? r.symptoms[0].key : "—";
    const cands = r.candidates.map((c) => c.key);
    let state, ok;
    if (r.weak) { state = "سأل: مش واضح"; ok = cands.includes(want); }
    else if (r.ambiguous) { state = "سأل بين اتنين"; ok = cands.includes(want); }
    else if (got === want) { state = "فهمها"; ok = true; }
    else { state = "غلط"; ok = false; }
    if (state === "فهمها") direct++; else if (ok) ask++; else { wrong++; fails.push([s, want, got]); }
    rows.push(`| ${s} | ${want} | ${got} | ${state} | ${ok ? "✅" : "❌"} |`);
  }
}

const devices = Object.keys(extra.devices).map((k) => ({ key: k, name: S(extra.devices[k].name) }));
let dDirect = 0, dAsk = 0;
const drows = [];
for (const [want, list] of DEV) {
  for (const s of list) {
    const r = chat.matchDevice(s, devices);
    const ok = r.key === want && !r.ambiguous;
    if (ok) dDirect++; else if (r.ambiguous && r.candidates.some((c) => c.key === want)) dAsk++;
    drows.push(`| ${s} | ${want} | ${r.ambiguous ? "سأل: " + r.candidates.map((c) => c.key).join(" / ") : (r.key || "—")} | ${ok ? "✅" : r.ambiguous ? "↔" : "❌"} |`);
  }
}

console.log("| الشكوى | الصح | اللي طلع | السلوك | النتيجة |");
console.log("|---|---|---|---|---|");
console.log(rows.join("\n"));
console.log(`\nمباشر: ${direct} · سأل ووصل بضغطة: ${ask} · غلط: ${wrong} · المجموع: ${rows.length}`);
if (fails.length) console.log("الفاشل: " + fails.map((f) => f.join(" / ")).join(" · "));
console.log("\n| كتابة الجهاز | الصح | اللي طلع | النتيجة |");
console.log("|---|---|---|---|");
console.log(drows.join("\n"));
console.log(`\nأجهزة مباشرة: ${dDirect}/${drows.length} · سأل بين نوعين: ${dAsk}`);
