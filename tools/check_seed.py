#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بوابة سلامة ملفات seed — بتوقف النشر لو أي ملف JSON تالف.

اتعملت بعد ما seed/archive_full.json اتكتب بأول ١٢٨ كيلوبايت أصفار
وفضل على الحية ٥ كوميتات من غير ما حد ياخد باله.
"""
import json, os, sys

SEED = 'seed'
problems = []
checked = 0

for name in sorted(os.listdir(SEED)):
    if not name.endswith('.json'):
        continue
    path = os.path.join(SEED, name)
    checked += 1
    raw = open(path, 'rb').read()
    if not raw:
        problems.append((name, 'الملف فاضي (٠ بايت)'))
        continue
    lead = len(raw) - len(raw.lstrip(b'\x00'))
    if lead:
        problems.append((name, f'بيبدأ بـ {lead} بايت أصفار'))
    try:
        json.loads(raw.decode('utf-8'))
    except Exception as e:
        problems.append((name, f'JSON تالف: {type(e).__name__} — {str(e)[:70]}'))

if problems:
    print(f'✗ فحص seed فشل — {len(problems)} مشكلة من {checked} ملف:')
    for n, why in problems:
        print(f'   - seed/{n}: {why}')
    sys.exit(1)

print(f'✓ seed سليم — {checked} ملف JSON')
