/* Single pictures out of a film, for the still in the lists and for the hands.
   What an iPhone needs, found by trying (test/ios/selfcheck.js keeps checking it): the file must say what it is; the film must be in the page, loaded and run for an instant
   before the first jump; a film that once fails to jump never recovers and is opened anew; and the picture can arrive a little after the phone reports the jump. */
import { typed } from '../media.ts';
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export class Film {
  v!: HTMLVideoElement; private f: Blob; private u = ''; private tiny = document.createElement('canvas'); private seen = ''; private seenAt = -9; private shown = -9; private tells = false; private silent = 0; private mute = false; private young = 0;
  constructor(f: Blob & { name?: string }) { this.f = typed(f); this.tiny.width = 32; this.tiny.height = 18; }
  private ev(n: string, ms: number) { const v = this.v; this.mute = false; return new Promise<boolean>((r) => { const t = setTimeout(() => { this.mute = true; r(false); }, ms), end = (ok: boolean) => () => { clearTimeout(t); r(ok); }; v.addEventListener(n, end(true), { once: true }); v.addEventListener('error', end(false), { once: true }); }); }
  /** Phones that name the moment of every picture they put on show are believed; the others are watched for a picture that changes. */
  private watch() { const v = this.v as any; this.shown = -9; this.tells = !!v.requestVideoFrameCallback && this.silent < 3; if (!this.tells) return; const f = (_: number, m: { mediaTime: number }) => { if (this.v !== v) return; this.shown = m.mediaTime; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
  private drop() { const v = this.v; if (!v) return; v.pause(); v.removeAttribute('src'); v.load(); v.remove(); const u = this.u; setTimeout(() => URL.revokeObjectURL(u), 5000); }
  /** Opens the film, or opens it anew. A phone that has only just woken its film player can say nothing for a long while: it is asked a second time, and given longer. False when this phone cannot show it. */
  async open(ms = 9000): Promise<boolean> { return (await this.once(ms)) || (this.mute && this.once(2 * ms)); }
  private async once(ms: number): Promise<boolean> {
    this.drop(); const v = (this.v = document.createElement('video')); v.muted = true; v.playsInline = true; v.preload = 'auto'; for (const a of ['muted', 'playsinline']) v.setAttribute(a, ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none';
    document.body.appendChild(v); this.u = URL.createObjectURL(this.f); const known = this.ev('loadedmetadata', ms); v.src = this.u; v.load(); if (!(await known) || !v.videoWidth) return false; this.watch();
    try { await Promise.race([v.play(), wait(2000)]); } catch { /* saving power: jumps may work all the same */ } v.pause();
    // the pictures of that instant may still arrive: the last of them is the one to remember
    let s = this.sign(); for (let k = 0, same = 0; k < 10 && same < 2; k++) { await wait(30); const n = this.sign(); same = n === s ? same + 1 : 0; s = n; } this.seen = s; this.seenAt = v.currentTime; this.young = 0; return true;
  }
  get w() { return this.v.videoWidth; } get h() { return this.v.videoHeight; } get duration() { return isFinite(this.v?.duration) ? this.v.duration : 0; }
  /** Goes to a moment. False when the phone does not get there. */
  async at(t: number, ms = 2500): Promise<boolean> { for (let k = 0; ; k++) { const s = this.ev('seeked', ms); this.shown = -9; this.v.currentTime = Math.max(0, Math.min(t, (this.duration || t) - 0.05)); if (await s) return true; if (k > 1 || !(await this.open())) return false; } }
  /** A few dots of the picture on show, to tell one picture from the next. The sheet is one that is read often: another kind is kept by the graphics part of the machine, and some Safari cannot read it back at all. */
  private sign(): string { const q = this.tiny.getContext('2d', { willReadFrequently: true })!; q.drawImage(this.v, 0, 0, 32, 18); const d = q.getImageData(0, 0, 32, 18).data; let s = ''; for (let i = 0; i < d.length; i += 12) s += String.fromCharCode(d[i] + 1, d[i + 1] + 1); return s; }
  /** Draws the moment. The picture counts once the phone names its moment; when it is still the last picture then, the new one is given a tenth of a second to arrive. After opening, a film player is ahead of its own pictures: the first ones count only when they no longer change. Where the phone names nothing, a picture equal to the last one is not believed at once: the new one may still be on its way, and a slow phone
      is asked for the moment a second time. False when it is not certain that the picture belongs to the moment. */
  async draw(g: CanvasRenderingContext2D, w: number, h: number): Promise<boolean> {
    const t = this.v.currentTime, t0 = performance.now(), names = this.tells; let s = '', sure = false, asked = 0, same = 0; const young = this.young++ < 4;
    for (let k = 0; ; k++) {
      s = this.sign(); const told = Math.abs(this.shown - t) < 0.07, past = performance.now() - t0, other = s !== this.seen || Math.abs(t - this.seenAt) < 0.012; if (told) this.silent = 0; if ((told && (other || ++same > 3)) || (other && (!this.tells || past > 700))) { sure = true; if (!told && this.tells && ++this.silent >= 3) this.tells = false; if (young) for (let q = 0, calm = 0; q < 12 && calm < 3; q++) { await wait(40); const n = this.sign(); calm = n === s ? calm + 1 : 0; s = n; } break; } // a phone that stops naming its pictures is no longer waited for
      if (past > (this.tells ? 1600 : 420)) { if (this.tells && ++this.silent >= 3) this.tells = false; break; } if (past > 260 * (asked + 1) && asked < 2) { asked++; const e = this.ev('seeked', 700); this.v.currentTime = t + 0.002 * asked; await e; } else await wait(k < 2 ? 25 : 50);
    }
    this.seen = s; this.seenAt = t; g.drawImage(this.v, 0, 0, w, h); return sure || !names;
  }
  close() { this.drop(); }
}
