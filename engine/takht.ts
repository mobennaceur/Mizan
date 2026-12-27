/* The section that plays a rhythm: who strikes what, how strongly, and how it grows. A rhythm is played in four variations, from the bare one to the full one, and it has a beginning, fills, a stop and an ending.
   The first drum has its own hand for every rhythm (TABLA); whoever plays with it follows the habits of his instrument: the riqq never stands still and breathes between two strong strokes, the big goblet drum
   comes in under the deep ones, the frame drum lets them ring. Strong and weak are far apart, for that is what makes a rhythm of a row of knocks: a light stroke lies ten decibels and more under a written one.
   A hand is written from left to right on equal parts of the cycle: D dum, T tak, K ka, S slap, F a tak with a grace note; t and k light strokes of the one hand and the other; q a quick pair. */
export type Var = 1 | 2 | 3 | 4;
/** What is played in a cycle. go: the variation itself. */
export type Part = 'go' | 'fill' | 'break' | 'intro' | 'end';
export const VARS: { id: Var; ar: string; sub: string }[] = [
  { id: 1, ar: 'تنويع 1', sub: 'هادئ: الضربات الأساسية وحولها فراغ' }, { id: 2, ar: 'تنويع 2', sub: 'يدخل الدهلة والرق، وتمتلئ المسافات' },
  { id: 3, ar: 'تنويع 3', sub: 'زخارف بين الضربات ونبض أسرع' }, { id: 4, ar: 'تنويع 4', sub: 'أغنى ما فيه: ضربات مزدوجة وصفعات' },
];
export const CUES: { id: Exclude<Part, 'go'>; ar: string; sub: string }[] = [
  { id: 'intro', ar: 'مقدمة', sub: 'دورة تمهّد وتسلّم للإيقاع' }, { id: 'fill', ar: 'قفلة', sub: 'تملأ آخر الدورة وتعود إلى الإيقاع' },
  { id: 'break', ar: 'سكتة', sub: 'ضربة واحدة ثم صمت ثم عودة' }, { id: 'end', ar: 'ختام', sub: 'قفلة ثم ضربة أخيرة، ويتوقف' },
];

/** The hand of the first drum in each of the four variations. Where there are two ways the second one answers the first. */
export const TABLA: Record<string, [string[], string[], string[], string[]]> = {
  maqsum: [['D.T...T.D...T...', 'D.T...T.D...T.tk'], ['D.T.tkT.D.tkT.tk', 'D.T.t.T.D.t.T.tk'], ['D.TktkT.DktkT.tk', 'D.T.tkTkD.tkTktk'], ['DkT.tkTkD.tkFktk', 'D.TktqT.DktqTkqk']],
  baladi: [['D.D...T.D...T...', 'D.D...T.D...T.tk'], ['D.D.tkT.D.tkT.tk', 'D.Dkt.T.D.t.T.tk'], ['D.DktkT.D.tkTktk', 'DkD.tkTkD.tkT.tk'], ['DkDktkTkDktkFktk', 'D.DktqT.DktqTkqk']],
  masmudi_saghir: [['D.D...T.D...T...', 'D.D...T.D...T.tk'], ['D.D.tkT.D.tkT.tk', 'D.D.t.T.D.tkT.tk'], ['D.DktkTkD.tkTktk', 'DkD.tkTkD.tkTktk'], ['D.DktqT.DktqTkqk', 'DkDktkTkDktkFktk']],
  saidi: [['D.T...D.D...T...', 'D.T...D.D...T.tk'], ['D.T.tkD.D.tkT.tk', 'D.T.t.D.D.t.T.tk'], ['D.TktkD.D.tkTktk', 'DkT.tkDkD.tkT.tk'], ['DkTktkDkDktkFktk', 'D.TktqD.DktqTkqk']],
  wahda: [['D.....T.....T...', 'D.....T...t.T.tk'], ['D...tkT.t.tkT.tk', 'D.t...T.t.t.T.tk'], ['D.tktkT.tktkT.tk', 'D.tkt.Tkt.tkTktk'], ['DktktkTktktkFktk', 'D.tktqT.tktqTkqk']],
  sunbati: [['D..T..T.D...T...', 'D..T..T.D...T.tk'], ['D.kT.kT.D.tkT.tk', 'D..T.kT.D.t.T.tk'], ['DtkTtkT.DktkT.tk', 'D.kTtkT.D.tkTktk'], ['DtkTtkTkDktqTkqk', 'DtkTtkTkDktkFktk']],
  wahda_kabira: [['D.....T.....T...D.......T.......', 'D.....T.....T...D.......T.....tk'], ['D...tkT...tkT.tkD...tk..T...t.tk', 'D...t.T...t.T.tkD...t.tkT...t.tk'], ['D.tktkT.tktkT.tkD.tktktkT.tkt.tk', 'D.tkt.T.tkt.T.tkD.tkt.tkT.t.tktk'], ['D.tktqT.tktqT.tkD.tktktkF.tktkqk', 'DktktkTktktkTktkD.tktktkFktktktk']],
  masmudi_kabir: [['D...D.......T...D.......T...T...', 'D...D.......T...D.......T...T.tk'], ['D...D.t.t.tkT...D...t.tkT...T.tk', 'D...D...t.tkT...D...t.t.T...T.tk'], ['D..kD.tkt.tkT.tkD.t.t.tkT.tkT.tk', 'D...D.tkt.tkT.tkD.tkt.tkT.tkT.tk'], ['D.tkD.tktktkF.tkD.tktktkT.tkTkqk', 'DktkD.tktktqT.tkD.tktktkT.tkFktk']],
  chiftetelli: [['D.....T.....T...D...D...T.......', 'D.....T.....T...D...D...T.....tk'], ['D...tkT...tkT.tkD...D.tkT...t.tk', 'D...t.T...t.T.tkD...D.t.T...t.tk'], ['D.tktkT.tktkT.tkD.tkD.tkT.tk..tk', 'D.tkt.T.tkt.T.tkD..kD.tkT.tkt.tk'], ['D.tktqT.tktqT.tkD.tkD.tkF.tktkqk', 'DktktkTktktkTktkD.tkD.tkT.tktktk']],
  malfuf: [['D..T..T.'], ['D.kT.kT.', 'D..T.kT.'], ['D.kTtkT.', 'D.kT.kTk'], ['DtkTtkTk', 'DkkTkkTk']], laff: [['D..T..TK'], ['D..T.kTK', 'D.kT..TK'], ['D.kTtkTK', 'D.kT.kTK'], ['DtkTtkTK']],
  ayyub: [['D..KD.T.'], ['D..KD.Tk', 'D..KD.T.'], ['D.tKD.Tk', 'D..KDkT.'], ['D.tKDkTk', 'DktKDtTk']], fallahi: [['DTKTD.T.'], ['DTKTD.Tk', 'DTKTD.T.'], ['DTKTDkT.', 'DTKTD.Tk'], ['DTKTDkTk']],
  khaliji: [['D..D..T.'], ['D..D.kT.', 'D..D..T.'], ['D.kD.kT.', 'D..D..Tk'], ['DtkDtkTk', 'D.kD.kTk']], karachi: [['T...T.D.'], ['T.tkT.D.', 'T.t.T.D.'], ['T.tkT.Dk', 'T.tkTkD.'], ['TktkTkDk']], fox: [['D.T.D.T.'], ['D.T.D.Tk', 'D.T.D.T.'], ['D.TkD.Tk', 'DkT.D.Tk'], ['DkTkDkTk']],
  nawari: [['T.D...T.D...T...', 'T.D...T.D...T.tk'], ['T.D.tkT.D.tkT.tk', 'T.D.t.T.D.t.T.tk'], ['T.DktkT.D.tkTktk', 'TkD.tkT.DktkT.tk'], ['TkDktkTkDktkFktk']],
  chobi: [['D.D...D.T...T...', 'D.D...D.T...T.tk'], ['D.D.tkD.T...T.tk', 'D.D.t.D.T.t.T.tk'], ['D.DktkD.T.tkT.tk', 'DkD.tkD.T.tkTktk'], ['DkDktkDkTktkFktk']], bambi: [['D.....T.....D.D.'], ['D...tkT...tkD.D.', 'D...t.T...t.D.D.'], ['D.tktkT.tktkD.D.', 'D.tkt.T.tkt.D.Dk'], ['D.tktqTktktkDkDk']],
  sudasi: [['D...T.D.D...T.D.D...T...'], ['D...T.D.D.tkT.D.D.tkT.tk', 'D...T.D.D...T.D.D.t.T.tk'], ['D.tkT.D.D.tkT.D.D.tkT.tk', 'D...TkD.D.tkTkD.D.tkT.tk'], ['D.tkTkD.DktkTkD.DktkFktk']],
  zaffa: [['D.TKT.T.D.T.T...'], ['D.TKT.T.D.T.T.tk', 'D.TKT.T.D.T.T...'], ['DkTKT.T.D.TkT.tk', 'D.TKT.TkD.T.T.tk'], ['DkTKTkTkDkTkFktk']], waltz: [['D...T...T...', 'D...T...T.tk'], ['D...T.tkT.tk', 'D...T.t.T.tk'], ['D.tkT.tkT.tk', 'D..kT.tkTktk'], ['D.tkTktkTkqk', 'DktkTktkFktk']],
  samai_thaqil: [['D.....T...D.D.T.....', 'D.....T...D.D.T...tk'], ['D...tkT...D.D.T...tk', 'D...t.T.tkD.D.T.t.tk'], ['D.tktkT.tkD.D.T.t.tk', 'D.tkt.T.tkD.DkT.tk.k'], ['D.tktqT.tkD.DkT.tkqk', 'DktktkTktkDkDkF.tktk']],
  samai_darij: [['D...T.K.T...', 'D...T.K.T.tk'], ['D...T.K.T.tk', 'D..kT.K.T.t.'], ['D.tkT.K.T.tk', 'D..kTkK.T.tk'], ['D.tkTkKkTktk']], samai_aqsaq: [['D...T.K.D...T...T...'], ['D...T.K.D...T...T.tk', 'D...T.K.D.t.T...T.tk'], ['D.tkT.K.D.tkT...T.tk', 'D..kT.K.D.tkT.t.T.tk'], ['D.tkTkK.D.tkT.tkFktk']],
  jurjina: [['D...T.T...D...T.....'], ['D...T.T.tkD...T...tk', 'D...T.T...D...T...tk'], ['D.tkT.T.tkD.tkT...tk', 'D..kT.T.tkD.tkT.t.tk'], ['D.tkTkTktkD.tkT.tktk']], yuruk: [['D.T.T.D.T...'], ['D.T.T.D.T.tk', 'D.T.T.D.T...'], ['D.TkT.D.T.tk', 'D.T.TkD.Tktk'], ['DkTkT.DkTktk']],
  sankin: [['D...T...T...D...T.......', 'D...T...T...D...T.....tk'], ['D...T...T.tkD...T...t.tk', 'D...T.t.T.tkD...T.t.t.tk'], ['D.tkT...T.tkD.tkT.tkt.tk', 'D.tkT.tkT...D.tkT.t.tktk'], ['D.tkT.tkT.tkD.tkTktktkqk']], aqsaq: [['D...T...D...T.T.T.'], ['D...T.tkD...T.T.T.', 'D...T.t.D...T.T.Tk'], ['D.tkT.tkD...T.T.Tk', 'D..kT.tkD.tkT.T.T.'], ['D.tkT.tkD.tkTkTkTk']],
  dawr_hindi: [['D.T.T.D...T...', 'D.T.T.D...T.tk'], ['D.T.T.D...T.tk', 'D.T.T.D.t.T.tk'], ['D.T.T.D.tkT.tk', 'D.TkT.D.tkT.tk'], ['DkT.TkD.tkFktk']], nawakht: [['D.......T...D.......T...T...', 'D.......T...D.......T...T.tk'], ['D...t.tkT...D...t.tkT...T.tk', 'D...t.t.T...D...t.t.T...T.tk'], ['D.t.t.tkT.tkD.t.t.tkT...T.tk', 'D...tktkT...D...tktkT.tkT.tk'], ['D.tkt.tkT.tkD.tkt.tkT.tkFktk']], thurayya: [['D...T...T.'], ['D...T..kT.', 'D...T...Tk'], ['D..kT.tkT.', 'D.tkT..kT.'], ['D.tkT.tkTk']],
  mukhammas_arabi: [['D...T...D.......T.......T...T...'], ['D...T...D...t.tkT...t.tkT...T.tk', 'D...T...D...t.t.T...t.t.T...T.tk'], ['D.tkT.tkD.t.t.tkT.t.t.tkT.tkT.tk', 'D..kT...D...tktkT...tktkT.tkT.tk'], ['D.tkT.tkD.tkt.tkT.tkt.tkT.tkFktk']],
  tn_fazzani: [['D.TTD.T.'], ['D.TTD.Tk', 'D.TTD.T.'], ['DkTTD.Tk', 'D.TTDkT.'], ['DkTTDkTk']], tn_barwal: [['D.T.D.T.'], ['D.T.D.Tk', 'D.T.D.T.'], ['D.TkD.T.', 'D.TkD.Tk'], ['DkTkD.Tk']], tn_bounawara: [['D.DT.DT.'], ['D.DT.DTk', 'D.DT.DT.'], ['DkDT.DT.', 'D.DTkDT.'], ['DkDTkDTk']], tn_dkhul: [['DD.TD.T.'], ['DD.TD.Tk', 'DD.TD.T.'], ['DDkTD.Tk', 'DD.TDkT.'], ['DDkTDkTk']],
  tn_mdawwar: [['D...T.D...T.'], ['D..kT.D...T.', 'D...T.D...T.'], ['D..kT.D..kT.', 'D...T.D.t.Tk'], ['D.tkT.D.tkTk']], dz_khlas: [['D...T.T...T.'], ['D..kT.T...T.', 'D...T.T...T.'], ['D..kT.T..kT.', 'D...T.T.t.Tk'], ['D.tkT.T.tkTk']],
  dz_rai: [['TD..T.D.TD..T.D.'], ['TD.kT.D.TD..T.D.', 'TD..T.D.TD.kT.D.'], ['TD.kT.D.TD.kT.Dk', 'TD.kT.DkTD..T.D.'], ['TDtkTkD.TDtkTkDk']], dz_allaoui: [['D.DT.DT.'], ['D.DT.DTk', 'D.DT.DT.'], ['DkDT.DT.', 'D.DTkDT.'], ['DkDTkDTk']], dz_berwali: [['T.K.T.K.D...'], ['T.K.T.K.D.tk', 'T.K.T.K.D...'], ['T.KkT.K.D.tk', 'T.K.T.KkD.t.'], ['TkKkTkK.Dktk']],
  ma_chaabi: [['T.....T.D...'], ['T..kt.T.D...', 'T...t.T.D...'], ['T..kt.T.D.tk', 'T.tkt.T.D.t.'], ['T.tktkTkDktk']], ma_gnawa: [['T...D.T.D...'], ['T...D.T.D.t.', 'T...D.T.D...'], ['T.t.D.TkD.t.', 'T...DkT.D.tk'], ['T.tkDkTkDktk']], ma_quddam: [['D...T.D...T.'], ['D..kT.D...T.', 'D...T.D..kT.'], ['D..kT.D..kT.', 'D.t.T.D..kTk'], ['D.tkT.D.tkTk']],
};

/** Which variation a cycle is played in when nobody chooses: it begins sparsely, grows through the phrases, and comes back. rich: for whoever knows the rhythm already. */
export const varOf = (ph: number, rich: boolean): Var => { const k = ((ph % 8) + 8) % 8; return (rich ? [2, 3, 3, 4, 2, 3, 4, 4] : [1, 2, 2, 3, 2, 2, 3, 3])[k] as Var; };

export interface Hit { /** which part of the cycle, counted from nought; it may lie between two */ i: number; s: string; v: number; /** it belongs to the written rhythm */ main?: boolean }
/** One cycle as the section sees it. N: its parts; ub: parts of a beat; sec: seconds of a part; S: the written strong strokes; from: the part where a fill begins (N where there is none); chance: always the same for the same cycle. */
export interface Frame { N: number; ub: number; sec: number; S: string[]; v: Var; from: number; part: Part; rise: (i: number) => number; chance: (k: number) => number }
export const strong = (c: string): boolean => c >= 'A' && c <= 'Z';
/** How many parts from a place to the next strong stroke, and from the last one, going round. */
const ahead = (S: string[], i: number): number => { for (let k = 1; k <= S.length; k++) if (strong(S[(i + k) % S.length])) return k; return S.length; };
const since = (S: string[], i: number): number => { for (let k = 1; k <= S.length; k++) if (strong(S[(i - k + S.length) % S.length])) return k; return S.length; };

/** The riqq, and the tar of the Maghreb. Between two strong strokes it breathes: the part after a strong one is hardly touched, then the fingers grow towards the next. lead: it carries the rhythm itself. */
export function jingles(F: Frame, lead: boolean): Hit[] {
  const { N, S, v, sec, ub } = F, out: Hit[] = [], slow = sec * 2 >= 0.1; if (v === 1 && !lead && F.part === 'go' && sec * 2 < 0.13) { S.forEach((c, i) => { if (strong(c)) out.push({ i, s: c === 'D' ? 'D' : c === 'T' ? 'T' : 'K', v: c === 'D' ? 0.42 : 0.46, main: true }); }); return out; }
  for (let i = 0; i < N; i++) {
    const c = S[i], on = i % 2 === 0, fill = i >= F.from; if (strong(c)) { out.push({ i, s: c === 'S' || c === 'F' ? 'T' : c, v: lead ? (c === 'D' ? (i ? 0.86 : 0.95) : c === 'T' ? 0.8 : 0.6) : c === 'D' ? (i ? 0.52 : 0.6) : c === 'T' ? 0.62 : 0.42, main: true }); continue; }
    if (fill && slow) { if (on || sec >= 0.075) out.push({ i, s: 'J', v: 0.2 + 0.55 * F.rise(i) }); continue; } if (!on && (sec < 0.08 || v === 1)) continue; if (on && !slow) continue;
    const a = since(S, i), b = ahead(S, i); let x = v === 1 ? (i % ub === 0 ? 0.3 : 0.24) : a === 1 ? 0.13 : a % 2 === 0 ? 0.34 : 0.5; if (b === 1 && a > 2) x += 0.07; if (v === 2) x *= 0.82; if (v === 4) x *= 1.08; if (!lead) x *= 0.86;
    if (v === 4 && b === 1 && a >= 4 && sec >= 0.1) { out.push({ i, s: 'j', v: x * 0.8 }, { i: i + 0.5, s: lead ? 'k' : 'j', v: x }); continue; }
    out.push({ i, s: lead ? (a % 2 ? 'k' : 't') : x > 0.4 ? 'J' : 'j', v: x });
  }
  return out;
}
/** The big goblet drum: it doubles the deep strokes from the second variation on, answers the high ones with a stopped stroke, and pushes into the next cycle. */
export function under(F: Frame): Hit[] {
  const { N, S, v, sec } = F, out: Hit[] = []; if (v === 1 && F.part === 'go') return out; let n = 0;
  for (let i = 0; i < N && i < F.from; i++) { if (S[i] === 'D') out.push({ i, s: 'D', v: n++ ? 0.72 : 0.92, main: true }); else if ((S[i] === 'T' || S[i] === 'S') && v >= 2) out.push({ i, s: v >= 4 ? 'S' : 'T', v: v === 2 ? 0.2 : 0.28, main: true }); else if (v >= 3 && sec * 2 > 0.13 && S[i] === '.' && since(S, i) === 3 && ahead(S, i) >= 2 && S[(i - 3 + N) % N] === 'D') out.push({ i, s: 'D', v: v === 4 ? 0.44 : 0.34 }); }
  if (F.from < N) { out.push({ i: F.from, s: 'D', v: 0.74, main: S[F.from] === 'D' }); const k = N - F.from; if (k >= 6 && F.chance(41) < 0.6) out.push({ i: N - 2, s: 'D', v: 0.6 }); for (let i = F.from + 1; i < N - 2; i++) if (S[i] === 'D') out.push({ i, s: 'D', v: 0.8, main: true }); } else if (v >= 3 && sec * 2 > 0.12 && S[N - 1] === '.' && (S[N - 2] === '.' || v === 4)) out.push({ i: S[N - 2] === '.' ? N - 2 : N - 1, s: 'D', v: 0.36 });
  return out;
}
/** The frame drum: deep strokes that ring, high ones laid beside them, and in the fuller variations a brush on the weak half of the beat. */
export function frame(F: Frame): Hit[] {
  const { N, S, v, sec, ub } = F, out: Hit[] = []; let d = 0; for (let i = 0; i < N; i++) { const c = S[i], fill = i >= F.from; if (c === 'D') { if (v === 1 && d++ && F.part === 'go') continue; out.push({ i, s: 'D', v: i ? 0.5 : 0.66, main: true }); } else if (strong(c)) out.push({ i, s: 'T', v: v === 1 ? 0.28 : 0.4, main: true }); else if (fill && i >= N - 3 && i % 2 === 0 && sec >= 0.06) out.push({ i, s: 'T', v: 0.3 + 0.25 * F.rise(i) }); else if (v >= 3 && ub >= 2 && i % ub === ub / 2 && sec * 2 >= 0.12) out.push({ i, s: 'K', v: 0.24 }); }
  return out;
}
/** The heavy drum of weddings and of the dabke: deep strokes with the stick, and the thin one running on the other side. */
export function great(F: Frame, own: boolean): Hit[] {
  const { N, S, v, sec } = F, out: Hit[] = []; for (let i = 0; i < N; i++) { const c = S[i], fill = i >= F.from; if (c === 'D') out.push({ i, s: 'D', v: i ? 0.76 : 0.92, main: true }); else if (strong(c)) { if (v > 1 || own) out.push({ i, s: 'T', v: 0.46, main: true }); } else if (i % 2 === 0 && sec * 2 >= 0.1 && (fill || (v >= 3 && !own && F.chance(60 + i) < (v === 4 ? 0.85 : 0.6)))) out.push({ i, s: 't', v: fill ? 0.24 + 0.4 * F.rise(i) : 0.2 }); }
  return out;
}
/** Finger cymbals and the iron clappers: their own written part, lighter on the weak places, and a little more when it is full. */
export function metal(F: Frame, given: string[]): Hit[] { const { N, v, ub, sec } = F, out: Hit[] = []; if (v === 1 && F.part === 'go') return given.flatMap((c, i) => (c === 'o' ? [{ i, s: 'o', v: 0.5, main: true }] : [])); for (let i = 0; i < N; i++) { const c = given[i]; if (c !== '.') out.push({ i, s: c, v: (c === 'o' ? 0.7 : 0.48) * (i % ub === 0 ? 1 : 0.8), main: true }); else if (i % 2 === 0 && sec * 2 >= 0.1 && (i >= F.from || v >= 3) && F.chance(80 + i) < (i >= F.from ? 0.8 : 0.45)) out.push({ i, s: 'x', v: 0.3 }); } return out; }
/** Hands: where they are written, from the second variation on; in a fill they clap the weak halves. */
export function hands(F: Frame, given: string[]): Hit[] { const { N, v, ub } = F, out: Hit[] = []; for (let i = 0; i < N; i++) { if (given[i] === 'X') { if (v > 1 || F.part !== 'go') out.push({ i, s: 'X', v: v === 2 ? 0.6 : 0.76, main: true }); } else if (i >= F.from && ub >= 2 && i % ub === ub / 2 && F.chance(90 + i) < 0.7) out.push({ i, s: 'X', v: 0.46 + 0.25 * F.rise(i) }); } return out; }
/** Small drums that chatter beside the first one: the pair of kettledrums, the clay drums. */
export function chatter(F: Frame): Hit[] { const { N, S, v, sec, ub } = F, out: Hit[] = []; for (let i = 0; i < N; i++) { const c = S[i]; if (strong(c)) out.push({ i, s: c === 'D' ? 'D' : 'T', v: c === 'D' ? 0.6 : 0.46, main: true }); else if (i % 2 === 0 && sec * 2 >= 0.1 && (v >= 3 || i >= F.from || (v === 2 && i % ub !== 0))) out.push({ i, s: 'T', v: i >= F.from ? 0.24 + 0.32 * F.rise(i) : 0.2 }); } return out; }
/** A shaken gourd: every eighth, and the sixteenths between when there is time for them. */
export function gourd(F: Frame): Hit[] { const { N, v, sec, ub } = F, out: Hit[] = []; for (let i = 0; i < N; i++) { const on = i % 2 === 0; if (on ? sec * 2 < 0.09 : sec < 0.085 || v === 1) continue; out.push({ i, s: 'x', v: (i % ub === 0 ? 0.5 : on ? 0.66 : 0.3) * (i >= F.from ? 1 + 0.4 * F.rise(i) : 1) }); } return out; }

/** Fills of the first drum, by the number of parts they take. Every one of them leads to a strong first beat. The bare variations take the first three of a row, which only turn the corner; whoever asks for a fill gets one of the others. */
export const TURNS: Record<number, string[]> = { 2: ['Tk', 'tk', 'TT'], 3: ['T.k', 'Tkt', 'tkT', 'TkT'], 4: ['T.tk', 'tkTk', 'T.TT', 'TkTk', 'TkTT', 'qkTk'], 6: ['T..Tkt', 'T.tkTk', 'T.T.TT', 'TkTkTk', 'TktTkt', 'TktkTT', 'qkTkTT'], 8: ['T...tkTk', 'T.tkT.tk', 'T..T..Tk', 'TkTkTkTk', 'DkTkDkTk', 'TktTktTk', 'tktkTkTT', 'T.qkT.qq', 'TktkTTkk', 'qktkTkTT'], 12: ['T.tkT.tkTkTk', 'T..T..T..Tkt', 'D.TkD.TkT.tk', 'TktTktTktTkT', 'DkTkDkTkTkTT', 'TktkTktkTkTT'] };
/** After the stop: the hand that brings the rhythm back, on the last parts of the cycle. */
export const BACK: Record<number, string[]> = { 2: ['Tk'], 3: ['Ttk'], 4: ['T.tk', 'tkTk', '.TTk'], 6: ['T.tkTk', '...Tkt'] };
