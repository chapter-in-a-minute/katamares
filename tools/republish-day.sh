#!/usr/bin/env bash
# إعادة نشر يوم واحد من غير ما تلمس أي يوم تاني.
# الاستخدام: tools/republish-day.sh <YYYY-MM-DD> <ملف JSON> [--dry-run]
# بيعمل: تحقّق من الشجرة · فحص الملف (prepublish + البوابات التلاتة) · يقارن باللايف
#        · يكتب اليوم لوحده · يزوّد الستامب · كوميت للملفين دول بس · دفع sha صريح · تأكيد md5 لايف
set -euo pipefail
DAY="${1:?اليوم مطلوب}"; SRC="${2:?الملف مطلوب}"; MODE="${3:-}"
cd "$(dirname "$0")/.."
REPO_URL="https://github.com/chapter-in-a-minute/katamares.git"
gate_batch(){
  # بوابة رابعة اختيارية: check-batch.py المعتمد (مقفولة لحد ما يوصل الملف المعتمد)
  if [ "${GATE_CHECK_BATCH:-0}" = "1" ] && [ -f tools/check-batch.py ]; then
    python3 tools/check-batch.py "$DAY" >/tmp/rp-g4.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g4.txt; die "check-batch فشل"; }
    say "  check-batch: $(tail -1 /tmp/rp-g4.txt)"
  fi
}

say(){ printf '%s\n' "$*"; }
die(){ printf 'وقفت: %s\n' "$*" >&2; exit 1; }

[[ "$DAY" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || die "صيغة اليوم غلط: $DAY"
[ -f "$SRC" ] || die "الملف مش موجود: $SRC"
[ -z "$(git status --porcelain)" ] || die "الشجرة فيها تغييرات، نضّفها الأول"
TOKEN=$(cat ~/.vault/github-chapter-in-a-minute-f7e5db/password)
REMOTE=$(git ls-remote "$REPO_URL" refs/heads/main | cut -f1)
[ "$REMOTE" = "$(git rev-parse HEAD)" ] || die "HEAD مش على main اللايف — اعمل pull الأول"

# ١) الملف نفسه: التاريخ والعناصر والعناوين
python3 - "$SRC" "$DAY" <<'PY'
import json,sys,collections
p,day=sys.argv[1],sys.argv[2]
d=json.load(open(p,encoding='utf-8'))
assert d.get('date')==day, 'التاريخ في الملف %r مش %r'%(d.get('date'),day)
# ٢٦ ديسمبر ٢٠٢٦: الصيغة الحالية q/fa/where (٧ عظات × ٧ عناصر = ٤٩)، مش support/quote القديمة.
its=[x for s in d['sel']['sermons'] for x in s.get('items',[])]
t=[x.get('name') for x in its]
qs=[x.get('q','') for x in its if x.get('q')]
print('  عظات %d · عناصر %d · اقتباسات مختلفة %d · عناوين %d'%(len(d['sel']['sermons']),len(its),len(set(qs)),len([x for x in t if x])))
assert len(its)>=49, 'عناصر أقل من ٤٩'
assert len([x for x in t if x])==len(its), 'فيه عناصر بلا عنوان'
assert len(set(qs))==len(qs), 'اقتباسات مكررة'
_miss=[k for k in ('slot','ref','name','v','q','fa') if not all(str(x.get(k) or '').strip() for x in its)]
assert not _miss, 'حقول ناقصة في العناصر: %s'%_miss
PY

# ٢) prepublish على نسخة مؤقتة (بيقرأ من data/sermons)
if [ -f /downloads/prepublish.py ]; then
  TMP="data/sermons/.rp-$DAY.json"; cp "$SRC" "$TMP"
  python3 /downloads/prepublish.py ".rp-$DAY" >/tmp/rp-prepublish.txt 2>&1 || { cat /tmp/rp-prepublish.txt; rm -f "$TMP"; die "prepublish فشل"; }
  tail -1 /tmp/rp-prepublish.txt; rm -f "$TMP"
else
  say "  prepublish: مش موجود — اتخطّى (البوابات التلاتة شغالة)"
fi

# ٣) البوابات على الملف المرشّح
cp "$SRC" "data/sermons/$DAY.json"
if [ "$MODE" = "--dry-run" ]; then
  node tools/check-day-files.mjs  >/tmp/rp-g1.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g1.txt; die "فاحص الملفات فشل"; }
  node tools/check-ref-sanity.mjs >/tmp/rp-g2.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g2.txt; die "ref-sanity فشل"; }
  node tools/check-verse-counts.mjs >/tmp/rp-g3.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g3.txt; die "verse-counts فشل"; }
  gate_batch
  say "  البوابات: $(tail -1 /tmp/rp-g1.txt) · $(tail -1 /tmp/rp-g2.txt) · $(grep -o '\"violations\": [0-9]*' /tmp/rp-g3.txt)"
  say "  الفرق عن اللايف:"; git --no-pager diff --stat -- "data/sermons/$DAY.json" | sed 's/^/    /'
  git checkout -- "data/sermons/$DAY.json"
  say "dry-run خلص — مفيش كوميت ولا دفع."
  exit 0
fi
node tools/check-day-files.mjs  >/tmp/rp-g1.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g1.txt; die "فاحص الملفات فشل"; }
node tools/check-ref-sanity.mjs >/tmp/rp-g2.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g2.txt; die "ref-sanity فشل"; }
node tools/check-verse-counts.mjs >/tmp/rp-g3.txt 2>&1 || { git checkout -- "data/sermons/$DAY.json"; tail -20 /tmp/rp-g3.txt; die "verse-counts فشل"; }
gate_batch
say "  البوابات عدّت ✅"

# ٤) زوّد الستامب
OLD=$(grep -o "kat-metabuild-[0-9]*" sw.js | head -1); NUM=${OLD##*-}; NEW="kat-metabuild-$((NUM+1))"
sed -i "s/$OLD/$NEW/g" sw.js index.html
say "  الستامب: $OLD → $NEW"

# ٥) كوميت للملفات دي بس
git add "data/sermons/$DAY.json" sw.js index.html
git -c user.name="katamares-bot" -c user.email="bot@local" commit -q -m "$NEW: إعادة نشر $DAY فقط" -- "data/sermons/$DAY.json" sw.js index.html
SHA=$(git rev-parse HEAD)
say "  الكوميت: $SHA"
git diff --stat HEAD~1 HEAD | sed 's/^/    /'

# ٦) دفع sha صريح
git push "https://x-access-token:$TOKEN@github.com/chapter-in-a-minute/katamares.git" "$SHA":main >/tmp/rp-push.txt 2>&1 || { tail -5 /tmp/rp-push.txt; die "الدفع فشل — الكوميت $SHA لسه محلي"; }
say "  اتدفع ✅"

# ٧) تأكيد اللايف
WANT=$(md5sum "$SRC" | cut -d' ' -f1)
for i in $(seq 1 10); do
  GOT=$(curl -s "https://chapter-in-a-minute.github.io/katamares/data/sermons/$DAY.json?cb=$RANDOM" | md5sum | cut -d' ' -f1)
  [ "$GOT" = "$WANT" ] && { say "  اللايف مطابق · md5 $WANT"; exit 0; }
  sleep 10
done
die "اللايف لسه مش مطابق — المتوقع $WANT"
