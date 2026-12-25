#!/bin/bash
# Opens the published page in Safari on a simulated iPhone, puts it on the Home Screen as the page itself says, and works it from its icon.
# Then reads the steps against the phone's menus in other languages.
#   test/ios/safari/run.sh build [fr ar]
set -eo pipefail
OUT=$1; shift; mkdir -p "$OUT/safari"
ID=${SIM_ID:-$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; ks=[k for k in d if '.iOS-' in k and any('iPhone' in x['name'] for x in d[k])]; k=max(ks,key=lambda k:[int(n) for n in k.split('.iOS-')[1].split('-')]); x=[x for x in d[k] if 'iPhone' in x['name']]; y=[z for z in x if 'Pro' in z['name'] and 'Max' not in z['name']] or x; print(y[0]['udid']); print(k.split('.')[-1], y[0]['name'], file=sys.stderr)")}
xcrun simctl boot "$ID" 2>/dev/null || true; xcrun simctl bootstatus "$ID" -b | tail -1; rc=0
one() { # one <name> <test>
  local k r; for k in 1 2; do # a busy machine does not always get the test started: it is then asked for once more
    rm -rf "$OUT/$1.xcresult"; r=0
    TEST_RUNNER_TAG=$1 TEST_RUNNER_PAGE=${PAGE:-https://mobennaceur.github.io/Mizan/} xcodebuild test -project test/ios/safari/Safari.xcodeproj -scheme Safari -destination "id=$ID" -derivedDataPath "$OUT/saf" -resultBundlePath "$OUT/$1.xcresult" -only-testing:"SafariTests/Install/$2" CODE_SIGN_IDENTITY=- > "$OUT/safari/$1.log" 2>&1 || r=$?
    grep -qE "Test Case.*(passed|failed)" "$OUT/safari/$1.log" && break; echo "$1: the test did not start"; grep -iE "error|timed out|failed" "$OUT/safari/$1.log" | tail -4 | cut -c1-300 || true
  done; [ "$r" = 0 ] || rc=$r
  grep -E "error: |^MIZAN|Test Case.*(passed|failed)" "$OUT/safari/$1.log" | sed -E 's#^/[^ ]*/##' || true
  mkdir -p "$OUT/x"; xcrun xcresulttool export attachments --path "$OUT/$1.xcresult" --output-path "$OUT/x" > /dev/null || true
  python3 - "$OUT/x" "$OUT/safari" "$1" <<'PY'
import json, os, re, sys
d, to, tag = sys.argv[1:]; m = os.path.join(d, 'manifest.json')
for t in json.load(open(m)) if os.path.exists(m) else []:
    for a in t.get('attachments', []):
        f = os.path.join(d, a['exportedFileName']); n = re.sub(r'_\d+_[0-9A-F-]{36}(?=\.)', '', a.get('suggestedHumanReadableName') or '')
        if re.match(r'\d\d-.*\.png$', n) and os.path.exists(f): os.replace(f, os.path.join(to, tag + '-' + n))
PY
  rm -rf "$OUT/x"
}
[ -n "$ONLY" ] && { one leave "$ONLY"; ls "$OUT/safari"; exit $rc; }
one main testInstall
for L in "$@"; do # the same phone in another language
  xcrun simctl spawn "$ID" defaults write -g AppleLanguages -array "$L"; xcrun simctl spawn "$ID" defaults write -g AppleLocale -string "$([ "$L" = ar ] && echo ar_TN || echo "${L}_FR")"; xcrun simctl shutdown "$ID"; xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b | tail -1; one "$L" testWords
done
ls "$OUT/safari"; exit $rc
