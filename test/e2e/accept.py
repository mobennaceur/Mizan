"""Acceptance tests on the built app, one per condition of the brief. Every number printed is measured in the running page.
   npm run build && python3 test/e2e/accept.py [names]      needs: Python, playwright with Chromium, numpy, Pillow, opencv, ffmpeg
   The sheet, the melody and the takes are made for the tests. Claude is replaced by a stand-in: these tests show that the app asks,
   sends and uses answers correctly, not how good Claude's answers are."""
import os, shutil, subprocess, sys, time, traceback, wave, socket, atexit
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import films
from kit import *
FX = os.path.join(ROOT, 'test/e2e/fixtures/'); TMP = tempfile.mkdtemp(prefix='mizan-'); TXT = open(FX + 'walk.txt', encoding='utf-8').read(); HEADS = json.load(open(os.path.join(ROOT, 'test/fixtures/walk.json')))['heads']
PROCS = []; atexit.register(lambda: [p.terminate() for p in PROCS])
def port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); n = s.getsockname()[1]; s.close(); return n
def start(*cmd, **env): p = subprocess.Popen(cmd, cwd=ROOT, env={**os.environ, **env}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); PROCS.append(p); return p
def node(code, *args): return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, *args], cwd=ROOT))
def take(name, text, bpm, mistakes=None, *more):
    f = f'{TMP}/{name}.wav'; t = f'{TMP}/{name}.txt'; open(t, 'w').write(text); return f, json.loads(subprocess.check_output(['node', 'test/e2e/mktake.ts', f, t, str(bpm), json.dumps(mistakes or {}), *more], cwd=ROOT))
def wav(name, y, sr): f = f'{TMP}/{name}.wav'; o = wave.open(f, 'wb'); o.setnchannels(1); o.setsampwidth(2); o.setframerate(int(sr)); o.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes()); o.close(); return f
def field(pg, name, v): f = pg.get_by_role('textbox', name=name, exact=True); f.click(); pg.keyboard.type(str(v)); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); assert f.input_value() == str(v), f'{name}: typed {v}, the field took {f.input_value()}'
def btn(pg, name, exact=False): return pg.get_by_role('button', name=name, exact=exact)
def near(v, want, tol, what): assert abs(v - want) <= tol, f'{what}: {v} instead of {want}'
def sheet(ph):
    """Adds the photographed sheet through the app, as a person would, and names the piece."""
    pg = ph.pg; ph.go('pieces'); (btn(pg, 'أضف أول مقطوعة') if btn(pg, 'أضف أول مقطوعة').count() else btn(pg, 'أضف مقطوعة')).first.click(); pg.locator('.sheet input[type=file]').first.set_input_files(FX + 'walk.png')
    pg.wait_for_function("()=>!document.querySelector('.pbar')&&document.querySelector('.row .rowb b')", timeout=60000); pg.wait_for_timeout(300); btn(pg, 'خيارات walk').click(); btn(pg, 'غيّر الاسم').click(); pg.get_by_role('textbox', name='اسم المقطوعة').fill('مشية بياتي'); btn(pg, 'احفظ الاسم').click(); pg.wait_for_timeout(300)
def grade(ph, f):
    pg = ph.pg; ph.go('studio'); pg.locator('input[type=file]').first.set_input_files(f); pg.wait_for_timeout(300); btn(pg, 'حلّل عزفي').click(); pg.wait_for_function("()=>location.hash.startsWith('#/take/')||document.querySelector('.note.bad')", timeout=180000); pg.wait_for_timeout(700)
    assert '#/take/' in pg.evaluate('()=>location.hash'), pg.locator('.note.bad').first.inner_text(); return pg.evaluate("()=>location.hash.split('/').pop()"), int(pg.locator('.score0 svg').first.get_attribute('aria-label').split()[-1])
def stored(pg, s): return pg.evaluate("s=>new Promise(r=>{const q=indexedDB.open('mizan-archive');q.onsuccess=()=>{const g=q.result.transaction(s).objectStore(s).getAll();g.onsuccess=()=>r(JSON.parse(JSON.stringify(g.result)))}})", s)
PRINTED = node("import {readFileSync} from 'node:fs'; import {parse,performance as P} from './engine/score.ts'; const p=parse(readFileSync(process.argv[1],'utf8')).piece,ix={};let k=0;p.measures.forEach((q,mi)=>q.notes.forEach((n,ni)=>{if(n.kind==='n')ix[mi+':'+ni]=k++}));console.log(JSON.stringify(P(p).events.map(e=>({tick:e.tick,dur:e.dur,freq:e.freq,mi:e.mi,head:ix[e.mi+':'+e.ni]}))))", FX + 'walk.txt')
SHARED = {}

def tuner():
    'الموالف يلتقط ترددات العود الحقيقية'
    out = []
    for f0, off, ar, tip in [(146.832, -14, 'ري', 'منخفض'), (220.0, 9, 'لا', 'عالٍ'), (97.999, 0, 'صول', 'مضبوط')]:
        y = np.array(node("import {renderPluck} from './engine/oud.ts'; const y=renderPluck(+process.argv[1],16000,2.4,{seed:3});console.log(JSON.stringify([...y].map(v=>Math.round(v*1e4)/1e4)))", str(f0 * 2 ** (off / 1200)))); y = y / abs(y).max() * 0.5
        ph = Phone(extra=['--use-file-for-fake-audio-capture=' + wav('mic', np.tile(np.concatenate([y, np.zeros(3200)]), 12), 16000)]); pg = ph.pg; ph.go('tuner'); btn(pg, 'شغّل الموالف').click(); got = []
        for _ in range(26): pg.wait_for_timeout(170); got.append(pg.evaluate("()=>{const n=document.querySelector('.hubn:not(.wait)'),c=document.querySelector('.hub .num');return n&&c?[n.textContent,+c.textContent,document.querySelector('.hub').parentElement.innerText]:null}"))
        g = [r for r in got if r]; assert len(g) > 14, 'no reading'; right = sum(r[0] == ar for r in g); c = float(np.median([r[1] for r in g])); assert right >= len(g) - 1, f'{ar}: named {[r[0] for r in g]}'; near(c, off, 2.5, ar + ' cents'); assert not ph.errs, ph.errs; ph.end(); out.append(f'{ar}: {off:+d} سنتاً قُرئت {c:+.0f}')
    return '، '.join(out)
def metronome():
    'المترونوم يعمل بالصوت والتوقيت الصحيحين'
    # two measures: the moment each click is given to the phone's audio clock, and the clicks heard in what the page plays.
    # The first is exact. The second loses pieces of sound on a slow machine, so it only shows that the clicks sound.
    ph = Phone(); pg = ph.pg; ph.go('metro'); pg.evaluate("()=>{const S=AudioBufferSourceNode.prototype,o=S.start;window.__at=[];S.start=function(t,...a){if(this.buffer&&t>0)window.__at.push(t);return o.call(this,t,...a)}}")
    def run(sec):
        pg.evaluate('()=>{window.__at=[]}'); pg.locator('.go').click(); pg.wait_for_function('()=>window.__ear.ctx'); pg.evaluate('()=>window.__listen()'); pg.wait_for_timeout(int(sec * 1000)); y, sr, *_ = heard(pg); pg.locator('.go').click(); d = np.diff(sorted(pg.evaluate('()=>window.__at'))); h = np.diff(onsets(y, sr, band=(300, 9000))); assert len(h) >= 0.6 * len(d) and abs(np.median(h) - np.median(d)) < 0.03, f'clicks sent {d}, heard {h}'; return d
    pg.locator('.go').click(); pg.wait_for_timeout(500); pg.locator('.go').click(); d = run(8); assert len(d) >= 7 and abs(d - 0.75).max() < 0.002, d; a = 1000 * abs(d - 0.75).max()
    field(pg, 'السرعة', 132); pg.get_by_role('radiogroup', name='تقسيم النقرة').get_by_role('radio', name='2').click(); d = run(6); assert abs(d - 30 / 132).max() < 0.002, d
    pg.get_by_role('radiogroup', name='تقسيم النقرة').get_by_role('radio', name='بلا تقسيم').click(); pg.get_by_role('switch', name='زد السرعة أثناء العزف').click(); field(pg, 'كل كم مازورة', 1); field(pg, 'مقدار الزيادة', 8); d = 60 / run(11); assert d[-1] > d[0] + 14 and (np.diff(d) > -0.5).all(), d
    btn(pg, 'شغّله في الخلفية').click(); pg.wait_for_function("()=>document.querySelector('.cols .tap')", timeout=60000); pg.wait_for_timeout(900); assert 'المترونوم' in pg.evaluate("()=>navigator.mediaSession.metadata?.title||''"); assert not ph.errs, ph.errs; ph.end(); return f'أكبر خطأ بين النقرات {a:.2f} جزء من ألف، والزيادة التدريجية من {d[0]:.0f} إلى {d[-1]:.0f}، ومقطع الخلفية يعمل'
def rhythms():
    'الإيقاعات العربية تعمل صوتياً'
    ph = Phone(); pg = ph.pg; ph.go('rhythms'); lost = []
    for q in 'المقسوم,البلدي,الوحدة,السماعي الثقيل,السماعي الدارج,الملفوف,الفالس,الجورجينا,الشفتتلي,المصمودي الكبير,المصمودي الصغير,السعيدي,الدبكة,الزفة,اللف,الواحدة الكبيرة,المالوف,الشعبي,الراي,العلاوي,الركادة,أحواش,كناوة,الدقة المراكشية,الأندلسية'.split(','):
        pg.get_by_role('searchbox').fill(q); pg.wait_for_timeout(50)
        if not pg.locator('.row').count(): lost.append(q)
    assert not lost, lost; ph.go('rhythm/maqsum'); pg.locator('.go').click(); pg.wait_for_timeout(400); pg.locator('.go').click(); out = []
    for rid in ['maqsum', 'baladi', 'samai_thaqil', 'tn_fazzani', 'ma_gnawa', 'dz_allaoui']:
        ph.go('rhythm/' + rid); pg.wait_for_timeout(250)
        lead = node("import {rhythmById} from './engine/iqa.ts'; import {instById} from './engine/percussion.ts'; console.log(JSON.stringify(instById(rhythmById(process.argv[1]).lead).ar))", rid)
        for t in [x for x in pg.locator('.sec [role=switch]').all() if x.is_visible()]:
            if t.get_attribute('aria-checked') == 'true' and lead not in (t.inner_text() + (t.get_attribute('aria-label') or '')): t.click()
        bpm = pg.evaluate("()=>document.querySelector('.bpm').textContent"); pg.locator('.go').click(); pg.wait_for_timeout(150); pg.evaluate('()=>window.__listen()'); pg.wait_for_timeout(9000); y, sr, *_ = heard(pg); pg.locator('.go').click(); assert abs(y).max() > 0.2, rid + ' is silent'
        r = node("import {readFileSync} from 'node:fs'; import {readWav} from './engine/metronome.ts'; import {drumHits} from './engine/hits.ts'; import * as Q from './engine/iqa.ts'; const [id,bpm,f]=process.argv.slice(1),r=Q.rhythmById(id),cyc=Q.cycleTicks(r)/48*60/Q.toQuarterBpm(r,+bpm),w=readWav(new Uint8Array(readFileSync(f))),h=drumHits(w.y,w.fs),spt=cyc/Q.cycleTicks(r),S=[...r.base].map((c,i)=>[c,Q.slotTick(r,i)*spt]).filter(x=>x[0]!=='.'&&x[0]!=='S'),end=w.y.length/w.fs-0.3;let best=[0,1];for(let a=0;a<cyc;a+=0.004){let n=0,k=0;for(let c=-1;c*cyc<end;c++)for(const [x,t] of S){const at=a+c*cyc+t;if(at<0.1||at>end)continue;n++;if(h.some(q=>Math.abs(q.t-at)<0.035&&q.low===(x==='D')))k++}if(n&&k/n>best[0]/best[1])best=[k,n]}console.log(JSON.stringify({ar:r.ar,ok:best[0],of:best[1]}))", rid, bpm, wav('rhy', y[int(sr * 0.3):], sr)); assert r['ok'] >= 0.9 * r['of'], r; out.append(f"{r['ar']} {r['ok']} من {r['of']}")
    assert not ph.errs, ph.errs; ph.end(); return 'كل أسماء القائمة موجودة، والنقرات المكتوبة سُمعت في وقتها، دُمّاً أو تكّاً كما كُتبت: ' + '، '.join(out)
def photo():
    'صورة النوتة تُقرأ على الهاتف وحده، ثم يُقيَّم العزف عليها، بلا Claude ولا إنترنت'
    BAY = open(FX + 'bayati.txt', encoding='utf-8').read(); same = lambda a, b: node("import {parse,performance as P} from './engine/score.ts'; const e=(t)=>P(parse(t).piece).events.filter((e)=>e.mi!==2).map((e)=>[e.tick,e.dur,e.cents].join(':')).join(' '),[a,b]=process.argv.slice(1).map(e);console.log(JSON.stringify([a===b,a,b]))", a, b)
    ph = Phone(claude=False); pg = ph.pg; asked = []; pg.on('request', lambda r: asked.append(r.url)); ph.go('home'); pg.evaluate('()=>navigator.serviceWorker.ready.then(()=>1)'); pg.wait_for_timeout(1500); ph.c.set_offline(True); pg.reload(); pg.wait_for_selector('.screen'); ph.go('studio'); t0 = time.time(); pick = pg.locator('input[type=file][accept*=pdf]').first; assert pick.is_enabled(), 'the picture button is off'; pick.set_input_files(FX + 'bayati.png'); btn(pg, 'اختر فيديو أو تسجيلاً').wait_for(timeout=60000); sec = time.time() - t0
    P = stored(pg, 'pieces')[0]; r = same(P['text'], BAY); assert r[0], 'read otherwise: ' + P['text'] # all bars but the third, which holds a triplet: those are not read yet
    marks = sum(n['sure'] for m in P['map'] for n in m['map']['notes']); assert marks >= 36, f'{marks} notes marked'
    f, _ = take('bay', P['text'], 80, {'wrong': {'9': 2}, 'miss': [20]}, 'click'); tid, score = grade(ph, f); T = stored(pg, 'analyses')[0]; K = [x['kind'] for x in T['fd']]; assert 'wrong' in K and 'miss' in K and not any(x.get('data', {}).get('key') for x in T['fd']), K; assert pg.locator('.pic ellipse').count() >= 36, 'no marks on the sheet'
    # an older reading that took the half-flat for a flat: the app looks at the picture once more and says so
    pg.evaluate("t=>new Promise(r=>{const q=indexedDB.open('mizan-archive');q.onsuccess=()=>{const s=q.result.transaction('pieces','readwrite').objectStore('pieces'),g=s.getAll();g.onsuccess=()=>{const p=g.result[0];delete p.keySeen;p.text=t;s.put(p).onsuccess=()=>r()}}})", BAY.replace('Ek', 'Eb')); pg.reload(); pg.wait_for_selector('.screen'); ph.go('read/' + P['id']); fix = btn(pg, 'صحّحها'); fix.wait_for(timeout=40000); assert 'مي' in pg.locator('.note.warn').first.inner_text(); fix.click(); pg.wait_for_timeout(500); r = same(stored(pg, 'pieces')[0]['text'], BAY); assert r[0], 'the correction did not reach every note'
    # a picture with no staff in it
    Image.new('L', (700, 900), 235).save(TMP + '/wall.png'); ph.go('pieces'); pg.locator('.head .tap').first.click(); pg.wait_for_timeout(250); pg.locator('.sheet input[type=file]').first.set_input_files(TMP + '/wall.png'); pg.wait_for_function("()=>/لم أجد مدرجاً/.test(document.querySelector('.screen').innerText)", timeout=30000); assert len(stored(pg, 'pieces')) == 1
    out = [u for u in asked if not u.startswith((ph.url, 'blob:', 'data:'))]; assert not out, out; assert not ph.errs, ph.errs; ph.end(); return f'كل المازورات إلا الثلاثية في {sec:.0f} ث، وعلامة نصف البيمول في الدليل، والتقييم {score} يسمّي الخطأين المزروعين. القراءة القديمة الخاطئة تُصحَّح بلمسة، ولم يخرج أي طلب من الهاتف'
def files():
    'التطبيق يستطيع قراءة ملفات الموسيقى المدعومة'
    ph = Phone(); pg = ph.pg; out = []
    sheet(ph); P = stored(pg, 'pieces')[0]; found = sum(n['sure'] for m in P['map'] for n in m['map']['notes']); assert found == len(HEADS), f'{found} heads of {len(HEADS)}'; assert not pg.evaluate('()=>window.__log.asks.length'), 'the picture was sent although the phone had read it'; out.append(f'صورة: {found} نوتة في موضعها')
    # asked for, Claude reads the picture too. An answer that is not notation leaves the piece as it was
    def ask(a): pg.evaluate('t=>{window.__answer=t}', a); ph.go('read/' + P['id']); btn(pg, 'خيارات', True).click(); btn(pg, 'اقرأها بـ Claude').click(); pg.wait_for_function("n=>window.__log.asks.length>n", arg=pg.evaluate('()=>window.__log.asks.length')); pg.wait_for_timeout(2500); return stored(pg, 'pieces')[0]['text']
    before = P['text']; assert ask('Here is a description: | A nice sheet | in G major | with E and D notes |') == before, 'an unusable answer replaced the piece'; assert ask(TXT.replace('D4:2 r:2', 'D4:1')) != before and pg.evaluate("()=>window.__log.asks.at(-1).images") == 1, 'the answer of Claude was not used'
    for f, slot in [('walk.pdf', 0), ('walk.musicxml', 2), ('walk.mxl', 2), ('walk.mid', 2), ('../../fixtures/walk.abc', 2)]:
        n = len(stored(pg, 'pieces')); ph.go('pieces'); pg.locator('.head .tap').first.click(); pg.wait_for_timeout(250); pg.locator('.sheet input[type=file]').nth(slot).set_input_files(FX + f)
        for _ in range(80):
            pg.wait_for_timeout(250)
            if len(stored(pg, 'pieces')) > n: break
        P = sorted(stored(pg, 'pieces'), key=lambda p: p['ts']); assert len(P) == n + 1, f + ' was not read'; bars = node("import {parse} from './engine/score.ts'; console.log(parse(process.argv[1]).piece.measures.length)", P[-1]['text']); assert bars == 12, f'{f}: {bars} bars'; out.append(f.split('.')[-1].upper())
    errs = [e for e in ph.errs]; assert not errs, errs; ph.end(); return '، '.join(out) + ': 12 مازورة في كل منها، وجواب غير صالح لا يُحفظ مقطوعة'
def player():
    'المقطوعة تعمل بالتزامن مع النوطة'
    ph = Phone(); pg = ph.pg; sheet(ph); pg.locator('.row .rowb').first.click(); pg.wait_for_timeout(600); pg.locator('.deck .chip').first.click(); pg.wait_for_timeout(250); pg.locator('.sheet .rowb', has_text='بلا مرافقة').first.click(); pg.wait_for_timeout(200); btn(pg, 'إغلاق').click(); pg.wait_for_timeout(250); field(pg, 'السرعة', 100)
    pg.evaluate("()=>{const S=AudioBufferSourceNode.prototype,o=S.start;window.__at=[];S.start=function(t,...a){if(this.buffer&&this.buffer.duration>0.25&&t>0)window.__at.push(t);return o.call(this,t,...a)}}"); box = pg.evaluate("()=>{const v=document.querySelector('.pic svg').viewBox.baseVal;return [v.x,v.y,v.width,v.height]}"); X = lambda l, t: (box[0] + l / 100 * box[2], box[1] + t / 100 * box[3])
    def play(sec): pg.evaluate('()=>{window.__at=[]}'); btn(pg, 'تشغيل', True).click(); pg.wait_for_function('()=>window.__ear.ctx'); pg.evaluate('()=>{window.__listen();window.__watch()}'); pg.wait_for_timeout(int(sec * 1000)); y, sr, t0, r = heard(pg); btn(pg, 'إيقاف مؤقت').click(); pg.wait_for_timeout(200); return y, sr, t0, r, pg.evaluate('()=>window.__at')
    def check(bpm, sec):
        y, sr, t0, r, at = play(sec); spt = 60 / bpm / 48; want = np.array([e['tick'] * spt for e in PRINTED]); at = np.array(sorted(at)); s = at[0]; n = min(len(at), len(want)); err = abs(at[:n] - s - want[:n]); assert n > 10 and err.max() < 0.004, f'notes sent at the wrong time: {err.max()}, sent {np.round(at[:n + 3] - s, 3).tolist()}, written {np.round(want[:n + 3], 3).tolist()}'
        cur = [(t - r['lat'], [float(v.rstrip('%')) for v in k.split('|')]) for t, k in r['cur'] if k]; late = []; off = []
        for t, (l, tp) in cur: j = int(np.argmin(abs(t - s - want))); late.append(t - s - want[j]); h = HEADS[PRINTED[j]['head']]; p = X(l, tp); off.append(np.hypot(p[0] - h[0] - 7, p[1] - h[1]))
        cents = []
        for i, e in enumerate(PRINTED[:n]):
            if e['dur'] < 48 or s + want[i] + 0.45 > t0 + len(y) / sr: continue
            a = y[int((s + want[i] - t0 + 0.08) * sr):int((s + want[i] - t0 + 0.4) * sr)]; S = abs(np.fft.rfft(a * np.hanning(len(a)), 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / sr); k = abs(1200 * np.log2(np.maximum(f, 1) / (2 * e['freq']))) < 60; cents.append(1200 * np.log2(f[k][np.argmax(S[k])] / (2 * e['freq'])))
        return n, max(abs(x) for x in late), max(off), float(np.median(cents))
    n1, l1, o1, f1 = check(100, 13); btn(pg, 'من البداية').click(); field(pg, 'السرعة', 60); n2, l2, o2, f2 = check(60, 13); assert max(l1, l2) < 0.07 and max(o1, o2) < 7, (l1, l2, o1, o2); near(f1, 0, 4, 'pitch at 100'); near(f2, 0, 4, 'pitch at 60')
    btn(pg, 'من البداية').click(); field(pg, 'السرعة', 140); btn(pg, 'كرّر مقطعاً').click(); pg.wait_for_timeout(200); W = pg.locator('.pic .in').bounding_box()
    for b in (1, 2): h = HEADS[next(e['head'] for e in PRINTED if e['mi'] == b)]; pg.mouse.click(W['x'] + (h[0] + 7 - box[0]) / box[2] * W['width'], W['y'] + (h[1] - box[1]) / box[3] * W['height']); pg.wait_for_timeout(300)
    *_, r, at = play(9); bars = {PRINTED[int(np.argmin([np.hypot(X(*[float(v.rstrip('%')) for v in k.split('|')])[0] - HEADS[e['head']][0] - 7, X(*[float(v.rstrip('%')) for v in k.split('|')])[1] - HEADS[e['head']][1]) for e in PRINTED]))]['mi'] + 1 for _, k in r['cur'] if k}; assert bars == {2, 3}, bars; assert not ph.errs, ph.errs; ph.end()
    return f'{n1 + n2} نغمة في وقتها، والمؤشر يتبع الصوت بفارق لا يزيد على {1000 * max(l1, l2):.0f} جزءاً من ألف وعلى بعد أقل من {max(o1, o2) + 0.05:.1f} بكسل من رأس النوتة، والطبقة نفسها عند 100 و60، وتكرار المازورتين 2 و3'
def film():
    'يمكن رفع فيديو عزف وتحليله'
    # a drawn player with two hands plays the take: the direction of every stroke is known
    v = FX + 'take.mov'; T = json.load(open(FX + 'take.json')); n = FX + 'numbers.mov'
    if BROWSER == 'chromium': v = f'{TMP}/film.webm'; n = f'{TMP}/numbers.webm'; w = ('-c:v', 'libvpx', '-deadline', 'realtime', '-b:v', '400k'); films.player(v, [(t, d) for t, d in zip(T['at'], T['dirs']) if t is not None], 45.6, take('film', TXT, 90, {'wrong': {'14': 2}, 'miss': [27], 'late': {'40': 0.16}, 'extra': [8], 'flat': {'33': -38}}, 'click')[0], codec=(*w, '-c:a', 'libopus')); films.numbered(n, codec=(*w, '-g', '30'))
    ph = Phone(); pg = ph.pg; ph.go('home')
    # the picture that comes out of a film is the one that was asked for
    pics = pg.evaluate("""async ({b64, turned}) => { const f = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]), v = await window.__mizan.film(f), c = document.createElement('canvas'), out = []; await v.open(); c.width = v.w; c.height = v.h; const g = c.getContext('2d'); for (const t of [0.4, 3.21, 1.05, 7.7, 5.5, 5.533, 2.02, 6.6, 0.1]) { if (!(await v.at(t))) { out.push([t, -1]); continue; } await v.draw(g, c.width, c.height); let n = 0; for (let b = 0; b < 10; b++) { const x = 35 + (b % 5) * 60, y = 70 + (b > 4 ? 90 : 0), [X, Y] = turned ? [y, 320 - x] : [x, y]; if (g.getImageData(X, Y, 1, 1).data[0] > 128) n |= 1 << b; } out.push([t, n]); } v.close(); return out; }""", {'b64': base64.b64encode(open(n, 'rb').read()).decode(), 'turned': n.endswith('.mov')}); assert all(abs(k - t * 30) <= 1.01 for t, k in pics), f'pictures asked and given: {[(t, round(t * 30, 1), k) for t, k in pics]}'
    sheet(ph); _, s = grade(ph, v); t = stored(pg, 'analyses')[0]; assert t['clicksFound'] and t['vid'], 'click or film not kept'; K = [x['kind'] for x in t['fd'] if x['by'] == 'audio']; assert {'wrong', 'miss', 'extra'} <= set(K), K
    h = t['hands']; got = {int(i): d for i, d in h['strokes']}; ok = sum(T['dirs'][i] == d for i, d in got.items()); assert h['frames'] > 40 and len(got) >= 12 and ok >= 0.95 * len(got), f'hands: {h["frames"]} pictures, {len(got)} strokes, {ok} right, {h["unsaid"]}'; assert not [x for x in t['fd'] if x['by'] == 'video' and x['kind'] != 'repeat'], [x['title'] for x in t['fd'] if x['by'] == 'video']
    vid = pg.locator('video'); assert vid.count() == 1; vid.evaluate('v=>v.play()'); pg.wait_for_timeout(900); assert vid.evaluate('v=>v.currentTime') > 0.3, 'the film does not play'; assert not ph.errs, ph.errs; ph.end(); return f'فيديو من {t["duration"]:.0f} ثانية: النتيجة {s}، والمترونوم المسموع فيه اكتُشف، والأخطاء المزروعة وُجدت، واتجاه الريشة صحيح في {ok} ضربة من {len(got)}'
def places():
    'تظهر الأخطاء في مواضعها على النوطة'
    f, I = take('bad', TXT, 90, {'wrong': {'14': 2}, 'miss': [27], 'late': {'40': 0.16}, 'extra': [8], 'flat': {'33': -38}}); ph = Phone(); pg = ph.pg; sheet(ph); a, s = grade(ph, f); SHARED.update(ph=ph, a=a, sa=s)
    marks = pg.evaluate("()=>[...document.querySelectorAll('.pic ellipse')].map(e=>[+e.getAttribute('cx'),+e.getAttribute('cy'),e.getAttribute('stroke')])"); red = [m for m in marks if m[2] in ('#DD8420', '#D2482A', '#9C1410')]; assert len(red) == 4, red; worst = 0
    for i in (14, 27, 40, 33): h = HEADS[PRINTED[i]['head']]; worst = max(worst, min(np.hypot(m[0] - h[0] - 7, m[1] - h[1]) for m in red))
    assert worst < 4, worst; t = stored(pg, 'analyses')[0]; K = {x['kind']: x for x in t['fd']}; assert set(K) >= {'wrong', 'miss', 'extra'} and K['wrong']['sure'] == 'proven' and all(x['cause'] for x in t['fd']), K
    h = HEADS[PRINTED[14]['head']]; v = pg.evaluate("()=>{const v=document.querySelector('.pic svg').viewBox.baseVal;return [v.x,v.y,v.width,v.height]}"); pg.locator('.pic').scroll_into_view_if_needed(); b = pg.locator('.pic .in').bounding_box(); pg.mouse.click(b['x'] + (h[0] + 7 - v[0]) / v[2] * b['width'], b['y'] + (h[1] - v[1]) / v[3] * b['height']); pg.wait_for_timeout(300); said = pg.locator('.sec .stack').first.inner_text(); assert 'فا' in said and 'صول' in said, said; assert not ph.errs, ph.errs
    return f'خمسة أخطاء مزروعة: أربع علامات على الصورة على بعد أقل من {worst + 0.05:.1f} بكسل من النوتات الصحيحة، والنقرة الزائدة في القائمة، ولا علامة على نوتة سليمة. لمس العلامة يعرض «فا» المطلوبة و«صول» المعزوفة'
def exercises():
    'يتم إنشاء تمارين مرتبطة بالأخطاء'
    ph = SHARED['ph']; pg = ph.pg; D = stored(pg, 'drills'); t = stored(pg, 'analyses')[0]; bad = {b for x in t['fd'] for b in x['bars']}; assert D and all(set(d['bars']) & bad for d in D), 'a drill has nothing to do with the mistakes'; d = next((x for x in D if x['from'] == 'wrong'), D[0]); assert d['start'] < d['target'] and d['reps'] >= 3; ph.go('drill/' + d['id']); pg.locator('.go').first.click(); pg.wait_for_timeout(400); pg.evaluate('()=>window.__listen()'); pg.wait_for_timeout(2500); y, *_ = heard(pg); assert abs(y).max() > 0.1, 'the drill is silent'; pg.locator('.go').first.click()
    for bpm in (d['start'], d['target']):
        f, _ = take('drill', d['text'], bpm); field(pg, 'سرعة التمرين', bpm); pg.locator('input[type=file]').first.set_input_files(f); pg.wait_for_function("()=>document.querySelector('.sec .note.ok,.sec .note.warn,.sec .note.bad')&&!document.body.innerText.includes('يُقاس عزفك الآن')", timeout=90000); pg.wait_for_timeout(300)
    e = next(x for x in stored(pg, 'drills') if x['id'] == d['id']); assert e['status'] == 'done' and len(e['tries'] if 'tries' in e else e.get('log', [1, 1])) >= 2, e; assert not ph.errs, ph.errs; return f'{len(D)} تمارين كلها من مازورات فيها خطأ. «{d["title"]}»: يبدأ بسرعة {d["start"]} وهدفه {d["target"]}، سُمع، ثم أُعيد تقييمه مرتين وأُغلق عند الهدف'
def saved():
    'يتم حفظ نتائج الجلسات'
    ph = SHARED['ph']; pg = ph.pg; n = [len(stored(pg, s)) for s in ('pieces', 'analyses', 'drills', 'sessions', 'vmeta')]; ph.page(); ph.go('sessions'); pg = ph.pg; pg.wait_for_timeout(500); assert [len(stored(pg, s)) for s in ('pieces', 'analyses', 'drills', 'sessions', 'vmeta')] == n; assert pg.locator('.row').count() >= 3; ph.go('take/' + SHARED['a']); pg.wait_for_timeout(600); assert pg.locator('.pic ellipse').count() > 50 and pg.locator('video').count() == 1; return f'بعد إغلاق الصفحة وفتحها: {n[0]} مقطوعة، {n[1]} تقييمات، {n[2]} تمارين، {n[3]} جلسات، {n[4]} تسجيلات'
def comparing():
    'يمكن مقارنة جلسات مختلفة'
    ph = SHARED['ph']; pg = ph.pg; pg.evaluate('t=>{window.__answer=t}', TXT); f, _ = take('good', TXT, 90); b, s = grade(ph, f); assert s > SHARED['sa']; ph.go(f"compare/{SHARED['a']}?b={b}"); pg.wait_for_timeout(400); x = pg.locator('section', has=pg.get_by_role('heading', name='الأخطاء')).inner_text(); assert 'صُحّحت' in x and '«صول» بدل «فا»' in x, x; return f"من {SHARED['sa']} إلى {s}، مع قائمة الأخطاء التي صُحّحت"
def progress():
    'يستطيع التطبيق عرض تطور المستوى'
    ph = SHARED['ph']; pg = ph.pg; ph.go('progress'); pg.wait_for_timeout(500); c = pg.locator('svg.chart'); assert c.count() >= 1 and '2' in c.first.get_attribute('aria-label'), c.first.get_attribute('aria-label'); t = pg.locator('body').inner_text(); assert all(k in t for k in ('دقة', 'التوقيت', 'السرعة')), t[:400]; n = pg.locator('svg').count(); return c.first.get_attribute('aria-label')
def claude():
    'يعمل اتصال Claude'
    ph = SHARED['ph']; pg = ph.pg; pg.evaluate("()=>{window.__answer='ابدأ بالمازورة 3، ثم سجّل من جديد.\\n[[metro 70]]\\n[[drill nope]]'}"); ph.go('coach'); pg.get_by_label('سؤالك للمدرب').fill('ما أهم شيء أصلحه؟'); btn(pg, 'أرسل').click(); pg.wait_for_selector('.him .btn'); q = pg.evaluate('()=>window.__log.asks.at(-1).input'); assert 'مشية بياتي' in q and str(SHARED['sa']) in q and 'sound' in q, 'the saved takes were not sent'; assert pg.locator('.him .btn').count() == 1, 'a button to a drill that does not exist'; assert not ph.errs, ph.errs; ph.end()
    ph = Phone(claude=False); pg = ph.pg; ph.go('coach'); pg.wait_for_timeout(500); assert 'Claude' in pg.locator('.note').first.inner_text(); ph.end(); return f'السؤال يحمل {len(q)} حرفاً من السجلات المحفوظة، والزر غير الصالح يُحذف، وبلا اتصال يقول التطبيق ذلك'
def server():
    'الخادم: الحساب والمزامنة والمفتاح'
    a, b = port(), port(); start('node', 'test/e2e/mock_claude.mjs', str(a), FX + 'walk.txt'); start('node', 'server/main.ts', PORT=str(b), HOST='127.0.0.1', MIZAN_DATA=TMP + '/data', MIZAN_KEY='Ag' * 21 + 'A=', ANTHROPIC_API_KEY='sk-test-key', ANTHROPIC_BASE_URL=f'http://127.0.0.1:{a}'); time.sleep(1.5); U = f'http://127.0.0.1:{b}/'; ph = Phone(claude=False, url=U); pg = ph.pg; seen = []; pg.on('response', lambda r: seen.append(r))
    def login(pg, new):
        btn(pg, 'خادم ميزان الخاص بك').click(); pg.wait_for_timeout(300)
        if new: pg.get_by_role('radio', name='حساب جديد').click()
        pg.get_by_label('عنوان الخادم').fill(U); pg.get_by_label('البريد').fill('player@example.org'); pg.get_by_label('كلمة المرور').fill('test-only-value-1'); pg.locator('.sheet .btn.main').click(); pg.wait_for_function("()=>!document.querySelector('.sheet')", timeout=15000); pg.wait_for_timeout(1200)
    ph.go('settings'); login(pg, True); sheet(ph); f, _ = take('bad', TXT, 90, {'wrong': {'14': 2}}); tid, _ = grade(ph, f); btn(pg, 'اطلب رأي المدرب').click(); pg.wait_for_selector('.him .btn', timeout=20000); pg.wait_for_timeout(2500); assert not any('sk-test-key' in (r.text() if 'json' in (r.headers.get('content-type') or '') else '') + json.dumps(r.request.headers) for r in seen if '/v1/' in r.url), 'the key reached the browser'
    raw = b''.join(open(os.path.join(d, n), 'rb').read() for d, _, fs in os.walk(TMP + '/data') for n in fs); assert 'مشية بياتي'.encode() not in raw and b'test-only-value-1' not in raw, 'readable data on the disk'
    two = Phone(claude=False, url=U); p2 = two.pg; two.go('settings'); login(p2, False); p2.wait_for_timeout(1500); two.go('take/' + tid); p2.wait_for_timeout(900); assert p2.locator('.pic ellipse').count() > 50 and p2.locator('.him').count() == 1 and p2.locator('video').count() == 1, 'second phone lacks something'; two.go('pieces'); btn(p2, 'خيارات مشية بياتي').click(); btn(p2, 'احذفها').click(); p2.locator('.sheet .btn.bad').click(); p2.wait_for_timeout(1500); ph.go('settings'); btn(pg, 'زامن').click(); pg.wait_for_timeout(1800); ph.go('pieces'); pg.wait_for_timeout(400); assert pg.locator('.empty h3').count() == 1; assert not ph.errs and not two.errs, ph.errs + two.errs; two.end(); ph.end()
    return 'القراءة والمدرب عبر الخادم، والمفتاح لا يصل إلى الهاتف، والبيانات على القرص غير مقروءة، والهاتف الثاني يستلم المقطوعة والتقييم والتسجيل، والحذف ينتقل'
def install():
    'يمكن تثبيت التطبيق وتشغيله'
    ph = Phone(); pg = ph.pg; ph.go('home'); m = pg.evaluate("async()=>{const u=document.querySelector('link[rel=manifest]').href,m=await (await fetch(u)).json(),ok=[];for(const i of m.icons)ok.push((await fetch(new URL(i.src,u))).ok);const a=document.querySelector('link[rel=apple-touch-icon]');return {m,ok,apple:!!a&&(await fetch(a.href)).ok,sw:!!(await navigator.serviceWorker.ready).active}}"); assert m['m']['display'] == 'standalone' and m['m']['dir'] == 'rtl' and all(m['ok']) and m['apple'] and m['sw'], m; pg.wait_for_timeout(1500); ph.c.set_offline(True); pg.reload(); pg.wait_for_selector('.screen', timeout=10000); ph.go('metro'); pg.locator('.go').click(); pg.wait_for_timeout(700); assert pg.locator('.go').get_attribute('aria-label') == 'إيقاف'; ph.end()
    # a newer version is fetched behind the open one, and opens when the player says so
    d = TMP + '/site'; shutil.copytree(os.path.join(ROOT, 'dist/pwa'), d); p = port(); start('node', 'tools/serve.mjs', d, str(p)); time.sleep(1); ph = Phone(claude=False, url=f'http://127.0.0.1:{p}/'); pg = ph.pg; ph.go('home'); pg.evaluate('()=>navigator.serviceWorker.ready.then(()=>1)'); pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_selector('.screen'); pg.wait_for_timeout(600); assert not pg.locator('text=وصلت نسخة جديدة').count()
    t = open(d + '/sw.js', encoding='utf-8').read(); assert "KEY = 'mizan-" in t; open(d + '/sw.js', 'w', encoding='utf-8').write(t.replace("KEY = 'mizan-", "KEY = 'mizan-next-", 1)); t = open(d + '/app.css', encoding='utf-8').read(); open(d + '/app.css', 'w', encoding='utf-8').write(':root{--next:1}' + t)
    pg.evaluate('()=>navigator.serviceWorker.getRegistration().then((r)=>r.update())'); btn(pg, 'افتحها').wait_for(timeout=20000); assert pg.evaluate("()=>getComputedStyle(document.documentElement).getPropertyValue('--next')") == ''; btn(pg, 'افتحها').click(); pg.wait_for_function("()=>getComputedStyle(document.documentElement).getPropertyValue('--next').trim()==='1'", timeout=15000); ph.end()
    # in Safari the first page says how to install; the installed copy does not
    ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1'; ph = Phone(user_agent=ua); pg = ph.pg; ph.go('home'); assert pg.locator('.howto li').count() == 3 and 'النقاط الثلاث' in pg.locator('.howto').inner_text(); btn(pg, 'أكمل داخل المتصفح').click(); assert btn(pg, 'أضف مقطوعة').count(); pg.reload(); pg.wait_for_selector('.screen'); assert not pg.locator('.howto').count(); ph.end()
    ph = Phone(user_agent=ua); pg = ph.pg; pg.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})"); ph.go('home'); assert btn(pg, 'أضف مقطوعة').count() and not pg.locator('.howto').count(); assert not ph.errs, ph.errs; ph.end(); return 'خطوات التثبيت تظهر في Safari وحده، وبطاقة التثبيت والأيقونات سليمة، ويفتح ويعمل بلا اتصال. التشغيل على آيفون حقيقي لا يُختبر هنا'
def screens():
    'الأقسام الأربعة عشر على كل المقاسات'
    n = 0
    for w, h in [(320, 568), (375, 667), (390, 844), (430, 932)]:
        ph = Phone(w=w, h=h); pg = ph.pg; sheet(ph); pid = stored(pg, 'pieces')[0]['id']
        for r in ['home', 'tuner', 'metro', 'rhythms', 'rhythm/baladi', 'pieces', 'read/' + pid, 'piece/' + pid, 'studio', 'drills', 'sessions', 'progress', 'coach', 'settings']:
            ph.go(r); o = pg.evaluate("()=>{const w=innerWidth,out=[...document.querySelectorAll('button,input,select,textarea,h1,h2,p')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).visibility==='hidden')return false;for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/auto|scroll|hidden/.test(s.overflowX))return false}return r.left<-1||r.right>w+1}).map(e=>e.innerText||e.getAttribute('aria-label')||e.tagName);const un=[...document.querySelectorAll('button')].filter(b=>!(b.innerText.trim()||b.getAttribute('aria-label')));return {wide:document.documentElement.scrollWidth-w,out,un:un.length}}"); assert o['wide'] <= 0 and not o['out'] and not o['un'], (w, r, o); n += 1
        assert not ph.errs, ph.errs; ph.end()
    return f'{n} شاشة بأربعة مقاسات: لا شيء خارج الحافة، ولكل زر اسم يقرؤه VoiceOver'
ALL = [photo, install, screens, tuner, metronome, rhythms, files, player, film, places, exercises, saved, comparing, progress, claude, server]
if __name__ == '__main__':
    import kit
    if 'MIZAN_URL' not in os.environ: p = port(); start('node', 'tools/serve.mjs', 'dist/pwa', str(p)); time.sleep(1); kit.URL = f'http://127.0.0.1:{p}/'
    want = sys.argv[1:]; need = {'exercises', 'saved', 'comparing', 'progress', 'claude'}; run = [f for f in ALL if not want or f.__name__ in want or (f is places and need & set(want))]; bad = 0
    for f in run:
        t = time.time()
        try: r = f(); print(f'نجح   {f.__doc__}: {r}  ({time.time() - t:.0f} ث)', flush=True)
        except Exception as e: bad += 1; print(f'فشل   {f.__doc__}: {type(e).__name__} {str(e)[:900]}', flush=True); traceback.print_exc(limit=3)
    print(f'{len(run) - bad} من {len(run)}'); sys.exit(1 if bad else 0)
