#!/usr/bin/env bash
# publish.sh — النشر الوحيد المسموح. بيجبر المانيفست والبوابات قبل أي كوميت.
# الاستخدام:
#   tools/publish.sh --msg "نص الكوميت" --paths "a.json b.json" [--app chapter --scope /chapter/] [--dry-run]
# خطواته: ١) تحقق من الشجرة  ٢) rehash/manifest إجباري لو التطبيق بيقرا المانيفست
#         ٣) البوابات (لو موجودة)  ٤) staging بالـhash-object  ٥) write-tree/commit-tree/push
#         ٦) تحقق من raw بالبايت
set -euo pipefail
APP="."; SCOPE="/"; MSG=""; PATHS=""; DRY=0; SKIP_GATES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --app) APP="$2"; shift 2;;
    --scope) SCOPE="$2"; shift 2;;
    --msg) MSG="$2"; shift 2;;
    --paths) PATHS="$2"; shift 2;;
    --dry-run) DRY=1; shift;;
    --skip-gates) SKIP_GATES=1; shift;;
    *) echo "خيار غير معروف: $1" >&2; exit 2;;
  esac
done
[ -n "$MSG" ] || { echo "لازم --msg" >&2; exit 2; }
[ -n "$PATHS" ] || { echo "لازم --paths" >&2; exit 2; }
[ -d .git ] || { echo "مش جوه ريبو" >&2; exit 2; }
rm -f .git/index.lock

echo "== ١) الشجرة"
git rev-parse --verify HEAD >/dev/null

echo "== ٢) المانيفست الإجباري"
MANIFEST_DONE=0
if [ -f "$APP/sw.js" ] && grep -q 'revision-manifest' "$APP/sw.js"; then
  if [ -f tools/mkrev.mjs ]; then
    node tools/mkrev.mjs "$APP" "$SCOPE"
    MANIFEST_DONE=1
  else
    echo "!! $APP/sw.js بيقرا المانيفست ومفيش tools/mkrev.mjs — وقفت" >&2; exit 3
  fi
elif echo "$PATHS" | grep -q 'chapter/data/bundle'; then
  if [ -f tools/rehash-manifest.mjs ]; then
    node tools/rehash-manifest.mjs
    MANIFEST_DONE=1
  fi
fi
[ "$MANIFEST_DONE" = 1 ] && echo "   المانيفست اتحدّث" || echo "   التطبيق مش بيقرا مانيفست — مفيش خطوة"

# ١ يناير ٢٠٢٧: بوابة gate.mjs كانت مش مربوطة بالنشر — «الباب مقفول» و«النشر مرفوض»
# كانوا بيطبعوا والنشر بيكمل. دلوقتي كود خروجها بيوقف النشر فعلًا.
if [ "$SKIP_GATES" = 0 ] && [ -f tools/gate.mjs ]; then
  echo "== ٣أ) بوابة gate"
  if ! node tools/gate.mjs | tail -2; then
    echo "!! بوابة gate فشلت — مفيش نشر" >&2; exit 8
  fi
fi
if [ "$SKIP_GATES" = 0 ] && [ -f tools/check-day-files.mjs ]; then
  echo "== ٣) البوابات"
  node tools/check-day-files.mjs | tail -1
  [ -f tools/check-ref-sanity.mjs ] && node tools/check-ref-sanity.mjs | tail -1
  [ -f tools/check-verse-counts.mjs ] && node tools/check-verse-counts.mjs | grep -o '"violations": [0-9]*' | head -1
fi

# بوابة where — إلزامية، مبتتخطّاش بـ--skip-gates
SERMONS=$(echo $PATHS | tr ' ' '\n' | grep -E '^data/sermons/.+\.json$' | grep -v 'index.json' || true)
if [ -n "$SERMONS" ]; then
  echo "== ٣ب) بوابة where"
  node tools/check-where.mjs $SERMONS || { echo "!! بوابة where رفضت — مفيش نشر" >&2; exit 5; }
fi

echo "== ٤) staging"
FILES=""
for p in $PATHS; do
  if [ -d "$p" ]; then FILES="$FILES $(find "$p" -type f -not -path '*/.git/*')"; else FILES="$FILES $p"; fi
done
for f in $FILES; do
  [ -f "$f" ] || { echo "!! مش موجود: $f" >&2; exit 4; }
  b=$(git hash-object -w "$f")
  mode=100644; [ -x "$f" ] && mode=100755
  git update-index --cacheinfo "$mode","$b","$f"
done
echo "   $(git diff --cached --name-only | wc -l) ملف مستاج"

if [ "$DRY" = 1 ]; then
  git diff --cached --stat | tail -3
  echo "dry-run — مفيش كوميت ولا دفع"; exit 0
fi

echo "== ٥) الكوميت والدفع"
TREE=$(git write-tree)
C=$(git commit-tree "$TREE" -p HEAD -m "$MSG")
git update-ref HEAD "$C"
GIT_ASKPASS=/tmp/pub/askpass.sh GIT_TERMINAL_PROMPT=0 git push -q origin HEAD
echo "   commit $C"

echo "== ٦) تحقق من raw"
REPO=$(git config --get remote.origin.url | sed -E 's#.*github.com[:/]([^/]+/[^/.]+)(\.git)?#\1#')
for f in $(echo $PATHS | tr ' ' '\n' | grep -v '^$'); do
  [ -d "$f" ] && continue
  got=$(curl -s "https://raw.githubusercontent.com/$REPO/$C/$f" | wc -c)
  want=$(wc -c <"$f")
  [ "$got" = "$want" ] && echo "   ✅ $f $got" || { echo "   ❌ $f raw=$got local=$want" >&2; exit 5; }
done
echo "خلص: $C"
