#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""نشر آمن على شجرة مشتركة — نطاق أرقام نسخ محجوز + بناء الكوميت من شجرة الريموت.

قواعد (قرار المين ٣١ ديسمبر ٢٠٢٦):
  - النطاق المحجوز لهذا الوكيل: ٣٠٠–٣٩٩. لو رقم الريموت بره النطاق، ابدأ من ٣٠٠.
  - القفل: .deploy.lock — استنى لحد ١٠ محاولات × ٦٠ ثانية، ومتكسرهوش.
  - البناء من شجرة origin/main نفسها (git plumbing) — مفيش كتابة في الشجرة المشتركة،
    فمستحيل يحصل تعارض مع وكيل تاني بيرفع في نفس اللحظة.
  - بعد الرفع: لازم index.html على الريموت يبقى فيه رقمي. لو فيه رقم تاني، حد سبقني —
    أعيد البناء على الأساس الجديد بدل ما أزاحم.

الاستخدام:
  python3 tools/deploy_300_399.py "رسالة الكوميت" [ملفات إضافية من الشجرة الحالية...]
"""
import os
import re
import subprocess
import sys
import time

LO, HI = 300, 399
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(REPO, '.deploy.lock')


def run(cmd, **kw):
    return subprocess.run(cmd, cwd=REPO, capture_output=True, text=True, **kw)


def git(*args, input=None):
    p = subprocess.run(['git', *args], cwd=REPO, capture_output=True, text=input.encode() if input else None)
    if p.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {p.stderr.decode()[:300]}")
    return p.stdout.decode()


def take_lock():
    for attempt in range(1, 11):
        try:
            os.mkdir(LOCK)
            print(f'🔒 القفل اتاخد (محاولة {attempt})')
            return True
        except FileExistsError:
            print(f'⏳ القفل مقفول — استنى ٦٠ ثانية ({attempt}/10)')
            time.sleep(60)
    print('✗ القفل فضل مقفول ١٠ دقايق — وقفت من غير ما أكسره')
    return False


def release_lock():
    try:
        os.rmdir(LOCK)
        print('🔓 القفل اتحرر')
    except FileNotFoundError:
        pass


def remote_version():
    raw = git('show', 'origin/main:index.html')
    m = re.search(r'\?v=(\d+)', raw)
    return int(m.group(1)) if m else None


def next_version(cur):
    if cur is None:
        return LO
    if LO <= cur < HI:
        return cur + 1
    return LO


def build_and_push(version, message, extra_files):
    base = git('rev-parse', 'origin/main').strip()
    files = git('ls-tree', '-r', '--name-only', base).split('\n')
    targets = [f for f in files if f == 'index.html' or (f.startswith('js/') and f.endswith('.js')) or f == 'sw.js']

    idx = '/tmp/deploy_idx_%d' % version
    env = {**os.environ, 'GIT_INDEX_FILE': idx}
    if os.path.exists(idx):
        os.remove(idx)
    subprocess.run(['git', 'read-tree', base], cwd=REPO, check=True, env=env)

    changed = 0
    for f in targets:
        blob = subprocess.run(['git', 'show', f'{base}:{f}'], cwd=REPO, capture_output=True).stdout
        if not blob:
            continue
        txt = blob.decode('utf-8')
        new = re.sub(r'\?v=\d+', f'?v={version}', txt)
        if f == 'sw.js':
            new = re.sub(r'ec-team-v\d+', f'ec-team-v{version}', new)
        if new != txt:
            h = subprocess.run(['git', 'hash-object', '-w', '--stdin'], cwd=REPO,
                               input=new.encode(), capture_output=True).stdout.decode().strip()
            subprocess.run(['git', 'update-index', '--add', '--cacheinfo', f'100644,{h},{f}'],
                           cwd=REPO, check=True, env=env)
            changed += 1

    for f in extra_files:
        path = os.path.join(REPO, f)
        if not os.path.exists(path):
            print(f'   ⚠️ ملف مش موجود: {f}')
            continue
        data = open(path, 'rb').read()
        h = subprocess.run(['git', 'hash-object', '-w', '--stdin'], cwd=REPO,
                           input=data, capture_output=True).stdout.decode().strip()
        mode = '100755' if os.access(path, os.X_OK) else '100644'
        subprocess.run(['git', 'update-index', '--add', '--cacheinfo', f'{mode},{h},{f}'],
                       cwd=REPO, check=True, env=env)
        changed += 1

    tree = subprocess.run(['git', 'write-tree'], cwd=REPO, capture_output=True, text=True, env=env).stdout.strip()
    commit = git('-c', 'user.email=electrocare35@gmail.com', '-c', 'user.name=ElectroCare',
                 'commit-tree', tree, '-p', base, '-m', message).strip()
    print(f'   كوميت {commit[:8]} · {changed} ملف على v{version}')
    git('push', '-q', 'origin', f'{commit}:main')
    return commit


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    message = sys.argv[1]
    extra = sys.argv[2:]

    if not take_lock():
        return 2
    try:
        # فحص seed قبل أي رفع
        chk = subprocess.run(['python3', 'tools/check_seed.py'], cwd=REPO, capture_output=True, text=True)
        print(chk.stdout.strip())
        if chk.returncode != 0:
            print('✗ فحص seed فشل — مفيش رفع')
            return 3

        git('fetch', '-q', 'origin')
        for attempt in range(1, 4):
            cur = remote_version()
            v = next_version(cur)
            print(f'📦 رقم الريموت: {cur} → هرفع v{v}')
            commit = build_and_push(v, message, extra)
            time.sleep(3)
            git('fetch', '-q', 'origin')
            got = remote_version()
            head = git('ls-remote', 'origin', 'main').split()[0]
            if got == v and head.startswith(commit[:8]):
                print(f'✓ الرفع اتأكد: v{v} على الريموت ({head[:8]})')
                return 0
            print(f'⚠️ الريموت دلوقتي v{got} ({head[:8]}) — حد سبقني، هعيد البناء (محاولة {attempt}/3)')
        print('✗ مقدرتش أرفع رقمي بعد ٣ محاولات')
        return 4
    finally:
        release_lock()


if __name__ == '__main__':
    sys.exit(main())
