#!/usr/bin/env python3
"""Build the two-axis library taxonomy (device x content type) for دليلك الفني.
Sources: full archive (601 posts), test-mode posts (132), seed taxonomy from main,
archive OCR (seed/archive_ocr.json keyed by image url), test-mode OCR (seed/tm_ocr/*.txt).
Nothing is invented: a post with no signal goes to غير مصنّف / عام.
"""
import json, os, re, sys
from collections import Counter, defaultdict

SEED = "seed"
ARCHIVE = "/downloads/ElectroCare_CTechnician_Archive-af734c01.json"

DEVICES = ["غسالة ملابس", "غسالة أطباق", "ثلاجة", "ديب فريزر", "فريزر عرض", "مبرد مياه", "صانع الثلج",
           "تكييف", "ميكروويف", "بوتاجاز وفرن", "سخان", "مجفف", "أجهزة صغيرة", "عام — متعدد الأجهزة"]
TYPES = ["بيانات ومواصفات", "أكواد الأعطال", "تيست مود", "الدوائر والمخططات",
         "الكروت واللوحات", "أطراف التوصيل", "جداول وقياسات", "قطع الغيار", "الأعطال والإصلاح",
         "الضاغطات", "الأساسيات", "الكنترولر والإعدادات"]
STANDALONE = ["مكونات وأساسيات التبريد", "إلكترونيات ولوحات تحكم"]

DEV_KW = {
 "غسالة ملابس": ["غسالة ملابس", "غسالات ملابس", "غسالات", "غسالة أوتوماتيك", "غسالة اتوماتيك", "فوق أوتوماتيك",
                  "فل أوتوماتيك", "washing machine", "washer", "top load", "front load", "غسالة"],
 "غسالة أطباق": ["غسالة اطباق", "غسالة أطباق", "غسالات اطباق", "dishwasher", "دش واشر", "اطباق"],
 "ثلاجة": ["ثلاجة", "تلاجة", "ثلاجات", "براد", "برادات", "refrigerator", "fridge", "نوفروست", "no frost", "ديجيتال ثلاجة"],
 "ديب فريزر": ["ديب فريزر", "فريزر أرضي", "فريزر ارضي", "deep freezer", "chest freezer", "فريزر"],
 "فريزر عرض": ["فريزر عرض", "ثلاجة عرض", "تجميد وعرض", "aht", "alta", "paris", "malta", "manhattan",
                 "ibiza", "display freezer", "island freezer", "جوندولا", "فيترين", "مبرد عرض"],
 "مبرد مياه": ["كولدير", "مبرد مياه", "مبرد ميه", "مبرد ماء", "water cooler", "كولر مياه"],
 "صانع الثلج": ["ايس ميكر", "صانع ثلج", "صانع الثلج", "ice maker", "ice machine"],
 "تكييف": ["تكييف", "مكيف", "air condition", "split", "سبليت", "شباك", "كاسيت", "concealed", "ac "],
 "ميكروويف": ["ميكروويف", "ميكرويف", "microwave", "ميكروويف"],
 "بوتاجاز وفرن": ["بوتاجاز", "فرن", "cooker", "oven", "stove", "بلت إن", "بلت ان", "شواية"],
 "سخان": ["سخان", "water heater", "سخانات", "غلاية مياه"],
 "مجفف": ["مجفف ملابس", "مجفف", "dryer", "tumbler", "مجففة"],
 "أجهزة صغيرة": ["خلاط", "كاتيل", "غلاية", "مكنسة", "مروحة", "مكواة", "toaster", "blender", "kettle",
                   "vacuum", "fan", "iron", "قلاية", "air fryer", "محضر طعام"],
}
TYPE_KW = {
 "بيانات ومواصفات": ["بيانات", "مواصفات", "داتا شيت", "datasheet", "data sheet", "كتالوج", "catalog",
                       "دليل الاستخدام", "manual", "specifications", "بارت نمبر", "part number", "موديل"],
 "أكواد الأعطال": ["كود", "أكواد", "اكواد", "error", "ارور", "إيرور", "رمز العطل", "fault code", "فلاش",
                     "flash", "blink", "لمبات", "لمبة", "e1", "e2", "f1", "f2", "اعطال الكود"],
 "تيست مود": ["تيست مود", "test mode", "وضع الاختبار", "وضع الفحص", "service mode", "تشخيص", "diagnostic",
                "اختبار", "الفحص الذاتي"],
 "الدوائر والمخططات": ["دائرة", "دوائر", "مخطط", "schematic", "wiring diagram", "رسم توصيل", "diagram"],
 "الكروت واللوحات": ["كارت", "كروت", "بوردة", "بورد", "لوحة", "لوحات", "board", "pcb", "موديول", "module",
                       "كونترول", "control"],
 "أطراف التوصيل": ["أطراف", "اطراف", "توصيلات", "ترتيب اسلاك", "ترتيب أسلاك", "pinout", "connector", "أسلاك"],
 "جداول وقياسات": ["جدول", "جداول", "قياسات", "مقاسات", "ضغوط", "pressure", "chart", "table", "أوم", "ohm",
                     "درجات الحرارة", "تحويلات"],
 "قطع الغيار": ["قطعة غيار", "قطع غيار", "spare part", "بديل", "بدائل", "بارت", "part no"],
 "الأعطال والإصلاح": ["عطل", "أعطال", "اعطال", "اصلاح", "إصلاح", "صيانة", "repair", "fix", "troubleshoot",
                       "مشكلة", "مشاكل"],
}
STAND_KW = {
 "مكونات وأساسيات التبريد": ["ثرموستات", "ترموستات", "thermostat", "كابيلاري", "capillary", "مكثف", "condenser",
                               "غاز", "غازات", "فريون", "freon", "ضغط", "مفتاح ضغط", "pressure switch",
                               "صمام تمدد", "expansion valve", "مبخر", "evaporator", "دراير", "drier",
                               "فاكيوم", "شحن فريون", "سوبرهيت", "subcool"],
 "إلكترونيات ولوحات تحكم": ["موديول", "module", "محول", "adapter", "relay", "ريلاي", "ic ", "مقاومة",
                              "ديود", "ترانزستور", "capacitor", "مكثفات كهرومغناطيسية", "plc", "انفرتر",
                              "inverter", "سوفت ستارت", "soft start", "حساس", "sensor"],
}
PREFIX = {
 "DFN": "غسالة أطباق", "DSFN": "غسالة أطباق", "GSN": "غسالة أطباق", "GSM": "غسالة أطباق",
 "SJ": "ثلاجة", "SR": "ثلاجة", "RT": "ثلاجة", "RB": "ثلاجة", "RS": "ثلاجة", "RL": "ثلاجة",
 "GNF": "ثلاجة", "RDNE": "ثلاجة", "GN": "ثلاجة", "NR": "ثلاجة", "GR": "ثلاجة",
 "WF": "غسالة ملابس", "WA": "غسالة ملابس", "WW": "غسالة ملابس", "WRE": "غسالة ملابس",
 "WTV": "غسالة ملابس", "ES": "غسالة ملابس", "FH": "غسالة ملابس", "WM": "غسالة ملابس",
 "DV": "مجفف", "DC": "مجفف", "MW": "ميكروويف", "MS": "ميكروويف", "AR": "تكييف", "AS": "تكييف",
 "FTX": "تكييف", "FTK": "تكييف", "AHT": "فريزر عرض", "ALTA": "فريزر عرض", "PARIS": "فريزر عرض",
 "MALTA": "فريزر عرض", "MANHATTAN": "فريزر عرض", "IBIZA": "فريزر عرض",
}

# توجيهات بلال الصريحة (٣١ ديسمبر) — أقوى من أي إشارة آلية
ROUTES = [
    ("اطراف توصيل الكارتات واطراف لوك وليفل", "غسالة ملابس", "أطراف التوصيل"),
    ("تعديل داره التغذيه لغسالاات lg", "غسالة ملابس", "الدوائر والمخططات"),
    ("مخطط كارته اندست", "غسالة ملابس", "الكروت واللوحات"),
    ("شرح لوحه تحكم شارب", "غسالة ملابس", "الكروت واللوحات"),
    ("تست مود يونيفرسال فوق اتوماتيك", "غسالة ملابس", "تيست مود"),
    ("جميع موديلات واكواد المواتير للكريازي", "غسالة ملابس", "قطع الغيار"),
    ("اختبار الوظائف mode test", "غسالة أطباق", "تيست مود"),
    ("كتاب شامل لاعطال", "عام — متعدد الأجهزة", "تيست مود"),
    ("فريزر الكتروستار", "فريزر عرض", "بيانات ومواصفات"),
    ("جينرال انفيرتر للارشيف", "تكييف", "بيانات ومواصفات"),
    ("كارير برستيج 53qflt", "تكييف", "بيانات ومواصفات"),
    ("كولدير", "مبرد مياه", "بيانات ومواصفات"),
    ("مبرد مياه", "مبرد مياه", "بيانات ومواصفات"),
    ("مبرد ميه", "مبرد مياه", "بيانات ومواصفات"),
    ("مبرد ماء", "مبرد مياه", "بيانات ومواصفات"),
    ("ايس ميكر", "صانع الثلج", "بيانات ومواصفات"),
    ("كابلري", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("كابلارى", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("قوالب الثلج", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("قدرات ضواغط التبريد", "مكونات وأساسيات التبريد", "الضاغطات"),
    ("اكواد وقدرات كباسات", "مكونات وأساسيات التبريد", "الضاغطات"),
    ("تحويلات", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("التحويلات", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("كيفيه تحويل الكيلو واط", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("عمليات حسابيه سهله", "مكونات وأساسيات التبريد", "جداول وقياسات"),
    ("اسس كهربيه ومبادئ الالكترونيات", "إلكترونيات ولوحات تحكم", "الأساسيات"),
    ("دلتا", "إلكترونيات ولوحات تحكم", "الأساسيات"),
    ("طريقه اختيار الكباس وبديله في موديلات كريازي", "ثلاجة", "بيانات ومواصفات"),
]
# أوراق بيانات موديلات كريازي/الأرشيف اللي بلال سمّاها بالاسم
FROIDGE_ARCHIVE = ["ideal zanussi df 40", "الارشيف lg", "ويربول للارشيف", "وير بول للارشيف", "للارشيف نيكاي",
                   "كريازي بدائره اذابه", "للارشيف كريازي الكارته الحديثه بزر", "كريازي للارشيف",
                   "كريازى kiriazi kh 335", "كريازى kiriazi e280", "كريازى e 230v5/3"]
for _t in FROIDGE_ARCHIVE:
    ROUTES.append((_t, "ثلاجة", "بيانات ومواصفات"))

MODEL_RE = re.compile(r"\b([A-Z]{2,6})[- ]?(\d{2,5}[A-Z0-9-]*)\b")


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


TRANS = str.maketrans({"ة": "ه", "أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ؤ": "و", "ئ": "ي"})


def norm(s):
    s = re.sub(r"[\u064B-\u0652]", "", s or "")
    return re.sub(r"\s+", " ", s.translate(TRANS).lower())


def normtable(t):
    return {k: [norm(w) for w in v] for k, v in t.items()}


DEV_KW, TYPE_KW, STAND_KW = normtable(DEV_KW), normtable(TYPE_KW), normtable(STAND_KW)


def score_kw(text, table, weight, scores):
    for key, words in table.items():
        for w in words:
            if w in text:
                scores[key] += weight * (1 + min(text.count(w), 3) * 0.25)


def ocr_for_post(p, aocr, tmocr):
    out = []
    for im in (p.get("images") or []):
        u = im if isinstance(im, str) else (im.get("u") or im.get("src") or "")
        f = None if isinstance(im, str) else im.get("f")
        if u and u in aocr:
            out.append(aocr[u])
        if f:
            base = os.path.basename(f).rsplit(".", 1)[0]
            if base in tmocr:
                out.append(tmocr[base])
    return norm(" ".join(out))


def main():
    arch = load(ARCHIVE)["posts"]
    tm = load(os.path.join(SEED, "testmode.json"))
    tm = tm.get("posts", []) if isinstance(tm, dict) else tm
    seedposts = {p["url"]: p for p in load(os.path.join(SEED, "system_taxonomy.json"))["posts"]}
    aocr = load(os.path.join(SEED, "archive_ocr.json")) if os.path.exists(os.path.join(SEED, "archive_ocr.json")) else {}
    tmocr = {}
    tmd = os.path.join(SEED, "tm_ocr")
    if os.path.isdir(tmd):
        for f in os.listdir(tmd):
            if f.endswith(".txt"):
                tmocr[f[:-4]] = open(os.path.join(tmd, f), encoding="utf-8", errors="ignore").read()

    posts, seen = [], set()
    for p in tm:
        posts.append(dict(p, _src="tm"))
        seen.add(p["url"])
    for p in arch:
        if p["url"] in seen:
            continue
        posts.append(dict(p, _src="archive"))

    assign = []
    for p in posts:
        title = norm(p.get("title"))
        text = norm(p.get("text"))[:6000]
        labels = norm(" ".join(p.get("labels") or []))
        ocr = ocr_for_post(p, aocr, tmocr)
        sp = seedposts.get(p["url"]) or {}
        ds, ts, ss = defaultdict(float), defaultdict(float), defaultdict(float)
        score_kw(title, DEV_KW, 4, ds)
        score_kw(labels, DEV_KW, 3, ds)
        score_kw(text, DEV_KW, 1, ds)
        score_kw(ocr, DEV_KW, 3, ds)
        score_kw(title, TYPE_KW, 4, ts)
        score_kw(labels, TYPE_KW, 3, ts)
        score_kw(text, TYPE_KW, 1, ts)
        score_kw(ocr, TYPE_KW, 3, ts)
        score_kw(title, STAND_KW, 4, ss)
        score_kw(text, STAND_KW, 1, ss)
        score_kw(ocr, STAND_KW, 3, ss)
        # model prefix signal from title + models list
        models = " ".join(p.get("models") or [])
        for m in MODEL_RE.finditer((p.get("title") or "") + " " + models):
            pre = m.group(1).upper()
            if pre in PREFIX:
                ds[PREFIX[pre]] += 6
        # title-level priority: the title names the appliance most reliably
        if re.search(r"فريزر عرض|ثلاجه عرض|تجميد وعرض|\baht\b|alta|paris|malta|manhattan|ibiza|display freezer|جوندولا|فيترين", title):
            ds["فريزر عرض"] += 15
        elif "فريزر" in title:
            ds["ديب فريزر"] += 12
        if "اطباق" in title:
            ds["غسالة أطباق"] += 14
        elif re.search(r"غساله|غسالات", title):
            ds["غسالة ملابس"] += 10
        if "ثلاجه" in title or "براد" in title:
            ds["ثلاجة"] += 10
        # seed taxonomy from main is a hint, not the truth
        if sp.get("device") in DEVICES:
            ds[sp["device"]] += 2
        if sp.get("type") in TYPES:
            ts[sp["type"]] += 2

        types = None
        pinned = False
        # 1) توجيه صريح بالعنوان
        routed = None
        for needle, rdev, rtype in ROUTES:
            if norm(needle) in title:
                routed = (rdev, rtype)
                break
        if routed:
            dev, types, section = routed[0], [routed[1]], ("standalone" if routed[0] in STANDALONE else "device")
        # 2) القواعد الثابتة اللي بلال طلبها
        elif re.search(r"للارشيف|الارشيف", title) and re.search(r"ثلاجه|تلاجه|براد", title):
            dev, types, section, pinned = "ثلاجة", ["بيانات ومواصفات"], "device", True
        elif re.search(r"كباس|كباسات|ضاغط|ضواغط|compressor", title) and not re.search(
                r"غساله|ثلاجه|تكييف|ميكروويف|سخان|ديب فريزر", title):
            dev, types, section, pinned = "مكونات وأساسيات التبريد", ["الضاغطات"], "standalone", True
        elif re.search(r"كولدير|مبرد مياه|مبرد ميه|مبرد ماء", title):
            dev, types, section, pinned = "مبرد مياه", None, "device", True
        elif re.search(r"ايس ميكر|صانع ثلج|صانع الثلج", title):
            dev, types, section, pinned = "صانع الثلج", None, "device", True
        elif re.search(r"تحويل|تحويلات|وحدات|حصان|كيلو واط", title):
            ts["جداول وقياسات"] += 6
        if routed or pinned:
            pass
        else:
            dev = max(ds, key=ds.get) if ds and max(ds.values()) >= 3 else None
        if routed or pinned:
            pass
        else:
            stand = max(ss, key=ss.get) if ss and max(ss.values()) >= 4 else None
            # standalone wins when it clearly beats any device
            if stand and (not dev or ss[stand] > ds[dev]):
                dev, section = stand, "standalone"
            else:
                section = "device" if dev else "unclassified"
            if not dev:
                dev = "غير مصنّف"
        if not routed:
            ranked = sorted(ts.items(), key=lambda kv: -kv[1])
            auto = [t for t, v in ranked if v >= 3 and t not in ("الضاغطات", "الأساسيات")][:2]
            if types is None:
                types = auto or ["غير مصنّف"]
        if section == "standalone" and dev == "مكونات وأساسيات التبريد" and re.search(r"كباس|ضاغط|ضواغط|compressor", title):
            types = ["الضاغطات"]
        if section == "standalone" and dev == "إلكترونيات ولوحات تحكم" and re.search(r"اسس كهربيه|مبادئ الالكترونيات|ستار ودلتا|star delta|اساسيات", title):
            types = ["الأساسيات"]
        assign.append({
            "url": p["url"], "title": p.get("title"), "src": p["_src"],
            "device": dev, "section": section, "types": types,
            "images": len(p.get("images") or []),
            "ocr": bool(ocr), "score": round(ds.get(dev, 0) if section == "device" else ss.get(dev, 0), 1),
        })

    # aggregate
    def bucket(rows):
        by = defaultdict(lambda: defaultdict(lambda: {"posts": 0, "images": 0}))
        for r in rows:
            for t in r["types"]:
                by[r["device"]][t]["posts"] += 1
                by[r["device"]][t]["images"] += r["images"]
        return by

    dev_rows = [r for r in assign if r["section"] == "device"]
    stand_rows = [r for r in assign if r["section"] == "standalone"]
    uncls = [r for r in assign if r["section"] == "unclassified"]
    dev_by, stand_by = bucket(dev_rows), bucket(stand_rows)

    def tree(by, names, rows):
        out = []
        for n in names:
            types = by.get(n, {})
            out.append({
                "name": n,
                "posts": sum(1 for r in rows if r["device"] == n),
                "images": sum(r["images"] for r in rows if r["device"] == n),
                "types": [{"name": t, **types[t]} for t in TYPES + ["غير مصنّف"] if t in types],
            })
        return out

    result = {
        "generated_from": {"archive": len(arch), "testmode": len(tm), "merged": len(posts),
                           "archive_ocr_images": len(aocr), "tm_ocr_images": len(tmocr)},
        "devices": tree(dev_by, DEVICES, dev_rows),
        "standalone": tree(stand_by, STANDALONE, stand_rows),
        "unclassified": sorted([{"title": r["title"], "url": r["url"], "images": r["images"]} for r in uncls],
                               key=lambda x: -(x["images"] or 0)),
        "assign": assign,
        "totals": {
            "posts": len(posts),
            "images": sum(r["images"] for r in assign),
            "device_posts": len(dev_rows), "standalone_posts": len(stand_rows),
            "unclassified_posts": len(uncls),
            "posts_with_ocr": sum(1 for r in assign if r["ocr"]),
        },
    }
    with open(os.path.join(SEED, "taxonomy.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False)
    print(json.dumps(result["totals"], ensure_ascii=False))
    for d in result["devices"]:
        print(f'{d["name"]}: {d["posts"]} مقال / {d["images"]} صورة  -> ' +
              ", ".join(f'{t["name"]} {t["posts"]}' for t in d["types"]))
    for d in result["standalone"]:
        print(f'[قسم] {d["name"]}: {d["posts"]} مقال / {d["images"]} صورة -> ' +
              ", ".join(f'{t["name"]} {t["posts"]}' for t in d["types"]))
    print("غير مصنّف:", len(result["unclassified"]))


if __name__ == "__main__":
    main()
