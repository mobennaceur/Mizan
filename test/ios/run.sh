#!/bin/bash
# Installs a test copy of the app on a simulated iPhone, lets it try itself, and takes a picture of every screen.
#   test/ios/run.sh build/sim/Build/Products/Debug-iphonesimulator/App.app build
set -eo pipefail
APP=$1; OUT=$2; APPID=tn.mizan.oud; rm -rf "$OUT/Test.app" "$OUT/shots"; mkdir -p "$OUT/shots"; cp -R "$APP" "$OUT/Test.app"; P="$OUT/Test.app/public"
cp test/ios/selfcheck.js test/e2e/ear.js "$P/"; cp -R test/e2e/fixtures "$P/fixtures"; cp test/fixtures/doubts.png "$P/fixtures/"; node test/e2e/mkring.ts "$P/fixtures/ring.wav" '{"dead": 5300, "faint": "G3", "drop": 12}' > /dev/null # an oud with two known faults
perl -pi -e 's#<script src="app.js" defer></script>#<script src="ear.js"></script><script src="selfcheck.js"></script><script src="app.js" defer></script>#' "$P/index.html"; grep -q selfcheck.js "$P/index.html"
ID=${SIM_ID:-$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; ks=[k for k in d if '.iOS-' in k and any('iPhone' in x['name'] for x in d[k])]; k=max(ks,key=lambda k:[int(n) for n in k.split('.iOS-')[1].split('-')]); x=[x for x in d[k] if 'iPhone' in x['name']]; y=[z for z in x if 'Pro' in z['name'] and 'Max' not in z['name']] or x; print(y[0]['udid']); print(k.split('.')[-1], y[0]['name'], file=sys.stderr)")}
xcrun simctl boot "$ID" 2>/dev/null || true; xcrun simctl bootstatus "$ID" -b | tail -1
sleep 60 # a phone that was only just made is busy with itself
# The sound of a simulated phone goes through the machine's own, which on a rented Mac now and then stands still. When Mizan says that it is silent, a small program without Mizan asks for sound at that moment.
xcrun -sdk iphonesimulator swiftc -O -target "$(uname -m)-apple-ios17.0-simulator" test/ios/sound.swift -o "$OUT/sound" || echo "the control of the sound could not be built"
control() { [ -x "$OUT/sound" ] || return 0; local a; a=$(perl -e 'alarm 25; exec @ARGV' xcrun simctl spawn "$ID" "$OUT/sound" 2>/dev/null | tail -1 || true); echo "$(date +%T) $1: the phone's own sound is ${a:-dead: no answer in 25 s}" | tee -a "$OUT/sound.txt"; }
rm -f "$OUT/sound.txt"; control "before Mizan"
try() {
xcrun simctl install "$ID" "$OUT/Test.app"; xcrun simctl privacy "$ID" grant microphone $APPID || true
D="$(xcrun simctl get_app_container "$ID" $APPID data)/Documents"
look() { # look <seconds> <last word>: a picture each time the app names another screen
  local last="" n=0 now q=0 k; for _ in $(seq 1 "$1"); do k=$( (grep -o 'silent\|0 clicks' "$D/selfcheck.json" 2>/dev/null || true) | wc -l); if [ "$k" -gt "$q" ]; then q=$k; control "after Mizan was silent"; fi; now=$(cat "$D/now.txt" 2>/dev/null || true); if [ -n "$now" ] && [ "$now" != "$last" ]; then last=$now; [ "$now" = "$2" ] && return 0; n=$((n + 1)); sleep 1; xcrun simctl io "$ID" screenshot "$OUT/shots/$(printf %02d $n)-$now.png" >/dev/null 2>&1 || true; fi; sleep 1; done; echo "the app did not get to '$2' in $1 s"; xcrun simctl io "$ID" screenshot "$OUT/shots/stuck.png" >/dev/null 2>&1 || true; }
xcrun simctl launch "$ID" $APPID; look 1500 done; cp "$D/selfcheck.json" "$OUT/selfcheck1.json" || true
xcrun simctl terminate "$ID" $APPID || true; sleep 2; rm -f "$D/now.txt" "$D/selfcheck.json"; xcrun simctl launch "$ID" $APPID; look 60 finished; cp "$D/selfcheck.json" "$OUT/selfcheck2.json" || true
}
try
if grep -q ' dead' "$OUT/sound.txt" 2>/dev/null; then # not Mizan: the machine's sound and the phone are started anew, and everything is tried once more
  echo "The sound of the machine stood still:"; cat "$OUT/sound.txt"; node test/ios/report.mjs "$OUT/selfcheck1.json" "$OUT/selfcheck2.json" > "$OUT/first-try.txt" || true; grep FAIL "$OUT/first-try.txt" || true
  xcrun simctl uninstall "$ID" $APPID || true; xcrun simctl shutdown "$ID" || true; sudo killall coreaudiod || true; sleep 10; xcrun simctl boot "$ID" || true; xcrun simctl bootstatus "$ID" -b | tail -1; sleep 60; rm -rf "$OUT/shots" "$OUT/sound.txt"; mkdir -p "$OUT/shots"; control "before the second trial"; try
fi
[ ! -s "$OUT/sound.txt" ] || cat "$OUT/sound.txt"
node test/ios/report.mjs "$OUT/selfcheck1.json" "$OUT/selfcheck2.json"
