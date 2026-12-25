/* The microphone: long frames for the tuner, and recording of a take or a rhythm. */
import { ac, audioSession, unlock } from './core.ts';
const HERE = 'تطبيق Claude على الهاتف لا يعطي هذه الصفحة الميكروفون. الموالف الحي والتسجيل المباشر يعملان في نسخة ميزان المثبتة. هنا استعمل تسجيلاً جاهزاً من الهاتف. إن كنت في متصفح وظهر طلب الإذن فوافق ثم أعد المحاولة.', inClaude = () => typeof (globalThis as any).claude?.use === 'function';
export const MIC_ERR: Record<string, string> = { NotAllowedError: 'لم يُسمح باستعمال الميكروفون. افتح إعدادات الآيفون، ثم التطبيق أو Safari، وفعّل الميكروفون.', NotFoundError: 'لا يوجد ميكروفون متاح.', NotReadableError: 'الميكروفون مستعمل في تطبيق آخر. أغلقه ثم أعد المحاولة.', SecurityError: 'هذه الصفحة لا تسمح بالميكروفون. افتح ميزان من نسخته المثبتة.', none: 'هذا المتصفح لا يتيح الميكروفون هنا. افتح ميزان من نسخته المثبتة.' };
export const CAM_ERR: Record<string, string> = { NotAllowedError: 'لم يُسمح باستعمال الكاميرا والميكروفون. افتح إعدادات الجهاز، ثم المتصفح أو التطبيق، وفعّلهما.', NotFoundError: 'لا توجد كاميرا متاحة على هذا الجهاز. اختر فيديو جاهزاً.', NotReadableError: 'الكاميرا مستعملة في تطبيق آخر. أغلقه ثم أعد المحاولة.', OverconstrainedError: 'الكاميرا المطلوبة غير متاحة. جرّب الأخرى.', none: 'هذا المتصفح لا يفتح الكاميرا هنا. صوّر بتطبيق الكاميرا ثم اختر الفيديو.' };
export class Mic {
  stream: MediaStream | null = null; an: AnalyserNode | null = null; private src: MediaStreamAudioSourceNode | null = null; private rec: MediaRecorder | null = null; private parts: Blob[] = []; frame: Float32Array = new Float32Array(16384); film = false; private seen = 0;
  /** Raw sound: the phone's voice processing would bend pitches and cut the decay of the strings. */
  async open(size = 16384, cam?: 'user' | 'environment'): Promise<void> {
    const md = navigator.mediaDevices; if (!md?.getUserMedia) throw Object.assign(new Error(MIC_ERR.none), { name: 'none' }); audioSession('play-and-record'); const c = await unlock();
    try { this.stream = await md.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } as any, ...(cam ? { video: { facingMode: cam, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } } : {}) }); } catch (e: any) { audioSession('playback'); throw new Error(inClaude() && e?.name !== 'NotReadableError' ? HERE : cam ? CAM_ERR[e?.name] || CAM_ERR.none : MIC_ERR[e?.name] || MIC_ERR.none); } this.film = !!cam;
    this.frame = new Float32Array(size); this.lead(c);
  }
  /** Leads the microphone into the output's clock, and again when the output had to be made anew. */
  private lead(c: AudioContext) { this.src?.disconnect(); this.src = c.createMediaStreamSource(this.stream!); this.an = c.createAnalyser(); this.an.fftSize = this.frame.length; this.an.smoothingTimeConstant = 0; this.src.connect(this.an); this.seen = 0; }
  /** Does sound still arrive? */
  get alive() { return !!this.stream && this.stream.getTracks().every((t) => t.readyState === 'live' && !t.muted); }
  get fs() { return ac().sampleRate; }
  read(): Float32Array { if (this.src && this.stream && this.src.context !== ac()) this.lead(ac()); this.an!.getFloatTimeDomainData(this.frame as any); return this.frame; }
  /** The sound that has arrived since the last call, without a gap as long as the calls come often enough. */
  fresh(): Float32Array { const c = ac(), now = Math.round(c.currentTime * c.sampleRate), n = this.seen ? Math.min(this.frame.length, now - this.seen) : 0; this.seen = now; if (n <= 0) return new Float32Array(0); return this.read().slice(this.frame.length - n); }
  level(): number { if (!this.an) return -90; const x = this.read(), n = 1024; let s = 0; for (let i = x.length - n; i < x.length; i++) s += x[i] * x[i]; return 10 * Math.log10(s / n + 1e-9); }
  startRec() { const R = (globalThis as any).MediaRecorder; if (!R || !this.stream) throw new Error('هذا المتصفح لا يسجّل الصوت. سجّل بتطبيق الكاميرا أو المذكرات الصوتية ثم ارفع الملف.'); const type = (this.film ? ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']).find((t) => R.isTypeSupported?.(t)); this.parts = []; this.rec = new R(this.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 192000, ...(this.film ? { videoBitsPerSecond: 5000000 } : {}) }); this.rec!.ondataavailable = (e) => { if (e.data?.size) this.parts.push(e.data); }; this.rec!.start(1000); }
  stopRec(): Promise<Blob> { return new Promise((res) => { const r = this.rec; if (!r) return res(new Blob()); const done = () => res(new Blob(this.parts, { type: (r.mimeType || (this.film ? 'video/mp4' : 'audio/mp4')).split(';')[0] })); if (r.state === 'inactive') return done(); r.onstop = done; r.stop(); }); }
  close() { try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch { /* stopped */ } this.src?.disconnect(); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.src = null; this.an = null; this.rec = null; audioSession('playback'); }
}
