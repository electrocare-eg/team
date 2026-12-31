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
# git بيعتمد على وقت التعديل؛ لو الملف اتغيّر بنفس الطول ممكن مايشوفهوش — فبنلمس الملفات الأول
find . -path ./.git -prune -o -type f \( -name '*.js' -o -name '*.json' -o -name '*.html' -o -name '*.css' \) -print0 | xargs -0 touch
git add -A
git -c user.email=electrocare35@gmail.com -c user.name="ElectroCare" commit -q -m "$1"
GIT_SSH_COMMAND="ssh -i $HOME/.ssh/id_ec_deploy -o StrictHostKeyChecking=no -o UserKnownHostsFile=$HOME/.ssh/known_hosts" git push git@github.com:electrocare-eg/team.git HEAD:main
echo "PUSHED"
