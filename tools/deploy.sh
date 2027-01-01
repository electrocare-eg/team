#!/usr/bin/env bash
# بوابة النشر: القفل → الفحوص → الـpush. أي فحص يفشل يوقف العملية.
set -euo pipefail
cd /workspace/team-app

# ---- القفل المشترك: شجرة واحدة، وكيل واحد بيبني في أي لحظة ----
# الوكيل اللي ماسك القفل يدويًا يشغّل: EC_LOCK_HELD=1 bash tools/deploy.sh "..."
LOCK=/workspace/team-app/.deploy.lock
if [ "${EC_LOCK_HELD:-0}" != "1" ]; then
  if ! mkdir "$LOCK" 2>/dev/null; then
    echo "== القفل موجود — بستنى (60 ثانية × 10)"
    ok=0
    for i in $(seq 1 10); do
      sleep 60
      if mkdir "$LOCK" 2>/dev/null; then ok=1; break; fi
      echo "   محاولة $i/10 — لسه مقفول"
    done
    if [ "$ok" != "1" ]; then
      echo "FAIL: القفل مقفول من أكتر من 10 دقايق — مش هكسر القفل. قف وكلّم main."
      exit 9
    fi
  fi
  trap 'rmdir "$LOCK" 2>/dev/null || true' EXIT INT TERM
  echo "== 0/5 القفل متمسك"
fi
echo "== النسخة الحالية في index.html: $(grep -o 'app\.js?v=[0-9]*' index.html | head -1 | grep -o '[0-9]*$' || echo '?')"
echo "== 0/4 seed_check"
python3 tools/check_seed.py
echo "== 1/4 kb_index"
python3 tools/build_kb_extra.py
echo "== 2/4 node --check"
for f in js/*.js; do node --check "$f"; node --check --input-type=module < "$f" || exit 1; done
echo "== 3/4 ui_lint"
python3 tools/ui_lint.py
echo "== 4/4 commit + push"
# الفهرس بيتسمّم أحيانًا وبيخزّن بلوب قديم؛ بنشيل الملفات من الفهرس ونضيفها تاني عشان تتقرا من القرص
git rm -r --cached -q js css index.html sw.js manifest.webmanifest >/dev/null 2>&1 || true
# بنضيف بس الملفات المنشورة + المسارات اللي في الـenv، مش كل شجرة العمل
git add js css index.html sw.js manifest.webmanifest seed 2>/dev/null || true
for p in ${EC_DEPLOY_PATHS:-}; do git add "$p"; done
MSG="${1:-نشر}"
git -c user.email=electrocare35@gmail.com -c user.name="ElectroCare" commit -q -m "$MSG"
GIT_SSH_COMMAND="ssh -i $HOME/.ssh/id_ec_deploy -o StrictHostKeyChecking=no -o UserKnownHostsFile=$HOME/.ssh/known_hosts" git push git@github.com:electrocare-eg/team.git HEAD:main
echo "PUSHED"
