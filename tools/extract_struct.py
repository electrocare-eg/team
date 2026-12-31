#!/usr/bin/env python3
"""Turn OCR text into structured rows (not raw text) for the library.
Never invents: a field that is not readable stays null, and a row whose code
cannot be read with confidence gets needs_vision=true so a human reads the image.
Output: seed/extract.json  { "<image key>": {type, rows|fields, needs_vision, raw_len} }
"""
import json, os, re, glob
from collections import Counter

AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
CODE_RE = re.compile(r"^\s*(?:كود|الكود|code)?\s*[:.]?\s*([A-Za-z]{0,3}[-_ ]?\d{1,3}[A-Za-z]?|\d{1,3})\s*[-:.)،]?\s*(.{6,})$")
NUM_RE = re.compile(r"\d+(?:[.,]\d+)?")
UNITS = {"v": "V", "w": "W", "a": "A", "g": "g", "l": "L", "kg": "kg", "kwh": "kWh/24h", "hz": "Hz", "bar": "bar", "psi": "psi"}


def norm(t):
    t = (t or "").translate(AR_DIGITS)
    t = t.replace("ـ", "").replace("\u200f", "").replace("\u200e", "")
    return re.sub(r"[ \t]+", " ", t)


def lines(t):
    return [x.strip() for x in norm(t).split("\n") if len(x.strip()) > 2]


def classify(text, title=""):
    t = (text or "").lower()
    ar = norm(text)
    score = Counter()
    if re.search(r"\b(e\d{1,2}|f\d{1,2}|c\d{1,2}|h\d{1,2}|er\s?\d{1,2})\b", t) or "كود" in ar or "رمز" in ar:
        score["fault_table"] += 3
    if "عطل" in ar or "خطأ" in ar or "خطا" in ar:
        score["fault_table"] += 1
    if re.search(r"(موديل|model)", ar) and re.search(r"(فولت|واط|امبير|أمبير|هرتز|r290|r134|r600)", ar):
        score["data_plate"] += 3
    if re.search(r"(كونكتور|طرف|terminal|connector|pin)", ar):
        score["schematic"] += 2
    if re.search(r"(جدول|تحويل|مقاس|قياس|mm|سم|بوصة)", ar):
        score["conversions"] += 2
    if re.search(r"(ضاغط|كباس|compressor)", ar):
        score["part"] += 1
    if not score:
        score["prose"] += 1
    return score.most_common(1)[0][0]


def fault_rows(text):
    rows, unsure = [], 0
    for ln in lines(text):
        m = CODE_RE.match(ln)
        if not m:
            continue
        code, rest = m.group(1).strip(), m.group(2).strip()
        rest = re.sub(r"^[-:.)،\s]+", "", rest)
        if len(re.sub(r"[^\w]", "", rest)) < 4:
            continue
        # a code that mixes digits with stray letters in odd order is not trusted
        confident = bool(re.match(r"^[A-Za-z]{0,3}\d{1,3}[A-Za-z]?$", code)) and len(code) <= 5
        if not confident:
            unsure += 1
        rows.append({
            "code": code if confident else None,
            "code_raw": code,
            "fault_ar": rest[:160],
            "check_points_ar": None,
            "component": None,
            "notes": None,
            "needs_vision": (not confident),
            "verified": False,
        })
    return rows, unsure


def plate_fields(text):
    t = norm(text)
    out = {"model": None, "brand": None, "capacity_l": None, "temp_range": None, "refrigerant": None,
           "charge_g": None, "power_w": None, "current_a": None, "consumption_kwh24": None,
           "dimensions": None, "weight": None}
    m = re.search(r"(R\s?\d{2,3}[a-z]?)", t, re.I)
    if m:
        out["refrigerant"] = m.group(1).replace(" ", "").upper()
    for key, pat in (("charge_g", r"(\d{2,4})\s*g\b"), ("power_w", r"(\d{2,4})\s*W\b"),
                     ("current_a", r"(\d{1,2}[.,]\d)\s*A\b"), ("capacity_l", r"(\d{2,4})\s*(?:l\b|لتر)")):
        mm = re.search(pat, t)
        if mm:
            out[key] = mm.group(1).replace(",", ".")
    m = re.search(r"(?:model|موديل)\s*[:.]?\s*([A-Z0-9][A-Z0-9\-/ ]{3,20})", t, re.I)
    if m:
        out["model"] = m.group(1).strip()
    return out


def main():
    aocr = json.load(open("seed/archive_ocr.json", encoding="utf-8")) if os.path.exists("seed/archive_ocr.json") else {}
    tmocr = {}
    for f in glob.glob("seed/tm_ocr/*.txt"):
        tmocr[os.path.basename(f)[:-4]] = open(f, encoding="utf-8", errors="ignore").read()

    res, counts = {}, Counter()
    unsure_total = 0
    for key, text in list(aocr.items()) + list(tmocr.items()):
        if not text or len(text.strip()) < 12:
            continue
        typ = classify(text)
        entry = {"type": typ, "raw_len": len(text), "verified": False}
        if typ == "fault_table":
            rows, unsure = fault_rows(text)
            if len(rows) >= 2:
                entry["rows"] = rows
                entry["needs_vision"] = unsure > 0
                unsure_total += unsure
            else:
                entry["needs_vision"] = True
                entry["rows"] = rows
        elif typ == "data_plate":
            fields = plate_fields(text)
            entry["fields"] = fields
            entry["needs_vision"] = sum(1 for v in fields.values() if v) < 3
        else:
            entry["needs_vision"] = True
        counts[typ] += 1
        res[key] = entry

    json.dump({"generated": "auto", "count": len(res), "counts": dict(counts), "images": res},
              open("seed/extract.json", "w", encoding="utf-8"), ensure_ascii=False)
    print("images:", len(res), dict(counts), "rows:", sum(len(v.get("rows") or []) for v in res.values()),
          "needs_vision:", sum(1 for v in res.values() if v.get("needs_vision")), "unsure codes:", unsure_total)


if __name__ == "__main__":
    main()
