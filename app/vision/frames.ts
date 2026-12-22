/* Single pictures out of a film, for the still in the lists and for the hands. An iPhone reports only the measures of a film at first:
   it gives a picture after it has been asked for a moment, and some films only after they have run for an instant. */
export class Film {
  v: HTMLVideoElement; private u: string; private woken = false;
  constructor(f: Blob) { this.u = URL.createObjectURL(f); const v = (this.v = document.createElement('video')); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = this.u; }
  private ev(n: string, ms: number) { const v = this.v; return new Promise<boolean>((r) => { const t = setTimeout(() => r(false), ms), end = (ok: boolean) => () => { clearTimeout(t); r(ok); }; v.addEventListener(n, end(true), { once: true }); v.addEventListener('error', end(false), { once: true }); }); }
  /** Opens the film. False when this phone cannot show it. */
  async open(ms = 12000): Promise<boolean> { if (this.v.readyState < 1 && !(await this.ev('loadedmetadata', ms))) return false; return this.v.videoWidth > 0; }
  get w() { return this.v.videoWidth; } get h() { return this.v.videoHeight; } get duration() { return isFinite(this.v.duration) ? this.v.duration : 0; }
  private async wake() { this.woken = true; try { await Promise.race([this.v.play(), new Promise((r) => setTimeout(r, 3000))]); } catch { /* not allowed here */ } this.v.pause(); }
  /** Goes to a moment. False when the phone does not get there. */
  async at(t: number, ms = 4000): Promise<boolean> {
    const go = () => { const s = this.ev('seeked', ms); this.v.currentTime = Math.max(0, Math.min(t, (this.duration || t) - 0.05)); return s; };
    if (await go()) return true; if (this.woken) return false; await this.wake(); return go();
  }
  /** Draws the moment. The first picture is looked at: when it is empty the film is run for an instant and asked again. */
  async draw(g: CanvasRenderingContext2D, w: number, h: number) { g.drawImage(this.v, 0, 0, w, h); if (this.woken) return; this.woken = true; const d = g.getImageData(0, 0, w, h).data; let full = false; for (let i = 0; i < d.length && !full; i += 4 * 97) full = d[i] + d[i + 1] + d[i + 2] > 12; if (full) return; const t = this.v.currentTime; await this.wake(); if (await this.at(t)) g.drawImage(this.v, 0, 0, w, h); }
  close() { const v = this.v; v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(this.u); }
}
