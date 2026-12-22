/* The Arabic maqamat as the window shows them: ajnas with their intervals in several tuning systems, maqamat built from ajnas for the way up
   and the way down, any tonic, the traditional names of the degrees, and the relations between maqamat. Nothing is rounded to twelve equal notes. */
import { type Acc, type Step, AR_ACC, AR_STEP, STEP_IDX, STEP_SEMI, noteName, pitchSettings } from './score.ts';
import type { Course } from './tuner.ts';

/* ---------- tuning systems ---------- */
export type SysId = 'q24' | 'mashriq' | 'zalzal' | 'turk';
export interface Sys { id: SysId; ar: string; note: string; /** how far a half-flat stands below the natural, in cents */ half: number }
const K = 1200 / 53; // the Holdrian comma of Turkish theory
export const SYSTEMS: Sys[] = [
  { id: 'q24', ar: 'أرباع متساوية', half: 50, note: 'المرجع الحديث في الكتب العربية: الديوان 24 ربعاً متساوياً، والربع 50 سنتاً.' },
  { id: 'mashriq', ar: 'عزف مشرقي تقريبي', half: 45, note: 'قيم وسطية متداولة: سيكاه الراست أعلى قليلاً، وثانية البياتي أخفض، وحجاز أضيق. تختلف من عازف إلى آخر، فاضبطها بأذنك.' },
  { id: 'zalzal', ar: 'فيثاغوري بوسطى زلزل', half: 45.5, note: 'الأبعاد من سلسلة الخامسات، والثالثة الوسطى 27/22 كما وصفها الفارابي عن زلزل.' },
  { id: 'turk', ar: 'تركي، 53 كوما', half: 22.6, note: 'التدوين التركي الحديث. السيكاه فيه أعلى، والعازفون يخفضون ثانية العشاق أكثر مما تقوله النظرية.' },
];
export const sysById = (id: string): Sys => SYSTEMS.find((s) => s.id === id) || SYSTEMS[0];

/* ---------- ajnas ---------- */
export interface Jins { id: string; ar: string; /** steps in quarter tones */ q: number[]; c: Record<SysId, number[]>; ear: string }
const T = 203.9, P4 = 498, P5 = 702, L = 90.2; // tone, fourth, fifth and limma of the chain of fifths
/** Cumulative cents of each degree, from the first one (0). The equal system follows from the quarter tones. */
const J = (id: string, ar: string, q: number[], mashriq: number[], zalzal: number[], turk: number[], ear: string): Jins => ({ id, ar, q, ear, c: { q24: q.reduce<number[]>((a, x) => [...a, a[a.length - 1] + x * 50], [0]), mashriq: [0, ...mashriq], zalzal: [0, ...zalzal], turk: [0, ...turk.reduce<number[]>((a, x) => [...a, (a[a.length - 1] || 0) + x * K], [])] } });
export const AJNAS: Jins[] = [
  J('rast', 'راست', [4, 3, 3, 4], [200, 355, P4, P5], [T, 354.5, P4, P5], [9, 8, 5, 9], 'ثالثته بين الصغيرة والكبيرة. اسمعها وحدها فوق القرار حتى تثبت في أذنك.'),
  J('bayati', 'بياتي', [3, 3, 4, 4], [143, 295, P4, P5], [150.6, 294.1, P4, P5], [8, 5, 9, 9], 'ثانيته نصف مخفوضة، فتقترب من القرار أكثر من الثانية الكاملة.'),
  J('saba', 'صبا', [3, 3, 2], [143, 295, 396], [150.6, 294.1, 384.4], [8, 5, 5], 'رابعته مخفوضة قريبة من ثالثته، فلا تكتمل الرابعة التامة.'),
  J('hijaz', 'حجاز', [2, 6, 2, 4], [112, 386, P4, P5], [L, 407.8, P4, P5], [5, 12, 5, 9], 'مسافة واسعة بين الثانية والثالثة، نحو صوت ونصف.'),
  J('nahawand', 'نهاوند', [4, 2, 4, 4], [200, 296, P4, P5], [T, 294.1, P4, P5], [9, 4, 9, 9], 'ثالثته صغيرة، قريب من أول السلم الصغير.'),
  J('kurd', 'كرد', [2, 4, 4, 4], [96, 296, P4, P5], [L, 294.1, P4, P5], [4, 9, 9, 9], 'يبدأ بنصف صوت ثم صوتين كاملين.'),
  J('ajam', 'عجم', [4, 4, 2, 4], [200, 394, P4, P5], [T, 407.8, P4, P5], [9, 9, 4, 9], 'ثالثته كبيرة، قريب من أول السلم الكبير.'),
  J('jiharkah', 'جهاركاه', [4, 4, 2, 4], [200, 380, P4, P5], [T, 407.8, P4, P5], [9, 8, 5, 9], 'كالعجم، لكن ثالثته تُعزف أخفض قليلاً.'),
  J('nikriz', 'نكريز', [4, 2, 6, 2], [200, 304, 590, P5], [T, 294.1, 611.7, P5], [9, 5, 12, 5], 'خمس نغمات: ثالثة صغيرة ثم رابعة مرفوعة تدفع إلى الخامسة.'),
  J('sikah', 'سيكاه', [3, 4], [143, 347], [143.5, 347.4], [5, 9], 'ثلاث نغمات، وقراره نفسه نصف مخفوض.'),
  J('mustaar', 'مستعار', [5, 2], [245, 347], [257.2, 347.4], [9, 5], 'كالسيكاه مع ثانية مرفوعة تقترب من الثالثة.'),
  J('zamzam', 'صبا زمزم', [2, 4, 2], [96, 296, 396], [L, 294.1, 384.4], [4, 9, 4], 'كرد برابعة مخفوضة.'),
];
export const jinsById = (id: string): Jins => AJNAS.find((j) => j.id === id)!;

/* ---------- maqamat ---------- */
/** A jins inside a maqam: which one, the degree it starts on (1 = tonic), and how many notes of it are used. */
export type Part = [jins: string, deg: number, n: number];
export interface MaqamInfo {
  id: string; ar: string; family: string; home: { step: Step; acc: Acc; oct: number };
  up: Part[]; down?: Part[]; ghammaz: number; second?: number; /** other ajnas often visited, and where */ visits: Part[];
  sign: string; sayr: string; moves: { to: string; how: string }[]; also?: string;
}
const M = (id: string, ar: string, family: string, home: [Step, Acc, number], up: Part[], down: Part[] | null, ghammaz: number, visits: Part[], sign: string, sayr: string, moves: [string, string][], more: Partial<MaqamInfo> = {}): MaqamInfo => ({ id, ar, family, home: { step: home[0], acc: home[1], oct: home[2] }, up, down: down || undefined, ghammaz, visits, sign, sayr, moves: moves.map(([to, how]) => ({ to, how })), ...more });
export const FAMILIES = ['راست', 'بياتي', 'صبا', 'حجاز', 'نهاوند', 'نوا أثر', 'عجم', 'كرد', 'سيكاه'];
export const MAQAMS: MaqamInfo[] = [
  M('rast', 'راست', 'راست', ['C', 0, 4], [['rast', 1, 5], ['rast', 5, 4]], [['rast', 1, 5], ['nahawand', 5, 4]], 5, [['hijaz', 5, 4], ['bayati', 5, 4], ['saba', 2, 4]], 'ثالثة وسابعة نصف مخفوضتين، والسابعة تنزل إلى بيمول في الهبوط.', 'يبدأ اللحن حول القرار، ثم يصعد إلى الغماز على الخامسة، ويعود فيقفل على القرار.', [['suznak', 'اجعل الجنس على الخامسة حجازاً'], ['bayati', 'اقفل على الثانية بدل القرار'], ['nahawand', 'أنزل الثالثة إلى بيمول على القرار نفسه'], ['sikah', 'اقفل على الثالثة']]),
  M('suznak', 'سوزناك', 'راست', ['C', 0, 4], [['rast', 1, 5], ['hijaz', 5, 4]], null, 5, [['rast', 5, 4], ['nahawand', 5, 4]], 'راست في الأصل، وحجاز على الخامسة.', 'يُعرَض الراست أولاً، ثم يظهر الحجاز على الخامسة ويعود إلى الراست.', [['rast', 'أعد السادسة طبيعية'], ['huzam', 'اقفل على الثالثة'], ['hijazkar', 'اجعل الأصل حجازاً أيضاً']]),
  M('nairuz', 'نيروز', 'راست', ['C', 0, 4], [['rast', 1, 5], ['bayati', 5, 4]], null, 5, [['rast', 5, 4]], 'راست في الأصل، وبياتي على الخامسة.', 'كالراست، مع إبراز السادسة نصف المخفوضة حول الغماز.', [['rast', 'ارفع السادسة إلى الطبيعية'], ['suznak', 'اجعل الجنس على الخامسة حجازاً']]),
  M('mahur', 'ماهور', 'راست', ['C', 0, 4], [['rast', 1, 5], ['ajam', 5, 4]], [['rast', 1, 5], ['nahawand', 5, 4]], 5, [['rast', 5, 4]], 'راست في الأصل مع سابعة طبيعية في الصعود.', 'يبدأ غالباً من الجواب نازلاً إلى الغماز ثم القرار.', [['rast', 'أنزل السابعة نصفاً']]),
  M('bayati', 'بياتي', 'بياتي', ['D', 0, 4], [['bayati', 1, 4], ['rast', 4, 5]], [['bayati', 1, 4], ['nahawand', 4, 5]], 4, [['hijaz', 4, 5], ['ajam', 6, 3], ['saba', 1, 4]], 'الثانية نصف مخفوضة، والسادسة بيمول في الهبوط.', 'يبدأ من القرار أو من تحته بنغمة، ويرتاح طويلاً على الرابعة قبل العودة.', [['shuri', 'اجعل الجنس على الرابعة حجازاً'], ['husayni', 'انقل الغماز إلى الخامسة'], ['saba', 'أنزل الرابعة'], ['rast', 'اقفل على الدرجة تحت القرار']]),
  M('husayni', 'حسيني', 'بياتي', ['D', 0, 4], [['bayati', 1, 5], ['bayati', 5, 4]], [['bayati', 1, 4], ['nahawand', 4, 5]], 5, [['rast', 4, 5]], 'بياتي يتركز على الخامسة، وعليها بياتي آخر.', 'يبدأ من الخامسة ويدور حولها، ثم ينزل إلى القرار.', [['bayati', 'أعد الغماز إلى الرابعة'], ['muhayyar', 'ابدأ من الجواب']]),
  M('muhayyar', 'محيّر', 'بياتي', ['D', 0, 4], [['bayati', 1, 4], ['rast', 4, 5]], [['bayati', 1, 4], ['nahawand', 4, 5]], 4, [['bayati', 8, 4], ['bayati', 5, 4]], 'نغمات البياتي نفسها، لكن اللحن يبدأ من الجواب.', 'يبدأ من الجواب وما فوقه، ثم يهبط متدرجاً إلى القرار.', [['bayati', 'ابدأ من القرار'], ['husayni', 'أطل الوقوف على الخامسة']]),
  M('shuri', 'بياتي شوري', 'بياتي', ['D', 0, 4], [['bayati', 1, 4], ['hijaz', 4, 5]], null, 4, [['nahawand', 4, 5], ['rast', 7, 2]], 'بياتي في الأصل، وحجاز على الرابعة.', 'يُعرَض البياتي، ثم يُلوَّن بالحجاز من الرابعة ويعود.', [['bayati', 'أعد السادسة إلى حالها'], ['suznak', 'اقفل على الدرجة تحت القرار'], ['huzam', 'اقفل على الثانية']], { also: 'يسمى قارجغار في التركية' }),
  M('saba', 'صبا', 'صبا', ['D', 0, 4], [['saba', 1, 3], ['hijaz', 3, 4], ['ajam', 6, 3]], null, 3, [['ajam', 6, 3], ['bayati', 1, 4]], 'الرابعة مخفوضة، والغماز على الثالثة، والجواب لا يطابق القرار دائماً.', 'يبقى اللحن بين القرار والسادسة، ويرتاح على الثالثة، وينزل إلى القرار بخطوات صغيرة.', [['bayati', 'أعد الرابعة إلى الطبيعية'], ['ajam', 'استقر على السادسة'], ['hijaz', 'اجعل الأصل حجازاً على القرار نفسه']]),
  M('zamzam', 'صبا زمزم', 'صبا', ['D', 0, 4], [['zamzam', 1, 3], ['hijaz', 3, 4], ['ajam', 6, 3]], null, 3, [['kurd', 1, 4]], 'كالصبا، لكن الثانية بيمول كاملة فلا أرباع في أصله.', 'كالصبا: يدور حول الثالثة وينزل إلى القرار.', [['saba', 'ارفع الثانية ربعاً'], ['kurd', 'أعد الرابعة إلى الطبيعية']]),
  M('hijaz', 'حجاز', 'حجاز', ['D', 0, 4], [['hijaz', 1, 4], ['rast', 4, 5]], [['hijaz', 1, 4], ['nahawand', 4, 5]], 4, [['bayati', 5, 4], ['hijaz', 5, 4], ['kurd', 5, 4]], 'مسافة واسعة بين الثانية والثالثة، والسادسة نصف مخفوضة صعوداً وبيمول هبوطاً.', 'يبدأ قرب القرار أو من الرابعة، ويقف عليها، ثم ينزل عبر المسافة الواسعة.', [['shahnaz', 'اجعل الجنس على الخامسة حجازاً'], ['bayati', 'أنزل الثالثة وارفع الثانية ربعاً'], ['nahawand', 'استقر على الرابعة']]),
  M('hijazkar', 'حجازكار', 'حجاز', ['C', 0, 4], [['hijaz', 1, 5], ['hijaz', 5, 4]], null, 5, [['nahawand', 4, 5], ['kurd', 1, 4]], 'حجازان: على القرار وعلى الخامسة.', 'يبدأ غالباً من الجواب نازلاً، ويقف على الخامسة.', [['suznak', 'اجعل الأصل راستاً'], ['shadd', 'انقله إلى صول'], ['shahnaz', 'انقله إلى ري']]),
  M('shadd', 'شدّ عربان', 'حجاز', ['G', 0, 3], [['hijaz', 1, 5], ['hijaz', 5, 4]], null, 5, [['nikriz', 4, 5]], 'أبعاد الحجازكار نفسها على اليكاه.', 'يبدأ من الجواب، ويهبط في منطقة غليظة من العود.', [['hijazkar', 'انقله إلى دو'], ['nahawand', 'استقر على الرابعة']]),
  M('shahnaz', 'شهناز', 'حجاز', ['D', 0, 4], [['hijaz', 1, 5], ['hijaz', 5, 4]], [['hijaz', 1, 4], ['nahawand', 4, 5]], 5, [['rast', 4, 5]], 'حجاز على القرار وحجاز على الخامسة.', 'يبدأ من الجواب بالحجاز الأعلى، ثم يهبط إلى الحجاز الأصل.', [['hijaz', 'أعد السابعة إلى حالها'], ['hijazkar', 'انقله إلى دو']]),
  M('zanjaran', 'زنجران', 'حجاز', ['C', 0, 4], [['hijaz', 1, 4], ['ajam', 4, 5]], null, 4, [['hijaz', 5, 4], ['rast', 4, 5]], 'حجاز في الأصل، وعجم على الرابعة.', 'يتنقل بين حجاز القرار وعجم الرابعة.', [['hijazkar', 'أنزل السادسة وارفع السابعة'], ['ajam', 'استقر على الرابعة']]),
  M('nahawand', 'نهاوند', 'نهاوند', ['C', 0, 4], [['nahawand', 1, 5], ['hijaz', 5, 4]], [['nahawand', 1, 5], ['kurd', 5, 4]], 5, [['ajam', 3, 5], ['hijaz', 5, 4], ['bayati', 5, 4]], 'ثالثة وسادسة بيمول، والسابعة طبيعية في الصعود وبيمول في الهبوط.', 'يبدأ حول القرار، ويصعد إلى الخامسة، ويرفع السابعة حين يطلب الجواب.', [['nawaathar', 'ارفع الرابعة'], ['ajam', 'استقر على الثالثة'], ['rast', 'ارفع الثالثة ربعاً'], ['kurdc', 'أنزل الثانية']]),
  M('murassa', 'نهاوند مرصّع', 'نهاوند', ['C', 0, 4], [['nahawand', 1, 4], ['hijaz', 4, 5]], null, 4, [['nahawand', 1, 5]], 'نهاوند في الأصل، وحجاز على الرابعة.', 'كالنهاوند، مع خامسة مخفوضة تلوّنه من الرابعة.', [['nahawand', 'أعد الخامسة طبيعية']]),
  M('nikriz', 'نكريز', 'نوا أثر', ['C', 0, 4], [['nikriz', 1, 5], ['rast', 5, 4]], [['nikriz', 1, 5], ['nahawand', 5, 4]], 5, [['hijaz', 2, 4], ['hijaz', 5, 4]], 'رابعة مرفوعة، فيُسمع حجاز على الثانية.', 'يدور حول الخامسة، ويقفل بالمسافة الواسعة نازلاً إلى القرار.', [['hijaz', 'اقفل على الثانية'], ['nawaathar', 'اجعل الجنس على الخامسة حجازاً'], ['rast', 'أعد الرابعة وارفع الثالثة ربعاً']]),
  M('nawaathar', 'نوا أثر', 'نوا أثر', ['C', 0, 4], [['nikriz', 1, 5], ['hijaz', 5, 4]], null, 5, [['nahawand', 1, 5]], 'رابعة مرفوعة، ومسافتان واسعتان.', 'يقف على الخامسة، وتقود الرابعة المرفوعة إليها.', [['nahawand', 'أعد الرابعة طبيعية'], ['nikriz', 'أعد السادسة طبيعية'], ['hijazkar', 'اجعل الأصل حجازاً']]),
  M('ajam', 'عجم عشيران', 'عجم', ['B', -2, 3], [['ajam', 1, 5], ['ajam', 5, 4]], null, 5, [['nahawand', 6, 5], ['kurd', 3, 4], ['hijaz', 3, 4]], 'ثالثة وسابعة كبيرتان، قريب من السلم الكبير.', 'يتحرك بحرية بين القرار والخامسة والجواب.', [['nahawand', 'أنزل الثالثة والسادسة'], ['kurd', 'اقفل على الثالثة'], ['jiharkah', 'انقله إلى فا وأنزل ثالثته قليلاً']]),
  M('jiharkah', 'جهاركاه', 'عجم', ['F', 0, 4], [['jiharkah', 1, 5], ['rast', 5, 4]], null, 5, [['bayati', 6, 3], ['saba', 6, 3]], 'كالعجم، بثالثة أخفض قليلاً وسابعة نصف مخفوضة.', 'يبدأ من القرار أو الثالثة، ويرتاح على الخامسة.', [['ajam', 'ارفع الثالثة والسابعة'], ['bayati', 'اقفل على السادسة']]),
  M('kurd', 'كرد', 'كرد', ['D', 0, 4], [['kurd', 1, 4], ['nahawand', 4, 5]], null, 4, [['ajam', 3, 5], ['hijaz', 4, 5], ['ajam', 6, 3]], 'نصف صوت بعد القرار، ولا أرباع فيه.', 'يبدأ حول القرار، ويقف على الرابعة، وينزل بنصف الصوت.', [['bayati', 'ارفع الثانية ربعاً'], ['nahawand', 'استقر على الرابعة'], ['ajam', 'استقر على السادسة'], ['lami', 'أنزل الخامسة']]),
  M('kurdc', 'حجازكار كرد', 'كرد', ['C', 0, 4], [['kurd', 1, 5], ['kurd', 5, 4]], [['kurd', 1, 4], ['nahawand', 4, 5]], 5, [['hijaz', 1, 5], ['hijaz', 5, 4]], 'أبعاد الكرد على دو، ويتناوب مع الحجازكار.', 'يبدأ غالباً من الجواب نازلاً، ويقف على الخامسة والرابعة.', [['hijazkar', 'ارفع الثالثة والسابعة'], ['nahawand', 'ارفع الثانية']]),
  M('lami', 'لامي', 'كرد', ['D', 0, 4], [['kurd', 1, 4], ['kurd', 4, 5]], null, 4, [['ajam', 5, 4]], 'كرد على القرار وكرد على الرابعة، فالخامسة مخفوضة.', 'يدور حول الرابعة، وينزل إلى القرار بنصف الصوت.', [['kurd', 'أعد الخامسة طبيعية']], { also: 'اشتهر في العراق في القرن العشرين' }),
  M('sikah', 'سيكاه', 'سيكاه', ['E', -1, 4], [['sikah', 1, 3], ['rast', 3, 5], ['rast', 6, 3]], null, 3, [['hijaz', 3, 4], ['nahawand', 3, 5]], 'القرار نفسه نصف مخفوض، والغماز على الثالثة.', 'يبدأ حول القرار، ويقف على الثالثة، وتقود إليه النغمة التي تحته.', [['huzam', 'اجعل الجنس على الثالثة حجازاً'], ['rast', 'اقفل تحت القرار بدرجتين'], ['mustaar', 'ارفع الثانية']]),
  M('huzam', 'هزام', 'سيكاه', ['E', -1, 4], [['sikah', 1, 3], ['hijaz', 3, 4], ['rast', 6, 3]], null, 3, [['rast', 3, 5], ['nahawand', 3, 5]], 'سيكاه في الأصل، وحجاز على الثالثة.', 'يقف على الثالثة، ويُظهر الحجاز فوقها، ثم يعود إلى القرار النصف مخفوض.', [['sikah', 'اجعل الجنس على الثالثة راستاً'], ['suznak', 'اقفل تحت القرار بدرجتين'], ['rahat', 'انقله إلى العراق']]),
  M('rahat', 'راحة الأرواح', 'سيكاه', ['B', -1, 3], [['sikah', 1, 3], ['hijaz', 3, 4], ['rast', 6, 3]], null, 3, [['bayati', 3, 4]], 'أبعاد الهزام على درجة العراق.', 'كالهزام، في منطقة أغلظ.', [['huzam', 'انقله إلى السيكاه'], ['iraq', 'اجعل الجنس على الثالثة بياتياً']]),
  M('iraq', 'عراق', 'سيكاه', ['B', -1, 3], [['sikah', 1, 3], ['bayati', 3, 4], ['rast', 6, 3]], null, 3, [['hijaz', 3, 4], ['saba', 3, 3]], 'سيكاه على درجة العراق، وبياتي على الثالثة.', 'يُعرَض البياتي على الثالثة، ثم يهبط اللحن إلى قرار العراق.', [['bayati', 'اقفل على الثالثة'], ['bastanikar', 'اجعل الجنس على الثالثة صبا'], ['rahat', 'اجعله حجازاً']]),
  M('bastanikar', 'بسته نكار', 'سيكاه', ['B', -1, 3], [['sikah', 1, 3], ['saba', 3, 3], ['hijaz', 5, 3], ['bayati', 7, 2]], null, 3, [['bayati', 3, 4]], 'سيكاه على درجة العراق، وصبا على الثالثة.', 'يُعرَض الصبا على الثالثة، ثم يهبط اللحن إلى قرار العراق.', [['saba', 'اقفل على الثالثة'], ['iraq', 'أعد رابعة الصبا إلى الطبيعية']]),
  M('mustaar', 'مستعار', 'سيكاه', ['E', -1, 4], [['mustaar', 1, 3], ['nahawand', 3, 5], ['rast', 6, 3]], null, 3, [['rast', 3, 5], ['sikah', 1, 3]], 'سيكاه بثانية مرفوعة تدفع إلى الثالثة.', 'كالسيكاه، مع إبراز الثانية المرفوعة قبل الغماز.', [['sikah', 'أعد الثانية']]),
];
export const maqamInfo = (id: string | null | undefined): MaqamInfo | null => MAQAMS.find((m) => m.id === id) || null;
/** Finds the maqam meant by a written name: "مقام البياتي", "بياتي على ري", "حجاز كار"... The longest name wins. */
export function maqamByName(s: string): MaqamInfo | null {
  const n = (x: string) => x.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/(^|\s)مقام\s+/g, ' ').replace(/(^|\s)ال/g, '$1').replace(/\s+/g, ''), t = n(s); if (!t) return null;
  const more: Record<string, string> = { [n('حجاز كار')]: 'hijazkar', [n('حجاز كار كرد')]: 'kurdc', [n('عجم')]: 'ajam', [n('شوري')]: 'shuri', [n('قارجغار')]: 'shuri', [n('نهاوند كبير')]: 'nahawand', [n('نواثر')]: 'nawaathar', [n('حجازكار كردي')]: 'kurdc', [n('كردي')]: 'kurd', [n('سيكا')]: 'sikah', [n('عراقي')]: 'iraq', [n('بستنكار')]: 'bastanikar', [n('محير')]: 'muhayyar', [n('شد عربان')]: 'shadd' };
  const all: [string, string][] = [...MAQAMS.map((m) => [n(m.ar), m.id] as [string, string]), ...Object.entries(more)]; const hit = all.filter(([k]) => t === k).concat(all.filter(([k]) => t.includes(k)).sort((a, b) => b[0].length - a[0].length))[0]; return hit ? maqamInfo(hit[1]) : null;
}
/** Names used by the detection in theory.ts. */
const FROM: Record<string, string> = { rast_nah: 'rast', hijaz_rast: 'hijaz', nahawand_h: 'nahawand' };
export const infoOfGuess = (id: string): MaqamInfo | null => maqamInfo(FROM[id] || id);

/* ---------- degrees on any tonic ---------- */
export interface Tonic { step: Step; acc: Acc; oct: number }
const STEPS: Step[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const tonicKey = (t: { step: Step; acc: Acc }) => t.step + ({ '-2': 'b', '-1': 'k', '0': '', '1': '+', '2': '#' } as Record<string, string>)[String(t.acc)];
/** Quarter tones above C of octave 0. */
const quarter = (t: Tonic) => STEP_SEMI[t.step] * 2 + t.acc + 24 * t.oct;
export interface Degree {
  i: number; q: number; cents: number; step: Step; acc: Acc; oct: number; ar: string; trad: string; ok: boolean;
  role: 'tonic' | 'ghammaz' | 'octave' | 'lead' | ''; /** the jins it belongs to in the order of the parts */ part: number;
}
export type Dir = 'up' | 'down';
export const partsOf = (m: MaqamInfo, d: Dir): Part[] => (d === 'down' && m.down) || m.up;
/** Quarter tones and cents of the eight degrees above the tonic. own = the player's own change of each degree, in cents. */
export function scale(m: MaqamInfo, d: Dir, sys: SysId = 'q24', own: number[] = []): { q: number; cents: number; part: number }[] {
  const out: { q: number; cents: number; part: number }[] = [];
  partsOf(m, d).forEach(([id, deg, n], p) => { const j = jinsById(id), b = out[deg - 1] || { q: 0, cents: 0, part: 0 }; let q = b.q; for (let k = 0; k < n; k++) { if (k) q += j.q[k - 1]; if (!out[deg - 1 + k]) out[deg - 1 + k] = { q, cents: b.cents + j.c[sys][k], part: p }; } });
  out[7] = { q: 24, cents: 1200, part: out[7]?.part ?? out[6].part }; return out.slice(0, 8).map((x, i) => (i && i < 7 && own[i] ? { ...x, cents: x.cents + own[i] } : x));
}
/** Writes a scale on a tonic: one letter for each degree. ok is false when a sign beyond flat and sharp would be needed. */
export function degreesOn(m: MaqamInfo, d: Dir, tonic: Tonic = m.home, sys: SysId = 'q24', own: number[] = []): Degree[] {
  const q0 = quarter(tonic), i0 = STEP_IDX[tonic.step] + 7 * tonic.oct, s = scale(m, d, sys, own); return s.map((x, i) => {
    const li = i0 + i, step = STEPS[li % 7], oct = Math.floor(li / 7), a = q0 + x.q - (STEP_SEMI[step] * 2 + 24 * oct), acc = Math.max(-2, Math.min(2, a)) as Acc;
    return { i, q: q0 + x.q, cents: x.cents, step, acc, oct, ar: AR_STEP[step] + (AR_ACC[String(acc)] ? ' ' + AR_ACC[String(acc)] : ''), trad: tradName(q0 + x.q), ok: a === acc, part: x.part, role: i === 0 ? 'tonic' : i === 7 ? 'octave' : i === m.ghammaz - 1 ? 'ghammaz' : i === 6 ? 'lead' : '' };
  });
}
/** Tonics a player may choose: the twelve written notes and the half-flats, each spelled so that the maqam can be written on it. */
export function tonicsFor(m: MaqamInfo): Tonic[] {
  const out: Tonic[] = []; for (let q = 0; q < 24; q++) { let best: Tonic | null = null, cost = 1e9; for (const step of STEPS) for (const acc of [0, -1, -2, 2, 1] as Acc[]) { if ((((STEP_SEMI[step] * 2 + acc) % 24) + 24) % 24 !== q) continue; const t: Tonic = { step, acc, oct: 4 }, D = [...degreesOn(m, 'up', t), ...degreesOn(m, 'down', t)]; if (D.some((x) => !x.ok)) continue; const c = D.reduce((s, x) => s + (Math.abs(x.acc) === 1 ? 1.2 : Math.abs(x.acc)), 0) + Math.abs(acc) * 0.5; if (c < cost) { cost = c; best = t; } } if (best) out.push(best); } return out;
}
/** Octave in which a tonic lies well on the oud: written pitch between G3 and F sharp 4. */
export const seat = (t: Tonic): Tonic => { const q = STEP_SEMI[t.step] * 2 + t.acc; return { ...t, oct: q >= 14 ? 3 : 4 }; };
/** Sounding pitch in hertz of a degree. A half-flat tonic stands where the tuning system puts it. */
export function hzOf(tonic: Tonic, cents: number, sys: SysId = 'q24', transpose = pitchSettings.transpose): number {
  const h = sysById(sys).half, a = tonic.acc === -1 ? -h : tonic.acc === 1 ? h : tonic.acc * 50, c = (12 * (tonic.oct + 1) + STEP_SEMI[tonic.step]) * 100 + a + cents + transpose * 100; return pitchSettings.a4 * Math.pow(2, (c - 6900) / 1200);
}

/* ---------- the traditional names of the twenty-four degrees, from yakah ---------- */
const LOW = ['يكاه', 'نيم قرار حصار', 'قرار حصار', 'تيك قرار حصار', 'عشيران', 'نيم عجم عشيران', 'عجم عشيران', 'عراق', 'كوشت', 'تيك كوشت', 'راست', 'نيم زيركولاه', 'زيركولاه', 'تيك زيركولاه', 'دوكاه', 'نيم كرد', 'كرد', 'سيكاه', 'بوسليك', 'تيك بوسليك', 'جهاركاه', 'نيم حجاز', 'حجاز', 'تيك حجاز'];
const HIGH = ['نوى', 'نيم حصار', 'حصار', 'تيك حصار', 'حسيني', 'نيم عجم', 'عجم', 'أوج', 'نهفت', 'تيك نهفت', 'كردان', 'نيم شهناز', 'شهناز', 'تيك شهناز', 'محيّر', 'نيم سنبلة', 'سنبلة', 'بزرك', 'حسيني شد', 'تيك حسيني شد', 'ماهوران', 'نيم جواب حجاز', 'جواب حجاز', 'تيك جواب حجاز'];
/** Name of a written pitch (quarter tones above C0). G3 is yakah, G4 nawa. Outside the two octaves the name is given as low or high copy. */
export function tradName(q: number): string { const k = q - (14 + 24 * 3), o = Math.floor(k / 24), i = ((k % 24) + 24) % 24; return o === 0 ? LOW[i] : o === 1 ? HIGH[i] : o < 0 ? 'قرار ' + (o === -1 ? LOW[i] : LOW[i]) : 'جواب ' + HIGH[i]; }

/* ---------- distances ---------- */
/** Name of a distance: by its size in quarter tones when the system follows them, with its cents. */
export function distance(q: number): { ar: string; short: string } { return ({ 1: { ar: 'ربع صوت', short: '¼' }, 2: { ar: 'نصف صوت', short: '½' }, 3: { ar: 'ثلاثة أرباع الصوت', short: '¾' }, 4: { ar: 'صوت كامل', short: '1' }, 5: { ar: 'صوت وربع', short: '1¼' }, 6: { ar: 'صوت ونصف', short: '1½' }, 7: { ar: 'صوت وثلاثة أرباع', short: '1¾' }, 8: { ar: 'صوتان', short: '2' } } as Record<number, { ar: string; short: string }>)[q] || { ar: q + ' أرباع', short: q + '/4' }; }
/** Where a pitch lies on the player's own strings: the open course below it and how far along the string the finger stands. */
export function onOud(hz: number, courses: Course[]): { course: Course; cents: number; along: number } | null {
  let best: { course: Course; cents: number; along: number } | null = null; for (const c of courses) for (const o of [1]) { const d = 1200 * Math.log2(hz / (c.freq * o)); if (d < -12 || d > 720) continue; if (!best || Math.abs(d) < best.cents) best = { course: c, cents: Math.max(0, d), along: 1 - Math.pow(2, -Math.max(0, d) / 1200) }; } return best;
}

/* ---------- relations between maqamat ---------- */
export interface Kin { m: MaqamInfo; why: string; near: number; kind: 'asl' | 'notes' | 'one' | 'far' }
/** Maqamat close to one, each with the reason: the same root jins, the same notes on another tonic, one degree apart, or a shared second jins. */
export function kinOf(m: MaqamInfo): Kin[] {
  const S = scale(m, 'up').map((x) => x.q), Sd = scale(m, 'down').map((x) => x.q), set = new Set(degreesOn(m, 'up').slice(0, 7).map((d) => d.q % 24)), out: Kin[] = [];
  for (const o of MAQAMS) {
    if (o.id === m.id) continue; const s = scale(o, 'up').map((x) => x.q), sd = scale(o, 'down').map((x) => x.q), diff = S.map((q, i) => i).filter((i) => S[i] !== s[i] && Sd[i] !== sd[i]).length, first = m.up[0][0] === o.up[0][0], notes = degreesOn(o, 'up').slice(0, 7).filter((d) => set.has(d.q % 24)).length, home = (((quarter(o.home) - quarter(m.home)) % 24) + 24) % 24;
    if (notes === 7 && home) out.push({ m: o, kind: 'notes', near: 3, why: 'النغمات نفسها، والركوز على ' + AR_STEP[o.home.step] + (AR_ACC[String(o.home.acc)] ? ' ' + AR_ACC[String(o.home.acc)] : '') });
    else if (first && diff === 0) out.push({ m: o, kind: 'asl', near: 2.6, why: 'الأبعاد نفسها، والاختلاف في سير اللحن أو مكان الركوز' });
    else if (first) out.push({ m: o, kind: 'asl', near: 2.2 - diff * 0.2, why: 'جنس الأصل نفسه: ' + jinsById(m.up[0][0]).ar + '، والفرع ' + jinsById(o.up[1][0]).ar });
    else if (diff === 1) { const i = S.findIndex((q, k) => S[k] !== s[k] && Sd[k] !== sd[k]); out.push({ m: o, kind: 'one', near: 1.8, why: 'يختلف في الدرجة ' + ORD[i] + ' فقط' }); }
    else if (diff === 2) out.push({ m: o, kind: 'one', near: 1.2, why: 'يختلف في درجتين' });
    else if (m.up[1][0] === o.up[1][0] && m.up[1][1] === o.up[1][1]) out.push({ m: o, kind: 'far', near: 0.8, why: 'يشترك معه في جنس الفرع: ' + jinsById(m.up[1][0]).ar + ' على ' + ORD[m.up[1][1] - 1] });
  }
  return out.sort((a, b) => b.near - a.near).slice(0, 9);
}
export const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة'];
/** The scale as a small score, for the staff: up, or down from the octave. */
export function scaleText(m: MaqamInfo, d: Dir, tonic: Tonic, name = m.ar): string {
  const D = degreesOn(m, d, tonic), L = d === 'up' ? D : D.slice().reverse(), A = { '-2': 'b', '-1': 'k', '0': 'n', '1': '+', '2': '#' } as Record<string, string>, n = L.map((x) => x.step + (x.acc ? A[String(x.acc)] : '') + x.oct + ':4'); return 'title: ' + name + '\nmeter: 4/4\ntempo: 80\n| ' + n.slice(0, 4).join(' ') + ' | ' + n.slice(4).join(' ') + ' |.';
}
export { noteName };
