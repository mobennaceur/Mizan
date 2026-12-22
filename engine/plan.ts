/* A daily programme built from what the archive holds. It works without any connection; Claude can refine it when it is available. */
import type { Drill } from './drills.ts';
import { type TakeRec, faults, ladder, spots } from './progress.ts';

export type StepGo = { to: 'tuner' } | { to: 'metro'; bpm: number } | { to: 'rhythm'; id: string; bpm?: number } | { to: 'drill'; id: string } | { to: 'play'; pid: string; from?: number; until?: number; bpm?: number } | { to: 'studio'; pid?: string } | { to: 'pieces' };
export interface PlanStep { min: number; title: string; why: string; go: StepGo; done?: boolean }
export interface DayPlan { id: string; ts: number; min: number; steps: PlanStep[]; by: 'local' | 'claude'; note?: string; upd?: number }
export interface PlanInput { minutes: number; takes: TakeRec[]; drills: Drill[]; pieces: { id: string; title: string; bpm: number; bars: number }[]; now?: number }

export function dailyPlan(o: PlanInput): DayPlan {
  const now = o.now ?? Date.now(), M = Math.max(10, o.minutes), steps: PlanStep[] = [], left = () => M - steps.reduce((s, x) => s + x.min, 0);
  steps.push({ min: 2, title: 'دوزن العود', why: 'كل قياس بعده يعتمد على ضبط الأوتار', go: { to: 'tuner' } });
  const real = o.takes.filter((t) => !t.drill).sort((a, b) => b.ts - a.ts), last = real[0], piece = last ? o.pieces.find((p) => p.id === last.pid) : o.pieces[0], open = o.drills.filter((d) => d.status !== 'done').sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.ts - a.ts);
  if (!piece && !open.length) { steps.push({ min: Math.min(8, left() - 2), title: 'نقر متساوٍ على وتر مطلق', why: 'نازلة وصاعدة على 60، حتى تتساوى القوة', go: { to: 'metro', bpm: 60 } }); steps.push({ min: left(), title: 'أضف أول مقطوعة', why: 'ارفع صورة نوطة أو ملفًا، وابدأ منه', go: { to: 'pieces' } }); return done(); }
  if (M >= 20) steps.push({ min: 3, title: 'تسخين الريشة', why: 'نقر متناوب على وتر واحد مع المترونوم', go: { to: 'metro', bpm: 60 } });
  open.slice(0, M >= 30 ? 3 : 2).forEach((d) => { const m = Math.max(3, Math.min(8, Math.round(M * 0.2))); if (left() > 6) steps.push({ min: Math.min(m, left() - 5), title: d.title, why: 'على سرعة ' + d.bpm + '، والهدف ' + d.goal.ar, go: { to: 'drill', id: d.id } }); });
  if (piece) {
    const sp = last ? spots(o.takes, piece.id).filter((s) => s.state === 'rep' || s.state === 'new') : [], L = last ? ladder(o.takes, piece.id) : null, bpm = L && L.next ? Math.min(L.next, piece.bpm) : Math.round((piece.bpm * 0.75) / 5) * 5;
    if (sp[0] && left() > 7) { const a = Math.max(1, sp[0].mi), b = Math.min(piece.bars, sp[0].mi + 2); steps.push({ min: Math.min(6, left() - 5), title: 'المازورات ' + a + ' إلى ' + b + ' من ' + piece.title, why: sp[0].cause, go: { to: 'play', pid: piece.id, from: a, until: b, bpm: Math.max(40, Math.round((bpm * 0.8) / 5) * 5) } }); }
    if (left() > 5) steps.push({ min: left() - 4, title: piece.title + ' كاملة', why: 'على سرعة ' + bpm + ' مع الإيقاع', go: { to: 'play', pid: piece.id, bpm } });
    if (left() > 0) steps.push({ min: left(), title: last ? 'سجّل وقارن بآخر تسجيل' : 'سجّل أول تقييم', why: last ? 'آخر علامة ' + (last.sm?.score ?? '') : 'يصير نقطة البداية لقياس تطورك', go: { to: 'studio', pid: piece.id } });
  }
  if (left() > 0) steps[steps.length - 1].min += left(); return done();
  function done(): DayPlan { return { id: 'day-' + new Date(now).toISOString().slice(0, 10), ts: now, min: M, steps: steps.filter((s) => s.min > 0), by: 'local' }; }
}
export { faults };
