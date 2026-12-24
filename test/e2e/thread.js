/* An ear on the sound thread itself: it cannot lose a block when the page is busy, and it knows the frame at which each block was heard.
   Beside it, every sound that the page asked for: when it was to begin, and how long before that moment it was asked. */
(() => {
  const P = AudioNode.prototype.connect, S = AudioBufferSourceNode.prototype.start, T = (window.__thread = { out: new Set(), ask: [], blocks: [], node: null });
  AudioNode.prototype.connect = function (d, ...a) { if (d === this.context.destination && this.context instanceof AudioContext && !(this instanceof ScriptProcessorNode)) T.out.add(this); return P.call(this, d, ...a); };
  AudioBufferSourceNode.prototype.start = function (t, ...a) { if (this.context instanceof AudioContext) T.ask.push([t || 0, (t || 0) - this.context.currentTime]); return S.call(this, t, ...a); };
  const WORK = `class Ear extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(4096); this.n = 0; this.f = 0; }
    process(i) { const x = i[0]; if (!this.n) this.f = currentFrame; const N = x[0] ? x[0].length : 128; for (let k = 0; k < N; k++) { let v = 0; for (const c of x) v += c[k]; this.b[this.n + k] = v / Math.max(1, x.length); } this.n += N; if (this.n >= 4096) { this.port.postMessage([this.f, this.b]); this.b = new Float32Array(4096); this.n = 0; } return true; } } registerProcessor('ear', Ear);`;
  window.__hearThread = async () => { const c = window.__ear.ctx; if (!T.node) { const u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); T.node = new AudioWorkletNode(c, 'ear', { numberOfOutputs: 0 }); for (const s of T.out) P.call(s, T.node); T.node.port.onmessage = (e) => T.blocks.push(e.data); } T.blocks = []; T.ask = []; };
  window.__takeThread = () => { const B = T.blocks, y = new Float32Array(B.length * 4096); B.forEach((b, i) => y.set(b[1], i * 4096)); const u = new Uint8Array(y.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { at: B.map((b) => b[0]), b64: btoa(s), sr: window.__ear.ctx.sampleRate, ask: T.ask }; };
})();
