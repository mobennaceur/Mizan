#!/bin/bash
# what the page of the installed copy is doing: the main thread of the busiest WebContent process, every 40 s
for k in $(seq 1 60); do sleep 40
  L=$(ps -axo pid=,pcpu=,comm= | grep "WebContent" | sort -k2 -rn | head -1); P=$(echo "$L" | awk '{print $1}'); C=$(echo "$L" | awk '{print int($2)}'); beat=$(grep -c "beat" /tmp/http.txt)
  echo "=== $(date -u +%T) busiest page process $P at $C%, beats so far $beat, load $(sysctl -n vm.loadavg)"
  if [ -n "$P" ] && [ "$C" -gt 25 ]; then sudo sample "$P" 2 -mayDie -file /tmp/s.txt > /dev/null 2>&1; python3 - <<'PY'
import re
try: t = open('/tmp/s.txt', errors='replace').read()
except OSError: raise SystemExit
i = t.find('Call graph:'); b = t[i:].split('\n')[1:]; out = []; on = False
for l in b:
    if re.search(r'Thread_\w+', l): on = 'main-thread' in l or not out and 'DispatchQueue_1' in l
    if on and l.strip(): out.append(l)
    if l.startswith('Total number'): break
def cnt(l): m = re.search(r'(\d+) ', l); return int(m.group(1)) if m else 0
top = cnt(out[0]) if out else 0; keep = [l for l in out if cnt(l) > top * .3]
for l in keep[-26:]: print('   ', re.sub(r'^[ +!:|]*', '', l)[:170])
PY
  fi
done
