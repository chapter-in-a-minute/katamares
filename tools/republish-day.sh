#!/usr/bin/env bash
# إعادة نشر يوم واحد من غير ما تلمس أي يوم تاني.
# الاستخدام: tools/republish-day.sh <YYYY-MM-DD> <ملف JSON> [--dry-run]
# بيعمل: تحقّق من الشجرة · فحص الملف (prepublish + البوابات التلاتة) · يقارن باللايف
#        · يكتب اليوم لوحده · يزوّد الستامب · كوميت للملفين دول بس · دفع sha صريح · تأكيد md5 لايف
set -euo pipefail
DAY="${1:?اليوم مطلوب}"; SRC="${2:?الملف مطلوب}"; MODE="${3:-}"
DRY=0; NOPUSH=0
for a in "$MODE" "${4:-}"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --no-push) NOPUSH=1 ;;
    "") ;;
    *) die "خيار غير معروف: $a" ;;
  esac
done
[ "$NOPUSH" = "1" ] && [ "$DRY" = "1" ] && die "--dry-run و--no-push مع بعض مالهمش معنى"
cd "$(dirname "$0")/.."
REPO_URL="${REPO_URL:-https://github.com/chapter-in-a-minute/katamares.git}"   # قابل للتغيير للاختبار المحلي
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
# ١ يناير ٢٠٢٧: الشكل الجديد مالوش q/fa — بنشترطهم بس لو العنصر فيه q
_req=[k for k in ('slot','ref','name','v') if not all(str(x.get(k) or '').strip() for x in its)]
if any(x.get('q') for x in its):
    # ١ يناير ٢٠٢٧ : بند القصة (isStory) مش اقتباس أبوي — مستثنى من شرط q/fa
    _req += [k for k in ('q','fa') if not all(str(x.get(k) or '').strip() for x in its if not x.get('isStory'))]
_miss=_req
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
[ "$SRC" -ef "data/sermons/$DAY.json" ] && die "الملف المصدر هو نفسه ملف اليوم — مرّره من مسار تاني (مثلاً /downloads/$DAY.json)"
cp "$SRC" "data/sermons/$DAY.json"
if [ "$DRY" = "1" ]; then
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

# ٤) زوّد الستامب — الصيغة الحقيقية في الريبو: katamares-YYYYMMDD-HHMM (مش kat-metabuild-N)
stamp_old(){ grep -oE "katamares-[0-9]{8}-[0-9]{4}" sw.js | head -1; }
OLD=$(stamp_old)
[ -n "$OLD" ] || die "مفيش ستامب katamares-YYYYMMDD-HHMM في sw.js"
grep -qF "$OLD" index.html || die "الستامب $OLD مش موجود في index.html — الملفين لازم يمشوا مع بعض"
# الستامب لازم يتقدّم دايمًا: لو ساعة الجهاز ورا آخر بيلد منشور، نكمّل من الستامب القديم + دقيقة
_OLD_D=${OLD#katamares-}; _OLD_D=${_OLD_D%%-*}; _OLD_T=${OLD##*-}
_NEXT="katamares-$(date -d "${_OLD_D:0:4}-${_OLD_D:4:2}-${_OLD_D:6:2} ${_OLD_T:0:2}:${_OLD_T:2:2} +1 minute" +%Y%m%d-%H%M)"
NEW=$(date +"katamares-%Y%m%d-%H%M")
[[ "$NEW" > "$_NEXT" ]] || NEW="$_NEXT"
if [ "$DRY" = "1" ]; then
  say "  الستامب (لو نُشر): $OLD → $NEW"
else
  # ١ يناير ٢٠٢٧ (بإذن الأب): app.js كان بيتساب على استامب قديم، فـrd-build-heal كان
  # بيقارن data-rd (جديد) بـdataset.rdJs (قديم) ويمسح كاش التطبيق ويعمل reload كل فتحة.
  sed -i "s/$OLD/$NEW/g" sw.js index.html app.js
  [ "$(stamp_old)" = "$NEW" ] || die "الستامب في sw.js ماتغيّرش"
  grep -qF "$NEW" index.html || die "الستامب في index.html ماتغيّرش"
  grep -qF "$NEW" app.js || die "الستامب في app.js ماتغيّرش"
  say "  الستامب: $OLD → $NEW"
fi

# ٥) كوميت للملفات دي بس
git add "data/sermons/$DAY.json" sw.js index.html app.js
git -c user.name="katamares-bot" -c user.email="bot@local" commit -q -m "$NEW: إعادة نشر $DAY فقط" -- "data/sermons/$DAY.json" sw.js index.html app.js
SHA=$(git rev-parse HEAD)
say "  الكوميت: $SHA"
git diff --stat HEAD~1 HEAD | sed 's/^/    /'

# ٦) دفع sha صريح (التوكن بيتقرأ هنا بس، عشان dry-run و--no-push يشتغلوا من غير توكن)
if [ "$NOPUSH" = "1" ]; then
  say "  --no-push: الكوميت $SHA محلي، مفيش دفع ولا تأكيد لايف."
  exit 0
fi
case "$REPO_URL" in
  https://github.com/*)
    TOKEN=$(cat ~/.vault/github-chapter-in-a-minute-f7e5db/password 2>/dev/null) || die "مفيش توكن جيت هاب في ~/.vault"
    [ -n "$TOKEN" ] || die "التوكن فاضي"
    PUSH_URL="https://x-access-token:$TOKEN@${REPO_URL#https://}" ;;
  *) PUSH_URL="$REPO_URL" ;;
esac
git push "$PUSH_URL" "$SHA":main >/tmp/rp-push.txt 2>&1 || { tail -5 /tmp/rp-push.txt; die "الدفع فشل — الكوميت $SHA لسه محلي"; }
say "  اتدفع ✅"

# ٧) تأكيد اللايف
WANT=$(md5sum "$SRC" | cut -d' ' -f1)
for i in $(seq 1 10); do
  GOT=$(curl -s "https://chapter-in-a-minute.github.io/katamares/data/sermons/$DAY.json?cb=$RANDOM" | md5sum | cut -d' ' -f1)
  [ "$GOT" = "$WANT" ] && { say "  اللايف مطابق · md5 $WANT"; exit 0; }
  sleep 10
done
die "اللايف لسه مش مطابق — المتوقع $WANT"
