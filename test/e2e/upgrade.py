"""The change-over: an account that was filled in the published version by the journeys of that version, opened in the build that would replace it, joined to the service, and opened on a second device.
   python3 test/e2e/upgrade.py <a checkout of the published version, with its build in dist/pwa>"""
import re, sys, time, os, shutil, json, tempfile
NEW = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OLD = os.path.abspath(sys.argv[1]); WORK = tempfile.mkdtemp(); SITE = WORK + '/site'; os.environ.setdefault('MIZAN_OUT', WORK)
def put(src): shutil.rmtree(SITE, ignore_errors=True); shutil.copytree(src + '/dist/pwa', SITE)
def tools(root):
    for m in [k for k, v in list(sys.modules.items()) if getattr(v, '__file__', None) and '/test/e2e/' in (v.__file__ or '')]: del sys.modules[m]
    sys.path[:] = [p for p in sys.path if not p.endswith('/test/e2e')]; sys.path.insert(0, root + '/test/e2e'); os.chdir(root); sys.argv = ['x']; import accept, kit; accept.kit = kit; return accept, kit
A, K = tools(OLD); put(OLD); p = A.port(); srv = A.start('node', NEW + '/tools/serve.mjs', SITE, str(p)); time.sleep(1); URL = f'http://127.0.0.1:{p}/'; K.URL = URL; P0 = A.Phone; A.Phone = lambda *x, **k: P0(*x, **{**k, 'claude': False}) # as on his phone: an account of the device, sealed
for f in (A.places, A.exercises, A.saved, A.comparing, A.plan):
    t = time.time(); r = f(); print('published version:', f.__name__, 'ok', round(time.time() - t), 's', flush=True)
one = A.SHARED['ph']; pg = one.pg; aid = A.SHARED['a']
# more kinds of things: files of notes, a recording whose maqam was heard, settings of one's own, a list, a speed
for f in ('walk.musicxml', 'walk.mid', 'walk.abc'):
    if os.path.exists(A.FX + f): one.go('pieces'); A.btn(pg, 'أضف').first.click(); pg.locator('.sheet input[type=file]').nth(2).set_input_files(A.FX + f); pg.wait_for_timeout(2500)
# a picture with low notes on it: 7.0.0 misread it. Whatever the published version makes of it, the new one has to come to what stands on the sheet
bars = lambda t: [' '.join(b.split()) for b in re.split(r'\|:|:\||\|\.|\|', '\n'.join(l for l in t.split('\n') if '|' in l)) if b.strip()]; TRUE = bars(open(NEW + '/test/fixtures/low-b.txt').read()); READ = int(re.search(r'^const READER = (\d+);', open(NEW + '/app/intake.ts').read(), re.M)[1])
had = {p['id'] for p in A.stored(pg, 'pieces')}; one.go('pieces'); A.btn(pg, 'أضف مقطوعة').first.click(); pg.wait_for_timeout(300); pg.locator('.sheet input[type=file]').first.set_input_files(NEW + '/test/fixtures/low-b.png'); A.until(pg, "n=>__mizan.all('pieces').then(v=>v.length>n)", len(had)); low = next(p for p in A.stored(pg, 'pieces') if p['id'] not in had); print('low notes, bars misread by the published version:', sum(a != b for a, b in zip(bars(low['text']), TRUE)) + abs(len(bars(low['text'])) - len(TRUE)))
f, I = A.take('modal', A.MODAL, 110); one.go('hear'); pg.locator('main input[type=file]').first.set_input_files(f); pg.wait_for_function("()=>/^#\\/hear\\/h/.test(location.hash)", timeout=120000); pg.wait_for_timeout(1500)
one.go('metro'); A.field(pg, 'السرعة', 104); pg.locator('.go').click(); pg.wait_for_timeout(22000); pg.locator('.go').click(); pid = A.stored(pg, 'pieces')[0]['id']; one.go('train/' + pid); A.field(pg, 'السرعة', 83); one.go('settings'); pg.wait_for_timeout(800)
snap = "async()=>{const o={};for(const s of ['pieces','psrc','vmeta','vblob','analyses','sessions','drills','rhythms','hears','voice','kv']){let L=[];try{L=await __mizan.all(s)}catch{}for(const r of L){const {upd,look,...x}=r;o[s+':'+r.id]=JSON.stringify(x,(k,v)=>v instanceof Blob?'blob '+v.size:v&&typeof v==='object'&&v.constructor&&!['Object','Array'].includes(v.constructor.name)?'file '+(v.size??v.byteLength):v)}}return o}"
ver = lambda: pg.evaluate("()=>document.body.innerText.match(/النسخة ([0-9.]+)/)?.[1]"); print('version', ver()); was = pg.evaluate(snap); kinds = {}
for k in was: kinds[k.split(':')[0]] = kinds.get(k.split(':')[0], 0) + 1
print('records', len(was), kinds, flush=True); before = len(one.errs)
B, K2 = tools(NEW); K2.PW[:] = K.PW; K2.URL = URL; put(NEW); pg.reload(); pg.wait_for_selector('.screen', timeout=60000); pg.wait_for_timeout(4000); pg.reload(); pg.wait_for_selector('.screen', timeout=60000); one.go('settings'); print('after the update', ver()); now = pg.evaluate(snap)
lost = [k for k in was if k not in now]; print('missing', lost, 'new', [k for k in now if k not in was])
for k in was:
    if k in now and was[k] != now[k]:
        a, b = json.loads(was[k]), json.loads(now[k]); print('changed', k, {x: (str(a.get(x))[:70], str(b.get(x))[:70]) for x in set(a) | set(b) if a.get(x) != b.get(x)})
# every picture is looked at again by the new reader: a better reading is offered where the piece is played and taken with one tap, and a piece that was read right is left alone
for _ in range(200): # the app is closed in the middle of it, once
    if any(READ - 1 < (p.get('keySeen') or 0) < READ for p in B.stored(pg, 'pieces')): pg.reload(); pg.wait_for_selector('.screen', timeout=60000); print('closed in the middle of the second look'); break
    pg.wait_for_timeout(50)
B.until(pg, "n=>__mizan.all('pieces').then(P=>P.filter(p=>p.src&&p.map&&p.map.length).every(p=>(p.keySeen||0)>=n))", READ); pg.wait_for_timeout(1500); L = {p['id']: p for p in B.stored(pg, 'pieces')}; seen = [L[i]['title'] for i in L if L[i].get('fresh')]; print('looked at again, a better reading for', seen)
if bars(low['text']) != TRUE: one.go('piece/' + low['id']); pg.wait_for_timeout(900); assert L[low['id']]['text'] == low['text'], 'replaced without being asked'; B.btn(pg, 'استعمل القراءة الجديدة').click(); pg.wait_for_timeout(700)
low = next(p for p in B.stored(pg, 'pieces') if p['id'] == low['id']); assert bars(low['text']) == TRUE and not low.get('fresh'), 'the sheet with low notes is still not what is printed'; assert seen in ([], [low['title']]), seen
ids = lambda s: [k.split(':', 1)[1] for k in was if k.startswith(s + ':')]
routes = ['home', 'pieces', 'coach', 'drills', 'progress', 'sessions', 'files', 'settings', 'account', 'plan', 'metro', 'rhythms', 'maqamat', 'tuner', 'studio', 'myoud', 'oud'] + [f'{r}/{i}' for i in ids('pieces') for r in ('card', 'piece', 'train', 'mode')] + ['take/' + i for i in ids('analyses')] + ['drill/' + i for i in ids('drills')] + ['hear/' + i for i in ids('hears')]
bad = []
for r in routes:
    n = len(one.errs); one.go(r); pg.wait_for_timeout(900); w = pg.locator('main').first.inner_text() if pg.locator('main').count() else ''
    if len(one.errs) > n or not w.strip() or pg.locator('.note.bad').count() or 'حدث خطأ' in w or 'غير موجود' in w: bad.append((r, one.errs[n:][:2], w[:120]))
print(len(routes), 'pages opened; with something wrong:', bad, flush=True)
one.go('take/' + aid); pg.wait_for_timeout(800); print('score', A.SHARED['sa'], 'after', pg.locator('.score0 svg').first.get_attribute('aria-label')); one.go('metro'); print('metronome', pg.locator('.bpm').first.inner_text().replace('\n', ' ')); one.go('train/' + pid); print('speed of the piece', pg.get_by_role('textbox', name='السرعة', exact=True).input_value())
# the account of this device is joined to the service, and a second device signs in with it
S = B.service(); pg.evaluate("s=>localStorage.setItem('mizan.service',s)", S); pg.reload(); pg.wait_for_selector('.screen'); one.go('home'); B.btn(pg, 'اربطها بحسابي').first.click(); pg.locator('.sheet').get_by_label('كلمة المرور', exact=True).fill('oud-2026-test'); pg.locator('.sheet').get_by_role('button', name='اربطها بحسابي').click(); pg.locator('.sheet .gcode').wait_for(timeout=60000); B.btn(pg, 'حفظته').click(); B.arrived(pg, 180)
now = pg.evaluate(snap); two = K2.Phone(claude=False, service=S); q = two.pg; B.comes(two, 'sami', 'oud-2026-test'); q.wait_for_timeout(5000); far = q.evaluate(snap); own = {k for k in now if not k.startswith(('vblob', 'kv', 'voice'))}; lost += sorted(own - set(far)); print('on the second device missing', sorted(own - set(far)), 'extra', sorted({k for k in far if not k.startswith(('vblob', 'kv', 'voice'))} - own), 'of', len(own)); two.go('take/' + aid); q.wait_for_timeout(900); print('score there', q.locator('.score0 svg').first.get_attribute('aria-label')); print('errors', one.errs[before:][:3], two.errs[:3]); [q.terminate() for q in A.PROCS + B.PROCS]; fine = not lost and not bad and not two.errs; print('everything is there' if fine else 'something is missing or wrong', flush=True); os._exit(0 if fine else 1)
