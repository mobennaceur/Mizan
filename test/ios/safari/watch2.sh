#!/bin/bash
# from outside: is the page of the installed copy alive, what does the screen show, and what holds each process when the page says nothing for ten seconds
O=$1; mkdir -p "$O"; ID=$(xcrun simctl list devices booted | grep -oE "[0-9A-F-]{36}" | head -1); last=-1; lt=$(date +%s); shot=0; ns=0; np=0; warm=0; : > "$O/procs.txt"
procs() { ps -axo pid=,stat=,pcpu=,comm= | grep -E "WebKit.(WebContent|GPU|Networking)|/Web.app/|SafariViewService|PasswordsUI|AuthenticationServicesAgent|AutoFill" | sed -E 's#/[^ ]*/([^/]+)$#\1#'; }
main() { python3 - "$1" "$2" <<'PY'
import re, sys
try: t = open(sys.argv[1], errors='replace').read()
except OSError: raise SystemExit
i = t.find('Call graph:'); b = t[i:].split('\n')[1:]; out = []; on = False
for l in b:
    if re.search(r'Thread_\w+', l): on = 'main-thread' in l or (not out and 'DispatchQueue_1' in l)
    if on and l.strip(): out.append(l)
    if l.startswith('Total number'): break
n = lambda l: int((re.search(r'(\d+) ', l) or [0, 0])[1]); top = n(out[0]) if out else 0
with open(sys.argv[2], 'a') as f:
    for l in [x for x in out if n(x) > top * .3][-45:]: f.write('   ' + re.sub(r'^[ +!:|]*', '', l)[:190] + '\n')
PY
}
for k in $(seq 1 900); do sleep 2; t=$(date +%s); n=$(grep -c "beat" /tmp/http.txt); [ "$n" != "$last" ] && { last=$n; lt=$t; }; q=$((t-lt))
  grep -q "standalone%20true" /tmp/http.txt || continue
  if [ $((t-shot)) -ge 9 ] && [ $ns -lt 70 ]; then shot=$t; ns=$((ns+1)); xcrun simctl io "$ID" screenshot --type=jpeg "$O/s-$(date -u +%H%M%S).jpg" > /dev/null 2>&1 & fi
  [ $((k%5)) = 0 ] && { echo "=== $(date -u +%T) beats $n quiet $q load $(sysctl -n vm.loadavg)"; procs; } >> "$O/procs.txt"
  if [ $warm = 0 ]; then warm=1; P=$(procs | grep WebContent | tail -1 | awk '{print $1}'); (sample "$P" 1 -mayDie -file "$O/warm.raw" > /dev/null 2>&1) & fi
  if [ $q -ge 10 ] && [ $np -lt 6 ]; then np=$((np+1)); echo "### $(date -u +%T) nothing from the page for $q s" >> "$O/stacks.txt"; procs >> "$O/stacks.txt"
    for P in $(procs | grep -E "WebContent|Web$" | awk '{print $1}'); do echo "--- $P $(ps -o stat=,pcpu=,comm= -p $P | sed -E 's#/[^ ]*/##')" >> "$O/stacks.txt"; perl -e 'alarm 150; exec @ARGV' sample "$P" 1 -mayDie -file "$O/x.raw" > /dev/null 2>&1; main "$O/x.raw" "$O/stacks.txt"; rm -f "$O/x.raw"; done; fi
done
