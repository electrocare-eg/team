#!/usr/bin/env bash
# بوابة النشر: أي فحص يفشل يوقف العملية قبل الـpush
set -euo pipefail
cd /workspace/team-app
echo "== 0/3 kb_index"
python3 tools/build_kb_extra.py
echo "== 1/3 node --check"
for f in js/*.js; do node --check "$f"; node --check --input-type=module < "$f" || exit 1; done
echo "== 2/3 ui_lint"
python3 tools/ui_lint.py
echo "== 3/3 commit + push"
# الفهرس بيتسمّم أحيانًا وبيخزّن بلوب قديم؛ بنشيل الملفات من الفهرس ونضيفها تاني عشان تتقرا من القرص
git rm -r --cached -q js css index.html sw.js manifest.webmanifest >/dev/null 2>&1 || true
git add -A
git -c user.email=electrocare35@gmail.com -c user.name="ElectroCare" commit -q -m "$1"
GIT_SSH_COMMAND="ssh -i $HOME/.ssh/id_ec_deploy -o StrictHostKeyChecking=no -o UserKnownHostsFile=$HOME/.ssh/known_hosts" git push git@github.com:electrocare-eg/team.git HEAD:main
echo "PUSHED"
