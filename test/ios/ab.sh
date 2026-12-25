#!/bin/bash
# The same phone, one version after the other: ab.sh <App.app> <out> <folder with the older web copy>
set -o pipefail
APP=$1; OUT=$2; OLD=$3; APPID=tn.mizan.oud; mkdir -p "$OUT"
ID=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; ks=[k for k in d if '.iOS-' in k and any('iPhone' in x['name'] for x in d[k])]; k=max(ks,key=lambda k:[int(n) for n in k.split('.iOS-')[1].split('-')]); x=[x for x in d[k] if 'iPhone' in x['name']]; y=[z for z in x if 'Pro' in z['name'] and 'Max' not in z['name']] or x; print(y[0]['udid']); print(k.split('.')[-1], y[0]['name'], file=sys.stderr)")
xcrun simctl boot "$ID" 2>/dev/null || true; xcrun simctl bootstatus "$ID" -b | tail -1; sleep 60
for round in 1 2; do for v in new old; do
  T="$OUT/T-$v.app"; if [ ! -d "$T" ]; then cp -R "$APP" "$T"; P="$T/public"; if [ $v = old ]; then cp -R "$OLD"/. "$P/"; fi; cp test/ios/sound.js test/e2e/fixtures/walk.musicxml "$P/"; perl -pi -e 's#<script src="app.js" defer></script>#<script src="sound.js"></script><script src="app.js" defer></script>#' "$P/index.html"; grep -q sound.js "$P/index.html" || echo "no script in $v"; fi
  xcrun simctl uninstall "$ID" $APPID 2>/dev/null; xcrun simctl install "$ID" "$T"; xcrun simctl privacy "$ID" grant microphone $APPID || true; D="$(xcrun simctl get_app_container "$ID" $APPID data)/Documents"
  for n in 1 2; do xcrun simctl launch "$ID" $APPID > /dev/null; for _ in $(seq 1 200); do grep -q '"done":true' "$D/sound$n.json" 2>/dev/null && break; sleep 1; done
    echo "=== round $round, $v, launch $n"; python3 -c "import json,sys; d=json.load(open(sys.argv[1])); [print('  ', x[0], '|', json.dumps(x[1]), '|', x[2]) for x in d['log']]" "$D/sound$n.json" || echo "nothing was written"
    xcrun simctl terminate "$ID" $APPID || true; sleep 2; done
done; done
echo "=== what the system said about sound"; xcrun simctl spawn "$ID" log show --last 15m --style compact --predicate '(subsystem CONTAINS "coreaudio" OR subsystem CONTAINS "avfaudio" OR category CONTAINS "Audio" OR category == "Media") AND (messageType == error OR messageType == fault)' 2>/dev/null | cut -c1-260 | sort -k5 | uniq -c -f4 | sort -rn | head -30 || true
