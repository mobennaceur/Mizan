/* How far a hairpin in the picture reaches. The network names it and says where it opens; its two lines are then laid over the ink, and the pair that fits longest tells the end. */

export interface Reach { from: number; to: number; /** how much of the two lines was found, in dots */ fit: number }
/** I: ink from 0 to 1, W wide and H high, s dots per space. grows: it opens to the right. x: where it may begin, y: where its middle may lie, both in dots. A hairpin that goes on from the line above is open at both ends (on). Null when no pair of lines is plain enough. */
export function reach(I: Float32Array, W: number, H: number, s: number, x: [number, number], y: [number, number], grows: boolean, on = false): Reach | null {
  const ink = (X: number, Y: number) => { const r = Math.round(Y); if (X < 0 || X >= W || r < 1 || r >= H - 1) return 0; const i = r * W + X; return Math.min(1, Math.max(I[i], 0.9 * I[i - W], 0.9 * I[i + W]) / 0.42); };
  let fit = 0, from = 0, to = 0, bx = 0, by = 0, bh = 0, bk = 0;
  const lay = (x0: number, y0: number, h: number, k: number) => { // h: half its height at the left end; k: how much is gained or lost with each dot
    const X0 = Math.max(0, Math.round(x0)), tip = k < 0 ? x0 - h / k : 1e9; let sum = 0, top = 0, end = x0; for (let X = X0; X < W && X <= tip; X += 2) { const d = h + k * (X - x0); if (d > 1.2 * s) break; sum += Math.min(ink(X, y0 - d), ink(X, y0 + d)) - 0.55; if (sum > top) { top = sum; end = X; } else if (sum < top - 0.5 * s) break; }
    if (top > fit) { fit = top; from = x0; to = tip < end + 4 ? tip : end; bx = x0; by = y0; bh = h; bk = k; } };
  const span: number[] = []; for (let L = 1.3; L < 46; L *= 1.09) span.push(L * s); const open = grows ? (on ? [0.12, 0.2, 0.28, 0.36, 0.44, 0.52] : [0]) : on ? [0.12, 0.2, 0.28, 0.36, 0.44, 0.52] : [0.35, 0.45, 0.55, 0.65, 0.78, 0.92];
  for (let y0 = y[0]; y0 <= y[1]; y0++) for (let x0 = x[0]; x0 <= x[1]; x0 += 2) for (const h of open) { const X = Math.max(0, Math.round(x0 + 2)); if (h && Math.min(ink(X, y0 - h * s), ink(X, y0 + h * s)) < 0.4) continue; if (on && ink(X, y0) > 0.6) continue; for (const L of span) lay(x0, y0, h * s, ((grows ? 0.62 : -h) * s) / L); }
  if (!fit) return null; for (let r = 0; r < 2; r++) { const [cx, cy, ch, ck] = [bx, by, bh, bk]; for (const dy of [-0.5, 0, 0.5]) for (const f of [0.94, 0.97, 1, 1.03, 1.06]) for (const dh of open[0] ? [-0.6, 0, 0.6] : [0, 0.6]) lay(cx, cy + dy, Math.max(0, ch + dh), ck * f); }
  // its lines are thin, with paper on their outer sides: beams and lines of text are not
  let out = 0, n = 0; for (let X = Math.max(0, Math.round(from)); X <= to; X += 2) { const d = bh + bk * (X - bx) + 0.36 * s; n++; out += Math.max(ink(X, by - d), ink(X, by + d)); } if (n && out / n > 0.45) return null;
  return fit > (on ? 0.3 : 0.15) * s && to - from > 1.2 * s && (!on || !grows || bk * (to - from) > 0.06 * s) ? { from, to, fit } : null;
}
