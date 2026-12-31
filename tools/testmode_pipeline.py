#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""دليلك الفني — تنزيل صور المقالات + OCR عربي + تنظيف + بناء seed/testmode.json
مراحل: --download  --ocr  --build   (كل مرحلة بتكمل من حيث وقفت)"""
import json, os, sys, subprocess, hashlib, re, concurrent.futures as cf

SRC = "/downloads/ElectroCare_TestMode_132posts-6f414ce8.json"
ROOT = "/workspace/team-app"
IMGDIR = os.path.join(ROOT, "seed", "tm")
OCRDIR = os.path.join(ROOT, "seed", "tm_ocr")
os.makedirs(IMGDIR, exist_ok=True)
os.makedirs(OCRDIR, exist_ok=True)

posts = json.load(open(SRC, encoding="utf-8"))["posts"]


def img_name(url):
    # كل رابط -> hash ثابت + الامتداد
    h = hashlib.md5(url.encode("utf-8")).hexdigest()[:12]
    return h + ".jpg"


def all_urls():
    seen, out = set(), []
    for i, p in enumerate(posts):
        for j, u in enumerate(p.get("images") or []):
            if u in seen: continue
            seen.add(u)
            out.append((i, j, u))
    return out


def download():
    urls = all_urls()
    todo = [(i, j, u) for (i, j, u) in urls if not os.path.exists(os.path.join(IMGDIR, img_name(u)))]
    print("unique:", len(urls), "missing:", len(todo))

    def get(item):
        i, j, u = item
        path = os.path.join(IMGDIR, img_name(u))
        try:
            subprocess.run(["curl", "-sL", "--max-time", "40", "-o", path + ".part", u], check=True)
            if os.path.getsize(path + ".part") > 1000:
                os.replace(path + ".part", path)
                return True
            os.remove(path + ".part")
        except Exception:
            pass
        return False

    ok = 0
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        for r in ex.map(get, todo):
            ok += 1 if r else 0
    print("downloaded:", ok, "total now:", len(os.listdir(IMGDIR)))


def ocr():
    env = dict(os.environ, TESSDATA_PREFIX="/tmp/tess")
    todo = []
    for i, j, u in all_urls():
        img = os.path.join(IMGDIR, img_name(u))
        out = os.path.join(OCRDIR, img_name(u) + ".txt")
        if os.path.exists(img) and not os.path.exists(out):
            todo.append((img, out))
    print("to ocr:", len(todo))

    def run(item):
        img, out = item
        try:
            r = subprocess.run(["tesseract", img, "stdout", "-l", "ara", "--psm", "6"],
                               capture_output=True, text=True, env=env, timeout=60)
            open(out, "w", encoding="utf-8").write(r.stdout or "")
            return True
        except Exception:
            open(out, "w", encoding="utf-8").write("")
            return False

    ok = 0
    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        for r in ex.map(run, todo):
            ok += 1 if r else 0
    print("ocr done:", ok, "files:", len(os.listdir(OCRDIR)))


def clean_ar(t):
    """إصلاح انعكاس اللام-ألف الشائع في المصدر"""
    fixes = [
        ("موديالت", "موديلات"), ("موديال", "موديلا"), ("االختيار", "الاختيار"), ("الفربزر", "الفريزر"),
        ("إال", "إلا"), ("أال", "ألا"), ("اال", "الا"), ("لال", "للا"), ("مال", "مال"),
        ("كارتة", "كارتة"), ("الئحة", "اللائحة"), ("مسئول", "مسؤول"),
    ]
    for a, b in fixes:
        t = t.replace(a, b)
    # ال التعريف المكررة في بداية الكلمة: اال -> ال
    t = re.sub(r"اال", "ال", t)
    t = re.sub(r"لال", "لل", t)
    t = re.sub(r"بالال", "بال", t)
    t = re.sub(r"والال", "وال", t)
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def build():
    out = []
    for p in posts:
        imgs = []
        for u in (p.get("images") or []):
            nm = img_name(u)
            ip = os.path.join(IMGDIR, nm)
            if not os.path.exists(ip):
                continue
            op = os.path.join(OCRDIR, nm + ".txt")
            ocr = clean_ar(open(op, encoding="utf-8").read()) if os.path.exists(op) else ""
            imgs.append({"f": "seed/tm/" + nm, "ocr": ocr})
        out.append({"kind": p.get("kind"), "title": p.get("title"), "url": p.get("url"),
                    "published": p.get("published"), "text": clean_ar(p.get("text") or ""),
                    "brands": p.get("brands") or [], "models": p.get("models") or [],
                    "universal": bool(p.get("universal")), "images": imgs})
    data = {"source": "ctechnician.com — مقالات تيست مود (غسالات وثلاجات)، مستخرجة ٣١ ديسمبر ٢٠٢٦",
            "total": len(out), "posts": out}
    json.dump(data, open(os.path.join(ROOT, "seed", "testmode.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("posts:", len(out), "images:", sum(len(p["images"]) for p in out),
          "with ocr:", sum(1 for p in out for i in p["images"] if i["ocr"]),
          "size MB:", round(os.path.getsize(os.path.join(ROOT, "seed", "testmode.json")) / 1048576, 2))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "download"
    {"download": download, "ocr": ocr, "build": build}[cmd]()
