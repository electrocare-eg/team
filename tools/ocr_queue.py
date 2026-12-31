#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""طابور OCR لأرشيف دليلك الفني بالأولوية:
P1 صور مقالات image_only في الأقسام الصغيرة · P2 صور التيست مود · P3 باقي الأرشيف image_only
بيحفظ نص التيست مود في seed/tm_ocr/<hash>.jpg.txt ونص الأرشيف في seed/archive_ocr.json (مفتاح = الرابط)."""
import json, os, sys, re, subprocess, hashlib, tempfile, concurrent.futures as cf
from PIL import Image, ImageOps

ROOT = "/workspace/team-app"
TM_IMG = os.path.join(ROOT, "seed", "tm")
TM_OCR = os.path.join(ROOT, "seed", "tm_ocr")
ARC_OCR = os.path.join(ROOT, "seed", "archive_ocr.json")
TESS = dict(os.environ, TESSDATA_PREFIX="/tmp/tess")
os.makedirs(TM_OCR, exist_ok=True)


def name_of(url):
    return hashlib.md5(url.encode("utf-8")).hexdigest()[:12] + ".jpg"


def load():
    tm = json.load(open(os.path.join(ROOT, "seed", "testmode.json"), encoding="utf-8"))
    ar = json.load(open(os.path.join(ROOT, "seed", "archive.json"), encoding="utf-8"))
    done = {}
    if os.path.exists(ARC_OCR):
        done = json.load(open(ARC_OCR, encoding="utf-8"))
    return tm, ar, done


def queue():
    tm, ar, done = load()
    p1, p3 = [], []
    tmurl = {p["url"] for p in tm["posts"]}
    for p in ar["posts"]:
        if not p.get("image_only") or p.get("url") in tmurl:
            continue
        for u in (p.get("images") or []):
            if u in done:
                continue
            p1.append(u)
    for p in tm["posts"]:
        for im in (p.get("images") or []):
            if im.get("ocr"):
                continue
            f = im.get("f")
            if f and os.path.exists(os.path.join(TM_OCR, os.path.basename(f) + ".txt")):
                continue
            u = im.get("u")
            if u:
                p1.append(u)  # صور التيست مود = أولوية عالية كمان
    for p in ar["posts"]:
        if not p.get("image_only"):
            continue
        for u in (p.get("images") or []):
            if u not in done:
                p3.append(u)
    return p1, p3


def ocr_url(url, local_path=None):
    tmp = None
    try:
        if local_path:
            src = local_path
        else:
            fd, tmp = tempfile.mkstemp(suffix=".jpg")
            os.close(fd)
            subprocess.run(["curl", "-sL", "--max-time", "40", "-o", tmp, url], check=True)
            if os.path.getsize(tmp) < 1000:
                return None
            src = tmp
        im = Image.open(src).convert("L")
        w, h = im.size
        if w > 1000:
            im = im.resize((1000, int(h * 1000 / w)), Image.LANCZOS)
        im = ImageOps.autocontrast(im)
        png = (tmp or "/tmp") + ".png"
        im.save(png, "PNG")
        r = subprocess.run(["tesseract", png, "stdout", "-l", "ara", "--psm", "6"],
                           capture_output=True, text=True, env=TESS, timeout=60)
        return (r.stdout or "").strip()
    except Exception:
        return None
    finally:
        for p in (tmp, (tmp or "") + ".png"):
            if p and os.path.exists(p):
                try: os.remove(p)
                except Exception: pass


def run(limit=40):
    tm, ar, done = load()
    p1, p3 = queue()
    print("queue p1:", len(p1), "p3:", len(p3), flush=True)
    urls = p1[:limit] if p1 else p3[:limit]
    if not urls:
        print("ALL DONE", flush=True)
        return
    local = {}
    for p in tm["posts"]:
        for im in (p.get("images") or []):
            if im.get("f") and im.get("u"):
                local[im["u"]] = os.path.join(ROOT, im["f"])
    def work(u):
        return u, ocr_url(u, local.get(u))
    n = 0
    with cf.ThreadPoolExecutor(max_workers=2) as ex:
        for u, txt in ex.map(work, urls):
            if txt is None:
                continue
            if u in local:
                open(os.path.join(TM_OCR, os.path.basename(local[u]) + ".txt"), "w", encoding="utf-8").write(txt)
            else:
                done[u] = txt
                json.dump(done, open(ARC_OCR, "w", encoding="utf-8"), ensure_ascii=False)
            n += 1
    print("done", n, "| archive_ocr:", len(done), "| tm_ocr:", len(os.listdir(TM_OCR)), flush=True)


def build():
    tm, ar, done = load()
    for p in ar["posts"]:
        ims = []
        for u in (p.get("images") or []):
            ims.append({"u": u, "ocr": done.get(u, "")})
        p["images"] = ims
    json.dump(ar, open(os.path.join(ROOT, "seed", "archive.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("archive ocr attached:", sum(1 for p in ar["posts"] for i in p["images"] if i["ocr"]),
          "of", sum(len(p["images"]) for p in ar["posts"]))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "run"
    if cmd == "run":
        run(int(sys.argv[2]) if len(sys.argv) > 2 else 40)
    elif cmd == "build":
        build()
    elif cmd == "queue":
        p1, p3 = queue()
        print("p1", len(p1), "p3", len(p3))
