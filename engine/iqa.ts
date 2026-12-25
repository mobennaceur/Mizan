/* Library of rhythmic cycles (iqa'at): Mashriq, Tunisia, Algeria, Morocco, plus the user's own.
   Every cycle carries the state of its notation: 'doc' = strokes found in published notations (MaqamWorld, Frishkopf 2009, Jas's
   Middle Eastern Rhythm List, Play Darbuka library), 'meter' = the meter is documented and the strokes are a plain teaching form on it,
   'draft' = a first form still to be corrected by ear. Nothing is presented as documented when it is not. */
import { TPQ, type Meter, type Piece, performance, barTicksOf } from './score.ts';
import { INSTRUMENTS, instById, type InstId, rng, renderStroke, soft } from './percussion.ts';

export type Region = 'mashriq' | 'muwashshah' | 'tunisia' | 'algeria' | 'morocco' | 'mine';
export type Source = 'doc' | 'meter' | 'draft' | 'user';
export const REGIONS: { id: Region; ar: string }[] = [
  { id: 'mashriq', ar: 'المشرق' }, { id: 'muwashshah', ar: 'موشحات وأوزان مركبة' }, { id: 'tunisia', ar: 'تونس' },
  { id: 'algeria', ar: 'الجزائر' }, { id: 'morocco', ar: 'المغرب' }, { id: 'mine', ar: 'إيقاعاتي' },
];
export const SOURCE_AR: Record<Source, string> = {
  doc: 'ضرباته من تدوين منشور', meter: 'ميزانه موثّق، وضرباته صيغة تعليمية مبسّطة', draft: 'صيغة أولية، صحّحها بأذنك أو مع أستاذك', user: 'من إعدادك',
};

export interface Iqa {
  id: string; ar: string; alt?: string; region: Region; genre?: string; meter: Meter;
  slot: number;                  // ticks per slot
  base: string;                  // skeleton, one character per slot: D dum, T tak, K light tak, . rest
  lead: InstId;                  // who plays the skeleton
  parts?: Partial<Record<InstId, string>>; // written parts, same slot length, any multiple or divisor of the cycle
  kit: InstId[];                 // instruments sounding by default
  beat: number;                  // ticks of the beat the tempo counts
  tempo: [number, number, number]; // low, high, default, in those beats per minute
  swing?: number;                // 0.5 = even; 0.66 = triplet feel inside pairs of slots
  src: Source; note: string;
  audio?: { blobId: string; bars: number; bpm: number }; // user recording looped as it is
  ts?: number;
}
type Opt = Partial<Iqa>;
const R = (id: string, ar: string, region: Region, meter: Meter, slot: number, base: string, tempo: [number, number, number], src: Source, note: string, o: Opt = {}): Iqa => ({
  id, ar, region, meter, slot, base: base.replace(/\s/g, ''), tempo, src, note,
  lead: o.lead || 'darbuka', kit: o.kit || ['darbuka', 'riqq'], beat: o.beat || 48, ...o,
  parts: o.parts ? Object.fromEntries(Object.entries(o.parts).map(([k, v]) => [k, (v as string).replace(/\s/g, '')])) as any : undefined,
});

export const LIBRARY: Iqa[] = [
  /* ---- Mashriq ---- */
  R('maqsum', 'مقسوم', 'mashriq', [4, 4], 24, 'DT.TD.T.', [70, 140, 96], 'doc', 'الأكثر استعمالًا في الأغنية المشرقية', { alt: 'وحدة ونص', kit: ['darbuka', 'riqq', 'daff'] }),
  R('baladi', 'بلدي', 'mashriq', [4, 4], 24, 'DD.TD.T.', [70, 130, 90], 'doc', 'دمّان متتاليان في أوله', { kit: ['darbuka', 'riqq', 'tabl'], parts: { tabl: 'DD..D.T.' } }),
  R('masmudi_saghir', 'مصمودي صغير', 'mashriq', [4, 4], 24, 'DD.TD.T.', [56, 100, 72], 'doc', 'هيكله هو هيكل البلدي، ويُعزف أبطأ في الأغنية الكلاسيكية', { kit: ['darbuka', 'riqq', 'daff'] }),
  R('saidi', 'صعيدي', 'mashriq', [4, 4], 24, 'DT.DD.T.', [80, 130, 104], 'doc', 'دمّان في وسط الدورة، من صعيد مصر', { alt: 'سعيدي', kit: ['darbuka', 'tabl', 'riqq'], parts: { tabl: 'DT.DD.T.' } }),
  R('wahda', 'وحدة', 'mashriq', [4, 4], 24, 'D..T..T.', [48, 100, 72], 'doc', 'دم واحد في أول الدورة، هادئ وواسع'),
  R('wahda_kabira', 'وحدة كبيرة', 'mashriq', [8, 4], 24, 'D..T..T.D...T...', [56, 104, 76], 'doc', 'دورة من ثمانية، للطرب والأغنية الطويلة', { alt: 'واحدة كبيرة، وحدة طويلة', kit: ['darbuka', 'riqq', 'daff'] }),
  R('masmudi_kabir', 'مصمودي كبير', 'mashriq', [8, 4], 48, 'DD.TD.TT', [66, 130, 92], 'doc', 'ثمانية أزمنة، من أوزان الموشح والدور', { alt: 'مصمودي', kit: ['darbuka', 'riqq', 'daff'] }),
  R('chiftetelli', 'شفتتلي', 'mashriq', [8, 4], 24, 'D..T..T.D.D.T...', [56, 110, 80], 'doc', 'للتقسيم الموقّع والرقص البطيء', { alt: 'تقسيم', kit: ['darbuka', 'sagat'], parts: { sagat: 'o..o..x.o.o.x...' } }),
  R('malfuf', 'ملفوف', 'mashriq', [2, 4], 12, 'D..T..T.', [80, 170, 116], 'doc', 'دورة قصيرة مقسومة ثلاثة ثم ثلاثة ثم اثنين'),
  R('laff', 'لف', 'mashriq', [2, 4], 12, 'D..T..TK', [100, 180, 138], 'doc', 'اسم الملفوف في مصر، ويُعزف أسرع', { kit: ['darbuka', 'tabl', 'sagat'], parts: { tabl: 'D.....T.', sagat: 'o..x..x.' } }),
  R('ayyub', 'أيوب', 'mashriq', [2, 4], 12, 'D..KD.T.', [76, 160, 104], 'doc', 'ثنائي متواصل، يُعرف في الزار', { kit: ['darbuka', 'daff'] }),
  R('fallahi', 'فلاحي', 'mashriq', [2, 4], 12, 'DTKTD.T.', [90, 170, 126], 'doc', 'مقسوم مضغوط، من ريف مصر', { kit: ['darbuka', 'tabl', 'riqq'] }),
  R('khaliji', 'خليجي', 'mashriq', [2, 4], 12, 'D..D..T.', [76, 150, 104], 'doc', 'من الجزيرة العربية، دمّان ثم تك', { kit: ['tabl', 'daff', 'claps'], lead: 'tabl', parts: { claps: '..X..X.X' } }),
  R('nawari', 'دبكة (نواري)', 'mashriq', [4, 4], 24, 'TD.TD.T.', [90, 160, 122], 'doc', 'يبدأ بالتك، وهو إيقاع الدبكة في الشام', { alt: 'نواري، كاتاكوفتي', kit: ['darbuka', 'tabl', 'claps'], parts: { tabl: '.D..D.T.', claps: '..X...X.' } }),
  R('sudasi', 'دبكة سداسية', 'mashriq', [6, 4], 24, 'D.TDD.TDD.T.', [90, 160, 120], 'doc', 'دورة من ستة، لدبكات لبنان وفلسطين', { kit: ['tabl', 'darbuka', 'claps'], lead: 'tabl', parts: { claps: '..X...X...X.' } }),
  R('zaffa', 'زفة', 'mashriq', [4, 4], 12, 'D.TKT.T.D.T.T...', [70, 130, 96], 'doc', 'مشية العرس في مصر، بدم ثقيل وتكّات متقاربة', { kit: ['tabl', 'riqq', 'daff'], lead: 'tabl', parts: { riqq: 'DjTKTjTjDjTjTjjj' } }),
  R('waltz', 'فالس شرقي', 'mashriq', [3, 4], 24, 'D.T.T.', [90, 190, 138], 'doc', 'ثلاثي بسيط: دم ثم تكّان', { alt: 'فالس', kit: ['darbuka', 'riqq', 'daff'] }),
  R('jurjina', 'جورجينا', 'mashriq', [10, 8], 24, 'D.TT.D.T..', [160, 340, 230], 'doc', 'عشرة سريعة مقسومة ثلاثة واثنين واثنين وثلاثة، من العراق', { beat: 24, kit: ['darbuka', 'riqq'] }),
  R('chobi', 'جوبي', 'mashriq', [4, 4], 24, 'DD.DT.T.', [90, 150, 116], 'doc', 'دبكة عراقية', { kit: ['tabl', 'darbuka', 'claps'], lead: 'tabl', parts: { claps: '..X...X.' } }),
  R('sunbati', 'وحدة سنباطي', 'mashriq', [4, 4], 12, 'D..T..T.D...T...', [40, 90, 60], 'doc', 'وحدة موسّعة من ألحان السنباطي'),
  R('bambi', 'بمبي', 'mashriq', [4, 4], 24, 'D..T..DD', [80, 150, 110], 'doc', 'دمّان في آخر الدورة'),
  R('karachi', 'كراتشي', 'mashriq', [2, 4], 24, 'T.TD', [80, 160, 116], 'doc', 'يبدأ بالتك وينتهي بالدم'),
  R('fox', 'فوكس', 'mashriq', [2, 4], 24, 'DTDT', [100, 200, 150], 'doc', 'تناوب مباشر، للونغا والمارش'),
  /* ---- composed meters ---- */
  R('samai_thaqil', 'سماعي ثقيل', 'muwashshah', [10, 8], 24, 'D..T.DDT..', [80, 190, 126], 'doc', 'عشرة أزمنة، وزن قالب السماعي', { beat: 24, kit: ['darbuka', 'riqq'], parts: { riqq: 'DjjTjDDTjj' } }),
  R('samai_darij', 'سماعي دارج', 'muwashshah', [3, 4], 24, 'D.TKT.', [90, 180, 126], 'doc', 'ثلاثي، للموشح ولخانة السماعي الرابعة'),
  R('yuruk', 'يورك سماعي', 'muwashshah', [6, 8], 24, 'DTTDT.', [60, 130, 88], 'doc', 'ستة سريعة، لخانة السماعي الرابعة', { beat: 72 }),
  R('aqsaq', 'أقصاق', 'muwashshah', [9, 8], 24, 'D.T.D.TTT', [140, 320, 220], 'doc', 'تسعة مقسومة اثنين واثنين واثنين وثلاثة', { beat: 24 }),
  R('dawr_hindi', 'دور هندي', 'muwashshah', [7, 8], 24, 'DTTD.T.', [140, 300, 210], 'doc', 'سبعة مقسومة ثلاثة ثم أربعة', { beat: 24 }),
  R('nawakht', 'نواخت', 'muwashshah', [7, 4], 48, 'D.TD.TT', [60, 130, 88], 'doc', 'سبعة بطيئة، من أوزان الموشح', { alt: 'نوخت', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('muhajjar', 'محجّر', 'muwashshah', [14, 4], 48, 'DDD.T.D.T.T.TT', [66, 130, 92], 'doc', 'أربعة عشر زمنًا', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('murabba', 'مربّع', 'muwashshah', [13, 4], 48, 'DTTD.T.T.TTD.', [66, 130, 92], 'doc', 'ثلاثة عشر زمنًا', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('mukhammas', 'مخمّس', 'muwashshah', [16, 4], 48, 'D.D.D.T.T.TTD.TT', [66, 130, 92], 'doc', 'ستة عشر زمنًا', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('sankin', 'سنكين سماعي', 'muwashshah', [6, 4], 48, 'DTTDT.', [60, 130, 90], 'doc', 'ستة أزمنة بطيئة', { alt: 'سنگين سماعي، سماعي سنكين', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('samai_aqsaq', 'سماعي أقصاق', 'muwashshah', [10, 8], 24, 'D.TKD.T.T.', [110, 280, 180], 'doc', 'عشرة أسرع من السماعي الثقيل', { beat: 24, kit: ['darbuka', 'riqq'] }),
  R('samai_tayir', 'سماعي طائر', 'muwashshah', [3, 8], 24, 'DTT', [150, 330, 230], 'doc', 'ثلاثة سريعة، للخانة الرابعة وللموشح الخفيف', { beat: 24, alt: 'سماعي سريع' }),
  R('saraband', 'سماعي سربند', 'muwashshah', [3, 8], 24, 'D.T', [150, 330, 220], 'doc', 'ثلاثة خفيفة: دم ثم تك في آخرها', { beat: 24, alt: 'سربند' }),
  R('thurayya', 'ثريا', 'muwashshah', [5, 8], 24, 'D.T.T', [120, 280, 190], 'doc', 'خمسة عرجاء', { beat: 24, alt: 'أعرج، ثرية' }),
  R('awis', 'عويص', 'muwashshah', [11, 8], 24, 'D.TD.TKDD.T', [120, 280, 190], 'doc', 'أحد عشر، من أوزان الموشح', { beat: 24, alt: 'أويس', kit: ['riqq', 'darbuka'], lead: 'riqq' }),
  R('dharafat', 'ظرافات', 'muwashshah', [13, 8], 24, 'D..T..D.DDT..', [120, 290, 200], 'doc', 'ثلاثة عشر سريعة', { beat: 24, alt: 'ظرفات، زرافات', kit: ['riqq', 'darbuka'], lead: 'riqq' }),
  R('mukhammas_arabi', 'مخمس عربي', 'muwashshah', [8, 4], 48, 'DTD.T.TT', [66, 130, 92], 'doc', 'ثمانية أزمنة', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('aghar_aqsaq', 'أغر أقصاق', 'muwashshah', [9, 4], 48, 'D.TKD.T.T', [70, 150, 104], 'doc', 'تسعة أزمنة بطيئة', { alt: 'آغر أقصاق', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('nim_rawan', 'نيم روان', 'muwashshah', [9, 4], 24, 'D.D.T.T.D.DDT...T.', [66, 130, 92], 'doc', 'تسعة أزمنة، نصف الروان', { alt: 'نيم دور روان', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('mudawwar', 'مدور مصري', 'muwashshah', [12, 4], 48, 'D.T.DDD...T.', [66, 130, 92], 'doc', 'اثنا عشر زمناً', { alt: 'مدوّر', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('rawan', 'دور روان', 'muwashshah', [13, 4], 48, 'DTTD.DDT.T.D.', [66, 130, 92], 'doc', 'ثلاثة عشر زمناً، كما يُروى في حلب', { alt: 'روان حلبي', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('sitt_ashar', 'ستة عشر حلبي', 'muwashshah', [16, 4], 24, 'D.T.D.T.D.T.D.DDT.D.T.T.D...T.K.', [66, 130, 92], 'doc', 'ستة عشر زمناً، كما يُروى في حلب', { alt: 'سته عشر', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('nim_dawr', 'نيم دور', 'muwashshah', [18, 4], 24, 'D.T.D.DDT.T.D.T.T.DDT.T.T...T...T.T.', [66, 130, 92], 'doc', 'ثمانية عشر زمناً، كما يُروى في الشام', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('awfar', 'أوفر مصري', 'muwashshah', [19, 4], 24, 'D...D.......T...T...D...D.T...T.......', [66, 130, 92], 'doc', 'تسعة عشر زمناً', { alt: 'أوفر', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('rahaj', 'رهج', 'muwashshah', [22, 4], 24, 'D...D...T...D...D...T.T.D..T..T.T...T.T.D...', [66, 130, 92], 'doc', 'اثنان وعشرون زمناً', { kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('shanbar', 'شنبر حلبي', 'muwashshah', [24, 4], 24, 'D.T.D.DDT...T...T.T.D...T.T.D...T...T.T.D...T.T.', [66, 130, 92], 'doc', 'أربعة وعشرون زمناً', { alt: 'شنبر', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('dawr_kabir', 'دور كبير حلبي', 'muwashshah', [28, 4], 24, 'D.T.D.DDT.T.D.T.T.DDT...T...T...T.T.D...T.T.D...T...T.T.', [66, 130, 92], 'doc', 'ثمانية وعشرون زمناً', { alt: 'دور كبير', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('turki_darb', 'ترك ضرب', 'muwashshah', [29, 4], 48, 'D...T.T.D.T.D.DDT.DTKD.T.D.TT', [70, 140, 100], 'doc', 'تسعة وعشرون زمناً، كما يُروى في الشام', { alt: 'تركي ضرب', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('sittat_ashar', 'ستة عشر مصري', 'muwashshah', [32, 4], 48, 'D.T.D.T.D.T.D.D.T.D.T.T.D...T.T.', [70, 140, 100], 'doc', 'اثنان وثلاثون زمناً، من الأوزان الطويلة', { alt: 'ستة عشر', kit: ['riqq', 'daff'], lead: 'riqq' }),
  R('warshan', 'ورشان عربي', 'muwashshah', [32, 4], 48, 'D...T.D...T.D...T.T.D.DDT...T.T.', [70, 140, 100], 'doc', 'اثنان وثلاثون زمناً', { alt: 'ورشان', kit: ['riqq', 'daff'], lead: 'riqq' }),
  /* ---- Tunisia ---- */
  R('tn_msaddar', 'مصدّر تونسي', 'tunisia', [6, 4], 24, 'D...T.T.D.T.', [40, 80, 54], 'meter', 'افتتاح النوبة، ستة بطيئة', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_btayhi', 'بطايحي تونسي', 'tunisia', [4, 4], 24, 'D.TTD.T.', [44, 92, 62], 'meter', 'رباعي بطيء، عماد القسم الأول من النوبة', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_dkhul', 'دخول براول', 'tunisia', [2, 4], 12, 'DD.TD.T.', [66, 120, 84], 'meter', 'ثنائي يمهّد للبرول، قريب من هيكل المصمودي الصغير', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_barwal', 'برول', 'tunisia', [2, 4], 24, 'DTDT', [90, 170, 124], 'meter', 'ثنائي سريع يختم القسم الأول', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_draj', 'درج تونسي', 'tunisia', [6, 4], 24, 'D.T.T.D.D.T.', [50, 96, 68], 'meter', 'ستة بطيئة، يفتح القسم الثاني من النوبة', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_khafif', 'خفيف', 'tunisia', [6, 4], 24, 'D.T.T.D.T...', [84, 160, 112], 'meter', 'ستة أسرع من الدرج', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_khatm', 'ختم', 'tunisia', [3, 4], 24, 'D.T.T.', [130, 230, 172], 'meter', 'ثلاثي سريع تنتهي به النوبة', { genre: 'مالوف', kit: ['tar', 'naqqarat', 'darbuka'], lead: 'tar' }),
  R('tn_saadaoui', 'سعداوي', 'tunisia', [12, 8], 24, 'D.TT..D.DT..', [60, 120, 86], 'meter', 'أربعة أزمنة ثلاثية، من الإنشاد والغناء الشعبي', { genre: 'شعبي', beat: 72, kit: ['bendir', 'darbuka', 'claps'], lead: 'bendir', parts: { claps: '...X.....X..' } }),
  R('tn_fazzani', 'فزّاني', 'tunisia', [2, 4], 12, 'D.TTD.T.', [84, 150, 112], 'meter', 'إيقاع المزود والأعراس، بأرجحة خفيفة', { genre: 'شعبي', swing: 0.58, kit: ['darbuka', 'bendir', 'tabl'], parts: { bendir: 'D...D.T.', tabl: 'D...D...' } }),
  R('tn_mdawwar', 'مدوّر تونسي', 'tunisia', [6, 8], 24, 'D.TD.T', [70, 140, 100], 'draft', 'ستة شعبية', { genre: 'شعبي', beat: 72, kit: ['darbuka', 'bendir', 'claps'], parts: { claps: '..X..X' } }),
  R('tn_hawzi', 'مدوّر حوزي', 'tunisia', [6, 4], 24, 'D..TT.D..T..', [80, 150, 108], 'draft', 'ستة للأغنية الحوزية', { genre: 'مالوف خفيف', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('tn_bounawara', 'بونوّارة', 'tunisia', [2, 4], 12, 'D.DT.DT.', [84, 150, 114], 'draft', 'ثنائي من الجنوب التونسي', { genre: 'شعبي', kit: ['tabl', 'darbuka', 'claps'], lead: 'tabl', parts: { claps: '...X..X.' } }),
  /* ---- Algeria ---- */
  R('dz_msaddar', 'مصدّر جزائري', 'algeria', [4, 4], 24, 'D.T.D.TT', [40, 80, 54], 'meter', 'أبطأ حركات النوبة', { genre: 'أندلسي ومالوف', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('dz_btayhi', 'بطايحي جزائري', 'algeria', [4, 4], 24, 'D.T.D.TT', [54, 96, 70], 'meter', 'على وزن المصدّر، أقل بطئًا', { genre: 'أندلسي ومالوف', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('dz_darj', 'درج جزائري', 'algeria', [4, 4], 24, 'D..TD.T.', [70, 120, 92], 'meter', 'رباعي أخف من البطايحي', { genre: 'أندلسي ومالوف', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('dz_insiraf', 'انصراف', 'algeria', [5, 8], 24, 'D.TT.', [150, 300, 214], 'meter', 'خمسة عرجاء، أول الحركات السريعة', { genre: 'أندلسي ومالوف', beat: 24, kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('dz_khlas', 'خلاص', 'algeria', [6, 8], 24, 'D.TT.T', [80, 150, 112], 'meter', 'ستة راقصة تختم النوبة', { genre: 'أندلسي ومالوف', beat: 72, kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('dz_berwali', 'بروالي', 'algeria', [6, 8], 24, 'TKTKD.', [76, 150, 108], 'doc', 'ستة الشعبي الجزائري والمغربي، والدم على الخامسة', { genre: 'شعبي', beat: 72, kit: ['darbuka', 'tar', 'claps'], parts: { claps: 'X..X..', tar: 'T.jT.j' } }),
  R('dz_rai', 'راي وهراني', 'algeria', [4, 4], 12, 'TD..T.D.TD..T.D.', [80, 130, 100], 'doc', 'من وهران، الدم بعد التك مباشرة', { genre: 'راي', kit: ['darbuka', 'guellal', 'claps'], parts: { guellal: '.D....D..D....D.', claps: '....X.......X...' } }),
  R('dz_allaoui', 'علاوي', 'algeria', [2, 4], 12, 'D.DT.DT.', [84, 140, 108], 'doc', 'رقصة الغرب الجزائري، بالأكتاف والأقدام', { genre: 'علاوي', kit: ['guellal', 'bendir'], lead: 'guellal', parts: { bendir: 'D..T..T.' } }),
  /* ---- Morocco ---- */
  R('ma_basit', 'بسيط', 'morocco', [6, 4], 24, 'D...T.D.T.T.', [50, 110, 72], 'meter', 'أول ميازين نوبة الآلة', { genre: 'الآلة الأندلسية', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('ma_qaim', 'قائم ونصف', 'morocco', [8, 4], 24, 'D...T.T.D...T...', [60, 130, 84], 'meter', 'ثمانية، ثاني الميازين', { genre: 'الآلة الأندلسية', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('ma_btayhi', 'بطايحي مغربي', 'morocco', [8, 4], 48, 'D.TD.TDT', [80, 180, 118], 'meter', 'ثمانية مقسومة ثلاثة وثلاثة واثنين، غير البطايحي التونسي', { genre: 'الآلة الأندلسية', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('ma_darj', 'درج مغربي', 'morocco', [4, 4], 24, 'D.TTD.T.', [66, 140, 92], 'meter', 'رباعي يتدرج في السرعة', { genre: 'الآلة الأندلسية', kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('ma_quddam', 'قدّام', 'morocco', [6, 8], 24, 'D.TD.T', [70, 160, 110], 'meter', 'يبدأ ثلاثيًا موسّعًا وينتهي ستة سريعة', { genre: 'الآلة الأندلسية', beat: 72, kit: ['tar', 'darbuka'], lead: 'tar' }),
  R('ma_chaabi', 'شعبي مغربي', 'morocco', [6, 8], 24, 'T..TD.', [90, 160, 124], 'doc', 'التك على بداية كل ثلاثة، والدم على الخامسة', { genre: 'شعبي', beat: 72, kit: ['darbuka', 'bendir', 'claps', 'krakeb'], parts: { bendir: 'T...D.', claps: 'X..X..', krakeb: 'o.xo.x' } }),
  R('ma_gnawa', 'كناوة', 'morocco', [6, 8], 24, 'T.DTD.', [70, 140, 98], 'doc', 'طبل وقراقب، من ليالي كناوة', { genre: 'كناوة', beat: 72, lead: 'tabl', kit: ['tabl', 'krakeb', 'claps'], parts: { krakeb: 'o.xo.x', claps: 'X..X..' } }),
  R('ma_ahwash', 'أحواش', 'morocco', [4, 4], 24, 'D...D.D.', [84, 140, 108], 'doc', 'بنادير الأطلس الكبير وسوس', { genre: 'أمازيغي', kit: ['bendir', 'claps', 'taarija'], lead: 'bendir', parts: { claps: '..X...X.', taarija: 'T.tTt.T.' } }),
  R('ma_ahidus', 'أحيدوس', 'morocco', [12, 8], 24, 'KD.K..KD.K..', [70, 130, 96], 'doc', 'بنادير الأطلس المتوسط، ثلاثي التقسيم', { genre: 'أمازيغي', beat: 72, kit: ['bendir', 'claps'], lead: 'bendir', parts: { claps: '...X.....X..' } }),
  R('ma_filalia', 'فيلالية', 'morocco', [12, 8], 24, 'T.T.D..T.TD.', [70, 140, 100], 'doc', 'من تافيلالت', { genre: 'شعبي', beat: 72, kit: ['bendir', 'darbuka', 'claps'], lead: 'bendir', parts: { claps: 'X..X..X..X..' } }),
  R('ma_reggada', 'ركادة', 'morocco', [12, 8], 24, 'D.DT..D.TT..', [84, 140, 112], 'draft', 'من الشرق المغربي، قريبة من العلاوي وبنبض ثلاثي', { genre: 'ركادة', beat: 72, kit: ['guellal', 'bendir', 'claps'], lead: 'guellal', parts: { bendir: 'D..T..D..T..', claps: '...X.....X..' } }),
  R('ma_dakka', 'دقة مراكشية', 'morocco', [12, 8], 24, 'T.tT.DT.tT.D', [80, 190, 116], 'draft', 'تعاريج وقراقب وكفوف مراكش، تبدأ بطيئة ثم تتسارع', { genre: 'دقة', beat: 72, kit: ['taarija', 'bendir', 'krakeb', 'claps'], lead: 'taarija', parts: { bendir: 'D.....D.....', krakeb: 'o.xo.xo.xo.x', claps: '...X.....X..' } }),
];

/* ---------- lookups ---------- */
let own: Iqa[] = [];
export const setOwnRhythms = (list: Iqa[]) => { own = list; };
export const allRhythms = (): Iqa[] => LIBRARY.concat(own);
/** The time signatures a cycle is played in: the same strokes in notes half as long, as written, or twice as long. */
export type Width = 0.5 | 1 | 2;
export function meterAt([n, d]: Meter, k: Width): Meter { return (k === 1 ? [n, d] : k === 2 ? (d >= 8 ? [n, d / 2] : [n * 2, d]) : d >= 8 ? [n, d * 2] : n === 2 ? [2, 8] : n % 4 === 0 ? [n / 2, d] : [n, d * 2]) as Meter; }
/** The widths that make a time signature players use; the very long cycles stay as they are. */
export const widthsOf = (r: Iqa): Width[] => (r.audio || r.id.startsWith('plain:') ? [1] : ([0.5, 1, 2] as Width[]).filter((k) => k === 1 || (r.slot * k >= 6 && cycleTicks(r) * k <= 16 * TPQ && cycleTicks(r) * k >= 48)));
export function stretch(r: Iqa, k: Width): Iqa {
  if (k === 1) return r; const meter = meterAt(r.meter, k), same = meter[1] === r.meter[1], beat = same ? r.beat : r.beat * k, f = (same ? k : 1) * (k === 2 ? 0.65 : 1.54), [lo, hi, at] = r.tempo; // heard slower in long notes and faster in short ones, though not by the whole half
  return { ...r, id: baseId(r.id) + '@' + k, meter, slot: r.slot * k, beat, tempo: [Math.round(Math.min(lo, lo * f)), Math.round(Math.max(hi, hi * f)), Math.round(at * f)] };
}
export const baseId = (id: string): string => id.split('@')[0];
export const widthOf = (id: string): Width => (({ '0.5': 0.5, '2': 2 }) as Record<string, Width>)[id.split('@')[1]] || 1;
/** A cycle by its name. «maqsum@2» is the maqsum in notes twice as long. */
export function rhythmById(id: string): Iqa | null {
  if (!id) return null; const b = baseId(id), r = allRhythms().find((x) => x.id === b) || (b.startsWith('plain:') ? plain(b.slice(6).split('/').map(Number) as Meter) : null), k = widthOf(id); return r && k !== 1 && widthsOf(r).includes(k) ? stretch(r, k) : r;
}
/** Names are compared without the article, the vowel signs and the letters that are written in more than one way. */
export const foldName = (s: string): string => s.replace(/[أإآ]/g, 'ا').replace(/[ًٌٍَُِّْـ]/g, '').replace(/ة/g, 'ه').replace(/ى/g, 'ي').split(/\s+/).map((w) => w.replace(/^ال(?=..)/, '')).join(' ').trim();
/* the other words by which people call the rhythms of a place, and words that say only that a rhythm is meant */
const PLACE_WORDS: Partial<Record<Region, string>> = { mashriq: 'شرقي شرقية مشرقي مشرقية', muwashshah: 'موشح موشحات اندلسي اندلسية', tunisia: 'تونس تونسي تونسية', algeria: 'جزائر جزائري جزائرية', morocco: 'مغرب مغربي مغربية' }, EMPTY_WORDS = new Set(['ايقاع', 'ايقاعات', 'وزن', 'اوزان']);
/** Rhythms that carry every word that was asked for: in their name, their other name, their kind, their place or their meter. The one that is called just so comes first. */
export const findRhythms = (list: Iqa[], q: string): Iqa[] => {
  const W = foldName(q).split(' ').filter((w) => w && !EMPTY_WORDS.has(w)), whole = W.join(' '); if (!W.length) return list; const near = (r: Iqa) => (foldName(r.ar) === whole ? 3 : (' ' + name(r) + ' ').includes(' ' + whole + ' ') ? 2 : +name(r).includes(whole)), name = (r: Iqa) => foldName(r.ar + ' ' + (r.alt || '') + ' ' + (r.genre || '') + ' ' + r.meter.join('/'));
  return list.filter((r) => { const h = name(r) + ' ' + foldName(PLACE_WORDS[r.region] || ''); return W.every((w) => h.includes(w)); }).sort((a, b) => near(b) - near(a));
};
/** Where a cycle and the bars of a piece come together. Beyond a few bars they do not belong to each other, and the player is told so. */
export function meets(r: Iqa, meter: Meter): { ok: boolean; every: number } {
  const c = Math.round(cycleTicks(r)), b = Math.round(barTicksOf(meter)), g = (x: number, y: number): number => (y ? g(y, x % y) : x), every = c / g(c, b); return { ok: c % b === 0 || b % c === 0, every };
}

export const cycleTicks = (r: Iqa): number => r.base.length * r.slot;
/** Beats per minute of the rhythm's own beat, as quarter notes per minute. */
export const toQuarterBpm = (r: Iqa, bpm: number): number => (bpm * r.beat) / TPQ;
export const fromQuarterBpm = (r: Iqa, q: number): number => (q * TPQ) / r.beat;

/** Plain accompaniment for meters without a named cycle: dum on the bar, tak on the other beat groups. */
export function plain(meter: Meter): Iqa {
  const [n, d] = meter, compound = d >= 8 && n > 3 && n % 3 === 0;
  const slot = (4 * TPQ) / d, groups = compound ? n / 3 : n, per = compound ? 3 : 1;
  let base = '';
  for (let g = 0; g < groups; g++) base += (g === 0 ? 'D' : 'T') + '.'.repeat(per - 1);
  return { id: 'plain:' + n + '/' + d, ar: 'نقر بسيط', region: 'mashriq', meter, slot, base, lead: 'darbuka', kit: ['darbuka'], beat: compound ? slot * 3 : slot, tempo: [40, 240, 90], src: 'user', note: 'دم في أول المازورة وتك على بقية الأزمنة' };
}

/* ---------- from a cycle to timed strokes ---------- */
export interface Hit { o: number; inst: InstId; s: string; v: number; fill?: boolean }
export interface KitSetting { on?: boolean; vol?: number }
export interface RenderOpt { fill?: boolean; kit?: Partial<Record<InstId, KitSetting>> }

const VEL: Record<string, number> = { D: 1, T: 0.84, S: 0.95, K: 0.62, t: 0.5, k: 0.4, J: 0.75, j: 0.5, o: 0.9, x: 0.6, X: 0.85 };
/** Where slot i starts, with the swing of the cycle. */
export function slotTick(r: Iqa, i: number): number {
  const sw = r.swing || 0.5;
  return i % 2 === 0 || sw === 0.5 ? i * r.slot : (i - 1) * r.slot + 2 * r.slot * sw;
}
function derived(r: Iqa, inst: InstId): string {
  const b = r.base;
  if (inst === 'riqq' || inst === 'tar') return b.replace(/\./g, 'j').replace(/k/g, 'j');
  if (inst === 'tabl') { let last = -1; for (let i = 0; i < b.length; i++) if (b[i] === 'T') last = i; return b.split('').map((c, i) => (c === 'D' || i === last ? c : '.')).join(''); }
  if (inst === 'sagat') return b.split('').map((c) => (c === 'D' ? 'o' : c === 'T' ? 'x' : '.')).join('');
  if (inst === 'krakeb') { const per = r.beat / r.slot; return b.split('').map((_, i) => (i % per === 0 ? 'o' : per === 3 ? (i % 3 === 2 ? 'x' : '.') : i % 2 === 1 ? '.' : 'x')).join(''); }
  if (inst === 'claps') { const per = Math.max(1, r.beat / r.slot); return b.split('').map((_, i) => (i % (2 * per) === per ? 'X' : '.')).join(''); }
  return b;
}
export const partOf = (r: Iqa, inst: InstId): string => (inst === r.lead ? r.base : (r.parts && r.parts[inst]) || derived(r, inst));
export const kitOf = (r: Iqa, kit?: RenderOpt['kit']): InstId[] =>
  INSTRUMENTS.map((i) => i.id).filter((id) => { const k = kit && kit[id]; return k && k.on !== undefined ? k.on : r.kit.includes(id) || id === r.lead; });

/** All strokes of one cycle, in time order, offsets in ticks. */
export function hitsOf(r: Iqa, opt: RenderOpt = {}): Hit[] {
  const out: Hit[] = [], C = cycleTicks(r);
  for (const inst of kitOf(r, opt.kit)) {
    const p = partOf(r, inst), vol = opt.kit?.[inst]?.vol ?? 1, reps = Math.max(1, Math.round(r.base.length / p.length));
    let dums = 0;
    for (let rep = 0; rep < reps; rep++) for (let i = 0; i < p.length; i++) {
      const s = p[i]; if (s === '.') continue;
      const slot = rep * p.length + i;
      let v = VEL[s] ?? 0.7;
      if (s === 'D') { if (dums++ > 0) v = 0.92; }
      if (slot === 0) v = Math.min(1, v * 1.06);
      out.push({ o: slotTick(r, slot), inst, s, v: v * vol });
    }
    if (opt.fill && inst === r.lead && r.slot >= 24) { // light strokes in the silences, as players fill the skeleton
      const half = r.slot / 2;
      for (let i = 0; i < p.length; i++) {
        if (p[i] !== '.') continue;
        out.push({ o: slotTick(r, i), inst, s: 'k', v: 0.34 * vol, fill: true }, { o: slotTick(r, i) + half, inst, s: 'k', v: 0.42 * vol, fill: true });
      }
    }
  }
  return out.filter((h) => h.o < C).sort((a, b) => a.o - b.o || (a.s === 'D' ? -1 : 1));
}
/** Small, repeatable differences of force and time between cycles, so that a loop does not sound like a machine. */
export function humanize(cycle: number, k: number): { dv: number; dt: number } {
  const r = rng(cycle * 7919 + k * 104729 + 17);
  return { dv: 1 + (r() - 0.5) * 0.14, dt: (r() - 0.5) * 0.007 };
}

/** Renders whole cycles to one mono buffer. Used by the background loop and by the tests. */
export function renderRhythm(r: Iqa, bpm: number, cycles: number, fs: number, opt: RenderOpt & { human?: boolean; tail?: boolean; vol?: number } = {}): Float32Array {
  const spt = 60 / toQuarterBpm(r, bpm) / TPQ, C = cycleTicks(r), hits = hitsOf(r, opt);
  const total = Math.round(C * cycles * spt * fs), y = new Float32Array(total + (opt.tail ? fs : 0));
  const cache = new Map<string, Float32Array | null>();
  for (let c = 0; c < cycles; c++) hits.forEach((h, k) => {
    const key = h.inst + h.s; if (!cache.has(key)) cache.set(key, renderStroke(h.inst, h.s, fs));
    const s = cache.get(key); if (!s) return;
    const hu = opt.human === false ? { dv: 1, dt: 0 } : humanize(c, k);
    const at = Math.round((c * C + h.o) * spt * fs + (c + k === 0 ? 0 : hu.dt * fs)), g = h.v * hu.dv * instById(h.inst).gain;
    for (let i = 0; i < s.length; i++) { let q = at + i; if (q < 0) continue; if (q >= y.length) { if (opt.tail) break; q %= y.length; } y[q] += s[i] * g; }
  });
  const vol = opt.vol ?? 0.6; for (let i = 0; i < y.length; i++) y[i] = soft(y[i]) * vol;
  return y;
}

/* ---------- which cycle suits a piece ---------- */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mod = (v: number, m: number) => ((v % m) + m) % m;
export function candidates(meter: Meter, region?: Region): Iqa[] {
  const bt = barTicksOf(meter), compound = meter[1] >= 8 && meter[0] % 3 === 0 && meter[0] > 3;
  const out = allRhythms().filter((r) => {
    if (r.audio) return false;
    const C = cycleTicks(r), rc = r.beat === 72;
    return (C % bt === 0 || bt % C === 0) && rc === compound && (!region || r.region === region);
  });
  return out.length ? out : [plain(meter)];
}
export interface RhythmFit { rhythm: Iqa; score: number; reasons: string[]; dumHit: number; dumTotal: number; onGridPct: number }
const PRIOR: Record<string, number> = { maqsum: 0.85, baladi: 0.8, saidi: 0.65, wahda: 0.65, malfuf: 0.8, ayyub: 0.75, samai_thaqil: 0.95, samai_aqsaq: 0.05, waltz: 0.7, samai_darij: 0.75, yuruk: 0.8, tn_btayhi: 0.6, tn_barwal: 0.55, tn_khatm: 0.55, dz_berwali: 0.6, ma_chaabi: 0.6, masmudi_kabir: 0.6, fallahi: 0.7 };
const SRC_BONUS: Record<Source, number> = { doc: 0.03, meter: 0.01, draft: -0.02, user: 0.02 };

/** Ranks the cycles that fit the meter by how the melody falls on their strokes. Regions the user prefers get a small lead. */
export function suggest(piece: Piece, bpm = piece.bpm, prefer: Region[] = []): RhythmFit[] {
  const perf = performance(piece, { mode: 'once' }), on = perf.events;
  if (!on.length) return [];
  const meter = piece.meter, bt = barTicksOf(meter), total = perf.totalTicks;
  const m0 = piece.measures[0], origin = m0 && m0.ticks < bt - 1 ? m0.ticks : 0; // pick-up bar
  const core = on.filter((o) => o.dur >= 18).length >= Math.min(8, on.length) ? on.filter((o) => o.dur >= 18) : on;
  const isBar = new Set(on.filter((o) => mod(o.tick - origin, bt) < 3));
  const melRate = on.length / Math.max(1, total / TPQ), last = on[on.length - 1];
  return candidates(meter).map((r) => {
    const C = cycleTicks(r), hits = r.base.split('').map((s, i) => ({ s, o: slotTick(r, i) })).filter((h) => h.s !== '.');
    const tol = Math.min(6, r.slot / 4);
    const near = (p: number) => { let b: any = null, bd = 1e9; for (const h of hits) { const d = Math.min(Math.abs(p - h.o), C - Math.abs(p - h.o)); if (d < bd) { bd = d; b = h; } } return bd <= tol ? b : null; };
    let sw = 0, sc = 0, grid = 0;
    core.forEach((o) => { const w = clamp(o.dur / 24, 0.5, 3), h = near(mod(o.tick - origin, C)); sw += w; if (h) { grid++; sc += w * (h.s === 'D' ? (o.dur >= 30 ? 1 : 0.85) : o.dur >= 30 ? 0.55 : 1); } });
    let dt = 0, dh = 0, ds = 0;
    for (let c = -1; c * C + origin < total; c++) for (const h of hits) {
      if (h.s !== 'D') continue;
      const t = origin + c * C + h.o; if (t < 0 || t >= total) continue;
      dt++;
      const hit = on.find((o) => Math.abs(o.tick - t) <= tol), held = on.some((o) => o.tick < t && o.tick + o.dur > t + 6);
      if (hit) { dh++; ds += hit.dur >= 30 || isBar.has(hit) ? 1 : 0.75; } else ds += held ? 0.5 : 0.2;
    }
    const f1 = sw ? sc / sw : 0, f2 = dt ? ds / dt : 0;
    const drumRate = hits.filter((h) => h.s !== 'K').length / (C / TPQ);
    const f4 = Math.exp(-Math.pow(Math.log(drumRate / melRate) - Math.log(0.7), 2) / 1.3);
    const hl = near(mod(last.tick - origin, C)), f5 = !hl ? 0 : hl.s === 'D' ? 1 : 0.6;
    const q = fromQuarterBpm(r, bpm), [lo, hi] = r.tempo, ft = q >= lo && q <= hi ? 1 : Math.exp(-2.5 * Math.pow(Math.log2(q < lo ? q / lo : q / hi), 2));
    const score = 0.3 * f1 + 0.29 * f2 + 0.1 * f4 + 0.05 * f5 + 0.16 * ft + 0.07 * (PRIOR[r.id] ?? 0.45) + SRC_BONUS[r.src] + (prefer.includes(r.region) ? 0.05 : 0) - (C > 16 * TPQ ? 0.05 : 0);
    const bars = C / bt, reasons: string[] = [];
    reasons.push(bars === 1 ? 'دورته مازورة كاملة من ' + meter[0] + '/' + meter[1] : bars > 1 ? 'دورته ' + (bars === 2 ? 'مازورتان' : bars + ' مازورات') + ' من ' + meter[0] + '/' + meter[1] : 'تتكرر دورته ' + (Math.round(1 / bars) === 2 ? 'مرتين' : Math.round(1 / bars) + ' مرات') + ' في المازورة');
    if (dt) reasons.push(dh + ' من ' + dt + ' ضربة دم تقع على بداية نغمة');
    if (ft < 0.6) reasons.push('سرعة المقطوعة خارج مجاله المعتاد');
    return { rhythm: r, score, reasons, dumHit: dh, dumTotal: dt, onGridPct: Math.round((100 * grid) / core.length) };
  }).sort((a, b) => b.score - a.score);
}

/* ---------- a cycle taken from a recording ---------- */
export interface HeardHit { t: number; low: boolean; level: number }
/** Folds detected strokes on a grid of `slots` per cycle and keeps the ones that come back in most cycles. */
export function patternFromHits(hits: HeardHit[], cycleSec: number, slots: number, start: number): { base: string; agree: number; cycles: number } {
  const slotSec = cycleSec / slots, votes = Array.from({ length: slots }, () => ({ D: 0, T: 0, lv: 0 }));
  const end = hits.length ? hits[hits.length - 1].t : 0, cycles = Math.max(1, Math.round((end - start + slotSec) / cycleSec));
  let near = 0;
  hits.forEach((h) => {
    const k = Math.round((h.t - start) / slotSec); if (k < 0) return;
    if (Math.abs(h.t - start - k * slotSec) < slotSec * 0.32) near++;
    const v = votes[k % slots]; if (h.low) v.D++; else v.T++; v.lv += h.level;
  });
  const base = votes.map((v) => { const n = v.D + v.T; if (n < cycles * 0.5) return '.'; return v.D >= v.T ? 'D' : v.lv / n < 0.35 ? 'K' : 'T'; }).join('');
  return { base, agree: hits.length ? near / hits.length : 0, cycles };
}
