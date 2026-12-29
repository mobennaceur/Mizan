"""Shared by the browser tests: a phone-sized page, collected errors, and an ear on what the page plays."""
import os, json, sys, tempfile
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); EAR=open(os.path.join(ROOT,'test/e2e/ear.js'),encoding='utf-8').read(); STUB=open(os.path.join(ROOT,'test/e2e/stub.js'),encoding='utf-8').read(); URL=os.environ.get('MIZAN_URL','http://127.0.0.1:8140/'); OUT=os.environ.get('MIZAN_OUT','/tmp')
BROWSER=os.environ.get('MIZAN_BROWSER','chromium') # webkit is the engine of Safari
ARGS=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']
PW=[]; OPEN=[] # the phones that are in use: when a journey stops, they say where they stood
def running():
    if not PW: PW.append(sync_playwright().start())
    return PW[0]
# What the page asked of the browser and has no answer to yet: transactions, openings, key work. It says what a journey was waiting for when it stopped.
WATCH="""(()=>{const P=window.__pend=new Map();let n=0;const add=(w)=>{const k=++n;P.set(k,{w,at:performance.now()});return()=>P.delete(k)};
const T=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(s,m,...a){const t=T.call(this,s,m,...a),end=add('transaction '+this.name+' '+[].concat(s).join('+')+' '+(m||'readonly'));for(const e of ['complete','error','abort'])t.addEventListener(e,end);return t};
for(const f of ['open','deleteDatabase']){const o=IDBFactory.prototype[f];IDBFactory.prototype[f]=function(...a){const q=o.apply(this,a),end=add(f+' '+a[0]);for(const e of ['success','error'])q.addEventListener(e,end);q.addEventListener('blocked',()=>add('blocked: '+f+' '+a[0]));return q}}
const C=SubtleCrypto.prototype;for(const f of ['deriveBits','deriveKey','encrypt','decrypt','importKey','exportKey','wrapKey','unwrapKey']){const o=C[f];if(o)C[f]=function(...a){const p=o.apply(this,a),end=add(f);p.then(end,end);return p}}
window.__acts=[];for(const k of ['click','submit','invalid'])document.addEventListener(k,(e)=>{const t=e.target;window.__acts.push(k+' '+((t.getAttribute&&t.getAttribute('aria-label'))||(t.innerText||'').trim().slice(0,24)||t.tagName));if(window.__acts.length>8)window.__acts.shift()},true);
window.__waits=()=>[...P.values()].map(x=>x.w+' for '+Math.round(performance.now()-x.at)+' ms').concat([...document.querySelectorAll('.sheet input,.gform input')].map(i=>'field '+(i.getAttribute('aria-label')||i.type)+': '+i.value.length+' letters'+(i.checkValidity()?'':', '+i.validationMessage)),['last: '+window.__acts.join(' > ')],[...document.querySelectorAll('[aria-busy=true],.busy')].map(b=>'busy: '+b.innerText.slice(0,30)),[...document.querySelectorAll('video')].map(v=>'video: ready '+v.readyState+' network '+v.networkState+(v.error?' error '+v.error.code+' '+v.error.message:'')+' '+(v.currentSrc||'no source').slice(0,14)))})()"""
class Phone:
    def __init__(s,cfg=None,claude=True,extra=(),w=390,h=844,url=None,service=None,naming=False,**more): # service: the address where the account lives; without one every account stays on its device, whatever the build says
        s.naming=naming; s.service=service or 'off'; s.url=url or URL; s.p=running(); s.b=s.p.chromium.launch(args=ARGS+list(extra)) if BROWSER=='chromium' else getattr(s.p,BROWSER).launch(); s.c=s.b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,locale='ar-TN',has_touch=True,is_mobile=True,accept_downloads=True,**more); s.errs=[]; s.said=[]; s.cfg=cfg or {}; s.claude=claude; s.lost=False; OPEN.append(s); s.page()
    def page(s):
        s.pg=s.c.new_page()
        s.pg.add_init_script('try{localStorage.getItem("mizan.service")||localStorage.setItem("mizan.service",'+json.dumps(s.service)+')}catch{}')
        if s.claude: s.pg.add_init_script('window.__CFG='+json.dumps(s.cfg)+';'+STUB)
        s.pg.add_init_script(EAR); s.pg.add_init_script(WATCH)
        if not s.naming: s.pg.add_locator_handler(s.pg.locator('.naming'),s.agree) # the name that was found is shown after every reading; where a journey is about something else it is agreed to
        s.pg.on('pageerror',lambda e: s.errs.append(str(e)[:500])); s.pg.on('console',lambda m: (s.errs if m.type=='error' and not any(x in m.text for x in ('WebGL: context lost','active WebGL contexts','loseContext')) else s.said).append('C '+m.text[:300]+(' @ '+(m.location.get('url') or '')[:90]+' on '+s.pg.url.split('#')[-1][:40] if m.type=='error' else '')) if m.type in ('error','warning') else None); return s.pg
    def rename(s,title):
        """Gives the piece on show another name, by hand."""
        b=s.pg.locator('.naming'); s.pg.remove_locator_handler(b)
        try: b.wait_for(timeout=1500) # a slow device asks for the name a moment after the page is there
        except Exception: s.pg.get_by_role('button',name='خيارات المقطوعة').click(); s.pg.get_by_role('button',name='الاسم والملحن').click()
        b.locator('input').first.fill(title); b.get_by_role('button',name='احفظ المقطوعة').click(); b.wait_for(state='hidden'); s.pg.wait_for_timeout(300)
        if not s.naming: s.pg.add_locator_handler(b,s.agree)
    def agree(s,box=None):
        """Agrees to the name that was found for a piece, or gives one where none was."""
        n=s.pg.locator('.naming input').first
        if not n.input_value().strip(): n.fill('ورقة')
        s.pg.locator('.naming').get_by_role('button',name='احفظ المقطوعة').click()
    def head(s,what):
        y=s.pg.evaluate('Math.round(scrollY)'); assert y<2,f'{what} opens {y} px down the page'
    def enter(s,name='سامي',login='sami',pw='oud-2026-test',tick=True):
        """Makes an account at the entrance, as a person does the first time. Returns the recovery code."""
        pg=s.pg; pg.wait_for_selector('.gform'); pg.wait_for_timeout(250); b=pg.get_by_role('button',name='أكمل داخل المتصفح')
        if b.count(): b.first.click(); pg.wait_for_timeout(150)
        if pg.get_by_role('button',name='حساب جديد').count(): pg.get_by_role('button',name='حساب جديد').click(); pg.wait_for_timeout(100)
        pg.get_by_label('اسمك').fill(name); pg.get_by_label('البريد أو اسم مستخدم').fill(login); pg.get_by_label('كلمة المرور',exact=True).fill(pw); pg.get_by_role('button',name='أنشئ الحساب').click(); pg.wait_for_selector('.gcode',timeout=90000); code=pg.locator('.gcode').inner_text().strip()
        s.head('the page with the recovery code')
        if tick:
            pg.get_by_role('switch',name='حفظته في مكان آمن').click(); pg.get_by_role('button',name='تابع').click(); pg.wait_for_timeout(150); s.head('the page with the questions about the player')
            pg.get_by_role('button',name='ابدأ',exact=True).click(); pg.wait_for_selector('.screen'); pg.wait_for_timeout(60); s.head('the first page')
        return code
    def go(s,h='home'): 
        if s.url not in s.pg.url:
            s.pg.goto(s.url+'#/'+h); s.pg.wait_for_selector('.screen, .gform',timeout=30000)
            if s.pg.locator('.gform').count(): s.enter(); s.pg.evaluate("h=>__mizan.go(h)",h)
        else: s.pg.evaluate("h=>{location.hash='#/'+h}",h)
        s.pg.wait_for_timeout(350)
    def shot(s,name,full=False): s.pg.screenshot(path=f'{OUT}/{name}.png',full_page=full); return f'{OUT}/{name}.png'
    def tap(s,text,exact=False): s.pg.get_by_role('button',name=text,exact=exact).first.click()
    # Real fingers, as the browser gets them from a screen (Chromium only): one that draws, and two that move apart or together around a place, from a to b dots away from it.
    def fingers(s,kind,pts):
        if getattr(s,'cdp',None) is None or s.cdp[0] is not s.pg: s.cdp=(s.pg,s.c.new_cdp_session(s.pg))
        s.cdp[1].send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
    def draw(s,x,y,dy,n=12):
        s.fingers('touchStart',[(x,y)])
        for k in range(1,n+1): s.fingers('touchMove',[(x,y+dy*k/n)]); s.pg.wait_for_timeout(16)
        s.fingers('touchEnd',[]); s.pg.wait_for_timeout(700)
    def pinch(s,x,y,a,b,n=14,lift=True):
        s.fingers('touchStart',[(x-a,y)]); s.fingers('touchStart',[(x-a,y),(x+a,y)])
        for k in range(1,n+1): d=a+(b-a)*k/n; s.fingers('touchMove',[(x-d,y),(x+d,y)]); s.pg.wait_for_timeout(16)
        if lift: s.fingers('touchEnd',[(x-b,y)]); s.fingers('touchEnd',[]); s.pg.wait_for_timeout(500)
    def end(s):
        # an output of sound that stood still is written down by the app: no journey may meet one that it did not make itself
        try: lost=[x for x in json.loads(s.pg.evaluate("()=>localStorage.getItem('mizan.faults')||'[]'")) if x.get('kind')=='sound']
        except Exception: lost=[]
        if s in OPEN: OPEN.remove(s)
        s.b.close(); assert s.lost or not lost, lost
    def stood(s):
        """Where the page stood when a journey stopped."""
        try: return s.pg.url.split('#')[-1]+' | '+' '.join(s.pg.evaluate("()=>(document.querySelector('.sheet')||document.querySelector('main')||document.body).innerText").split())[:420]+' | waits: '+str(s.pg.evaluate('()=>window.__waits?.()'))+(' | errors: '+str(s.errs[:3]) if s.errs else '')
        except Exception as e: return 'gone: '+str(e)[:120]
def side(names,out,scale=0.66):
    ims=[Image.open(f'{OUT}/{n}.png').convert('RGB') for n in names]; H=min(max(i.height for i in ims),2600); o=Image.new('RGB',(sum(i.width for i in ims)+20*(len(ims)-1),H),(90,90,90)); x=0
    for i in ims: o.paste(i.crop((0,0,i.width,min(i.height,H))),(x,0)); x+=i.width+20
    o.resize((int(o.width*scale),int(o.height*scale)),Image.LANCZOS).save(f'{OUT}/{out}.png')

import base64, numpy as np
def heard(pg):
    """Samples the page played since __listen(), and the audio-clock time of the first one."""
    r=pg.evaluate("()=>window.__stopListen()"); y=np.frombuffer(base64.b64decode(r['b64']),np.float32).astype(float); sr=r['sr']; n=int(sr*0.4); F=int(sr*0.004); e=[abs(np.sum(y[i:i+F]*np.exp(-2j*np.pi*15000*np.arange(F)/sr)))/F for i in range(0,n-F,F//4)]; th=max(e)*0.5; k=next(i for i,v in enumerate(e) if v>th)*(F//4); return y,sr,r['mark']-k/sr,r
def onsets(y,sr,thr=9,gap=0.05,band=None):
    """Attack times in seconds, by the rise of short energy."""
    from numpy.lib.stride_tricks import sliding_window_view
    if band: Y=np.fft.rfft(y); f=np.fft.rfftfreq(len(y),1/sr); Y[(f<band[0])|(f>band[1])]=0; y=np.fft.irfft(Y,len(y))
    H=int(sr*0.001); n=len(y)//H; e=10*np.log10((y[:n*H].reshape(n,H)**2).mean(1)+1e-9); w=12; out=[]
    for i in range(w,n-4):
        r=e[i:i+4].max()-e[i-w:i-2].max()
        if r>thr and e[i:i+4].max()>e.max()-34 and (not out or i*0.001-out[-1]>gap): 
            j=i
            while j<i+4 and e[j]<e[i:i+4].max()-6: j+=1
            out.append(j*0.001)
    return np.array(out)
THREAD=open(os.path.join(ROOT,'test/e2e/thread.js'),encoding='utf-8').read()
def whole(pg):
    """All that left the app since __hearThread(), taken on the sound thread and laid at its own moments, after half a second of silence: a busy page can lose no piece of it. With it, the moment of its first sample on the sound clock."""
    r=pg.evaluate("()=>window.__takeThread()"); x=np.frombuffer(base64.b64decode(r['b64']),np.float32).astype(float); sr=r['sr']; at=r['at']; h=sr//2; y=np.zeros(h+at[-1]-at[0]+4096)
    for i,f in enumerate(at): y[h+f-at[0]:h+f-at[0]+4096]=x[i*4096:(i+1)*4096]
    return y,sr,(at[0]-h)/sr
def beatsheard(pg):
    """The beats that left the app since __hearThread(), taken on the sound thread: each with its moment on the sound clock and its strength, and how early the page asked for its sounds."""
    r=pg.evaluate("()=>window.__takeThread()"); y=np.frombuffer(base64.b64decode(r['b64']),np.float32).astype(float); sr=r['sr']; k=np.arange(-64,65)/sr; z=np.convolve(y,np.hanning(129)*(1e4*np.sinc(1e4*k)-1200*np.sinc(1200*k))/sr,'same') # from 600 to 5000 Hz, where the clicks are
    H=max(1,int(sr*.0005)); n=len(z)//H; e=np.sqrt((z[:n*H].reshape(n,H)**2).mean(1))+1e-7; top=np.percentile(e,99.9); L=[]; i=12
    while i<n-12:
        if e[i]>top*.02 and e[i:i+6].max()>4*e[i-12:i].max(): k=i*H; L.append(((r['at'][k//4096]+k%4096)/sr,20*np.log10(e[i:i+24].max()))); i+=60
        else: i+=1
    return L,[a for _,a in r['ask']]
