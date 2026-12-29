/* The curriculum: ten fields, and in each the units that lead from the first even stroke to a melody that turns from one maqam to another. A unit says what it is for, what makes it hard, when it is passed and what is
   measured. Those that are played are written with the notes of the maqam that the player has chosen, on the strings of his own tuning, and are judged by a film with the same measures as every other film.
   Those that are heard are questions with one right answer (quiz.ts). Every scale comes from the one table of maqamat (maqam.ts), every rhythm from the library (iqa.ts). The lines are exercises built on the way
   of the maqam; none of them is a known melody, and the app says so. The last field takes its phrases from the player's own pieces. */
import { type Course, centsToHz } from './tuner.ts';
import type { CritId } from './criteria.ts';
import { type Drill, type DrillKind, type Goal, bar, excerpt, fromCents, nt } from './drills.ts';
import { placeOf } from './errors.ts';
import { type Iqa, cycleTicks, hitsOf, rhythmById } from './iqa.ts';
import { type Degree, type MaqamInfo, type Tonic, degreesOn, formsOf, maqamInfo, moveOf, opensOf, seat, tonicKey, tonicsFor, withForm } from './maqam.ts';
import { pointsOf } from './look.ts';
import { phrases } from './phrases.ts';
import { type Acc, type Dyn, type Mark, type Measure, type Meter, type Piece, type ScoreNote, type Step, parse, pitchSettings, toText, writtenCents } from './score.ts';

export type FieldId = 'ear' | 'pick' | 'exact' | 'maqam' | 'steps' | 'rhythm' | 'speed' | 'phrase' | 'modulate' | 'music';
export interface Field { id: FieldId; ar: string; aim: string; /** what is measured in it */ by: string; n: string; /** its units are written in the maqam that is chosen */ inMaqam: boolean }
/** In the order in which a beginner meets them. */
export const FIELDS: Field[] = [
  { id: 'ear', ar: 'الأذن', aim: 'تعرف النغمة وبُعدها وجنسها قبل أن تعزفها', by: 'إجابات صحيحة، وأصغر فرق تميّزه بالسنت', n: 'ear', inMaqam: false },
  { id: 'pick', ar: 'الريشة', aim: 'ضربات متساوية القوة، في الاتجاهين، وعلى أي وتر', by: 'فرق القوة بين الضربات، وتناوب اتجاهها، والأوتار التي ترنّ بلا قصد', n: 'pick', inMaqam: false },
  { id: 'exact', ar: 'الزمن والدقة', aim: 'كل ضربة في وقتها، بمترونوم وبلا مترونوم', by: 'بُعد كل ضربة عن وقتها، وثبات السرعة', n: 'metro', inMaqam: true },
  { id: 'maqam', ar: 'المقام وأجناسه', aim: 'كل درجة من المقام في موضعها', by: 'بُعد كل درجة عن موضعها بالسنت', n: 'maqam', inMaqam: true },
  { id: 'steps', ar: 'الانتقال بين الدرجات', aim: 'الوصول إلى النغمة التالية في وقتها وبلا انقطاع', by: 'الانتقالات التي وصلت في وقتها ولم تنقطع قبلها النغمة', n: 'swap', inMaqam: true },
  { id: 'rhythm', ar: 'الإيقاع الشرقي', aim: 'تسمع الدم والتك، وتعزف عليهما', by: 'إجابات صحيحة، وبُعد الضربات عن ضربات الإيقاع', n: 'drum', inMaqam: true },
  { id: 'speed', ar: 'السرعة والتحكم فيها', aim: 'سرعة ترتفع والنظافة باقية', by: 'النغمات السريعة التي وصلت صحيحة، وثبات السرعة', n: 'speed', inMaqam: true },
  { id: 'phrase', ar: 'الجملة الموسيقية', aim: 'سؤال وجواب وقفلة على سير المقام', by: 'المعايير الثلاثة عشر مجتمعة', n: 'note', inMaqam: true },
  { id: 'modulate', ar: 'الانتقال بين المقامات', aim: 'تخرج إلى مقام آخر وتعود إلى قرارك', by: 'مواضع الدرجات في المقامين', n: 'refresh', inMaqam: true },
  { id: 'music', ar: 'المقام في مقطوعاتك', aim: 'ما تدربت عليه، في جمل من مكتبتك أنت', by: 'المعايير الثلاثة عشر مجتمعة', n: 'sheet', inMaqam: false },
];
export const fieldOf = (id: FieldId): Field => FIELDS.find((f) => f.id === id)!;
export type QuizId = 'updown' | 'gap' | 'tune' | 'jins' | 'degree' | 'odd' | 'iqa' | 'maqam';
type Lvl = 1 | 2 | 3 | 4 | 5;
export interface Unit { id: string; field: FieldId; lvl: Lvl; ar: string; aim: string; how: string[]; /** what is asked before it counts as passed */ goal?: [Goal['metric'] | CritId, number]; quiz?: QuizId; /** tempo at the beginning and at the goal */ bpm?: [number, number]; beside?: Drill['beside']; hands?: boolean; rhythm?: string }
export interface Here { courses: Pick<Course, 'i' | 'ar' | 'freq'>[]; a4?: number; maqam: MaqamInfo; tonic?: Tonic; /** another rhythm than the one of the unit */ rhythm?: string }

const U = (id: string, field: FieldId, lvl: Lvl, ar: string, aim: string, how: string[], o: Partial<Unit>): Unit => ({ id, field, lvl, ar, aim, how, ...o });
export const UNITS: Unit[] = [
  U('ear1', 'ear', 1, 'أعلى أم أخفض؟', 'تسمع أصغر فرق بين نغمتين', ['اسمع النغمتين، ثم قل أين الثانية من الأولى.', 'يضيق الفرق من سؤال إلى سؤال، من صوت كامل حتى عُشر صوت.'], { quiz: 'updown' }),
  U('ear2', 'ear', 2, 'كم بينهما؟', 'تميّز نصف الصوت من ثلاثة أرباعه ومن الصوت الكامل', ['غنِّ النغمتين بعد سماعهما، ثم أجب.', 'ثلاثة أرباع الصوت هي ما يفتقده البيانو: انتبه إليها أكثر.'], { quiz: 'gap' }),
  U('ear3', 'ear', 2, 'طابق النغمة', 'تضبط نغمة على أخرى بأذنك وحدها', ['حرّك النغمة الثانية حتى تختفي الموجة بينهما.', 'لا يظهر أي رقم قبل أن تقول إنهما تطابقتا.'], { quiz: 'tune' }),
  U('ear4', 'ear', 3, 'أي جنس تسمع؟', 'تعرف الجنس من لونه', ['أصغِ إلى النغمة الثانية والثالثة: فيهما لون الجنس.', 'إن ترددت فأعد سماعه قبل أن تجيب.'], { quiz: 'jins' }),
  U('ear5', 'ear', 4, 'أي درجة هذه؟', 'تعرف مكان النغمة من القرار', ['يُسمعك ميزان السلّم أولاً، ثم نغمة واحدة منه.', 'انزل منها بصوتك إلى القرار وعدّ الدرجات.'], { quiz: 'degree' }),
  U('ear6', 'ear', 5, 'أين الانحراف؟', 'تكشف درجة خرجت قليلاً عن موضعها', ['السلّم يُعزف مرتين: مرة صحيحة، ومرة فيها درجة منحرفة.', 'يصغر الانحراف من أربعين سنتاً حتى خمسة عشر.'], { quiz: 'odd' }),
  U('ear7', 'ear', 5, 'أي مقام تسمع؟', 'تعرف المقام من سيره صعوداً وهبوطاً', ['اسمع الجذع أولاً: منه تعرف العائلة.', 'ثم اسمع الفرع: فيه الفرق بين الأقارب.'], { quiz: 'maqam' }),

  U('pick1', 'pick', 1, 'ضربات متساوية', 'كل ضربة نازلة بقوة التي قبلها', ['دع الريشة تنزل بوزن اليد، ولا تدفعها.', 'بعد كل ضربة تستند الريشة إلى الوتر التالي.'], { goal: ['pick', 84], bpm: [60, 80] }),
  U('pick2', 'pick', 2, 'نازلة وصاعدة', 'اتجاهان يتناوبان بلا انقطاع', ['المعصم يتحرك والذراع ساكنة.', 'الصاعدة أضعف عند أغلب العازفين: اسمعها واجعلها في قوة النازلة.'], { goal: ['alt', 86], bpm: [60, 84], hands: true }),
  U('pick3', 'pick', 3, 'بين وترين', 'تغيير الوتر دون أن يرنّ غيره', ['قرّب الريشة من الأوتار: المسافة القصيرة أدق.', 'أسكت الوتر الذي تركته بطرف الكف.'], { goal: ['clean', 86], bpm: [56, 80] }),
  U('pick4', 'pick', 4, 'النبر', 'أول المازورة أوضح مما بعده', ['اضرب الأولى من أعلى، والبقية من قرب الوتر.', 'أخفت ما بين النبرات قبل أن تقوّي النبرة نفسها.'], { goal: ['accent', 4], bpm: [60, 84] }),
  U('pick5', 'pick', 5, 'الفرداش', 'ضربات سريعة متصلة على نغمة واحدة', ['ابدأ ببطء، والريشة لا تخرج من بين الوترين.', 'إن تعب الساعد فأنت تضغط على الريشة: أرخِ الأصابع.'], { goal: ['near', 78], bpm: [54, 78] }),

  U('exact1', 'exact', 1, 'نقرة على كل نبضة', 'الضربة تقع مع النقرة، لا قبلها ولا بعدها', ['إن اختفت نقرة المترونوم تحت ضربتك فأنت في الموضع.', 'عدّ بصوت مسموع قبل أن تبدأ.'], { goal: ['near', 80], bpm: [60, 84] }),
  U('exact2', 'exact', 2, 'مدد مختلفة', 'كل نغمة تأخذ مدتها كاملة', ['أبقِ الإصبع على الوتر حتى تُضرب النغمة التالية.', 'عدّ داخل النغمات الطويلة ولا تنتظرها.'], { goal: ['hold', 88], bpm: [60, 80] }),
  U('exact3', 'exact', 3, 'نقرة واحدة في المازورة', 'تحمل النبض بنفسك بين نقرتين', ['النقرة على أول كل مازورة وحدها.', 'إن سبقتها فأنت تستعجل النغمات القصيرة.'], { goal: ['near', 80], bpm: [60, 84], beside: 'bar' }),
  U('exact4', 'exact', 4, 'بلا مترونوم', 'السرعة نفسها من الأول إلى الآخر', ['خذ السرعة من العدّ في البداية، ثم أكمل وحدك.', 'لا تسرع في السهل، ولا تبطئ في الصعب.'], { goal: ['steady', 88], bpm: [66, 88], beside: 'off' }),
  U('exact5', 'exact', 5, 'بين النبضات', 'ضربات تقع في منتصف النبضة', ['القدم على النبضة، والريشة بين النبضتين.', 'غنِّ السكتة ولا تتركها فراغاً.'], { goal: ['near', 80], bpm: [54, 78] }),

  U('maqam1', 'maqam', 1, 'الجذع وحده', 'الجنس الأول، نغمة نغمة، على قرار ممتد', ['شغّل النغمة المرجعية واعزف فوقها.', 'قف على كل درجة حتى تستقر، ثم انتقل.'], { goal: ['place', 78], bpm: [50, 66] }),
  U('maqam2', 'maqam', 2, 'الجذع والفرع', 'تصل الجنسين عند الغمّاز', ['قف على الغمّاز: منه يبدأ الفرع.', 'غنِّ أول الفرع قبل أن تعزفه.'], { goal: ['place', 80], bpm: [60, 80] }),
  U('maqam3', 'maqam', 3, 'السلّم صعوداً وهبوطاً', 'الدرجات كلها، وما يتغير منها في الهبوط', ['انتبه إلى الدرجة التي تتغير بين الصعود والهبوط.', 'انزل بالعناية التي صعدت بها.'], { goal: ['place', 82], bpm: [66, 92] }),
  U('maqam4', 'maqam', 4, 'على ركوز آخر', 'الأبعاد نفسها من قرار جديد', ['اعزف القرار الجديد أولاً حتى تألفه أذنك.', 'الأبعاد لا تتغير، والأصابع هي التي تتغير.'], { goal: ['place', 82], bpm: [60, 84] }),
  U('maqam5', 'maqam', 5, 'المقام بالكروش', 'المواضع ثابتة والأصابع أسرع', ['لا ترفع السرعة حتى تأتي الدرجات في مواضعها ثلاث مرات.', 'أبقِ الأصابع قريبة من الأوتار.'], { goal: ['place', 84], bpm: [60, 88] }),

  U('steps1', 'steps', 1, 'درجات متجاورة', 'إصبع ينزل قبل أن يرتفع الذي قبله', ['جهّز الإصبع التالي وأنت ما زلت على النغمة.', 'لا فراغ بين النغمتين.'], { goal: ['moves', 86], bpm: [56, 80] }),
  U('steps2', 'steps', 2, 'ثالثات', 'قفزة فوق درجة دون أن تتأخر', ['انظر إلى الموضع التالي قبل أن تنتقل إليه.', 'اسمع النغمتين معاً في ذهنك.'], { goal: ['moves', 86], bpm: [56, 80] }),
  U('steps3', 'steps', 3, 'رابعات وخامسات', 'الانتقال من وتر إلى وتر في وقته', ['الريشة تسبق الإصبع إلى الوتر الجديد.', 'الإصبع الواحد قد يغطي وترين متجاورين: جرّبه في الرابعات.'], { goal: ['moves', 86], bpm: [52, 76] }),
  U('steps4', 'steps', 4, 'تسلسل من أربع نغمات', 'النموذج نفسه من درجة إلى درجة', ['أول كل أربع أوضح قليلاً من التي بعدها.', 'فكّر في الأربع كلها حركة واحدة.'], { goal: ['moves', 85], bpm: [60, 88] }),
  U('steps5', 'steps', 5, 'قفزات حتى الجواب', 'أبعد المسافات في أقصر وقت', ['حدّد المكان بعينك في المرة الأولى، ثم اعزفه دون أن تنظر.', 'أرخِ الإبهام خلف الزند.'], { goal: ['moves', 85], bpm: [54, 80] }),

  U('rhythm1', 'rhythm', 1, 'أي إيقاع تسمع؟', 'تعرف الإيقاع من موضع الدم', ['عدّ الدم في الدورة، ثم اسمع أين يقع.', 'تبدأ بإيقاعات متباعدة، ثم تتقارب.'], { quiz: 'iqa' }),
  U('rhythm2', 'rhythm', 1, 'نبض داخل الإيقاع', 'ضربتك مع نبض الطبلة', ['اسمع دورتين قبل أن تدخل.', 'الدم الأول هو بيتك: عد إليه كل دورة.'], { goal: ['near', 78], bpm: [66, 92], rhythm: 'maqsum' }),
  U('rhythm3', 'rhythm', 2, 'دم وتك على وترين', 'هيكل المقسوم بالريشة: الغليظ للدم والرفيع للتك', ['قل دم وتك بصوتك وأنت تعزف.', 'الضربات بين النبضات هي ما يصنع المقسوم.'], { goal: ['near', 78], bpm: [60, 88], rhythm: 'maqsum' }),
  U('rhythm4', 'rhythm', 3, 'البلدي', 'دمّان في أول الدورة، والتك بعدهما', ['الدم الثاني في قوة الأول.', 'لا تستعجل التك الذي بينهما.'], { goal: ['near', 80], bpm: [60, 88], rhythm: 'baladi' }),
  U('rhythm5', 'rhythm', 4, 'لحن على هيكل الإيقاع', 'نغمات المقام تقع على ضربات الإيقاع', ['اعزف الهيكل على وتر واحد أولاً، ثم أدخل النغمات.', 'اللحن يتكئ على الدم.'], { goal: ['near', 80], bpm: [60, 88], rhythm: 'saidi' }),
  U('rhythm6', 'rhythm', 5, 'السماعي الثقيل', 'عشر كروشات: ثلاث واثنتان واثنتان وثلاث', ['عدّ 3 ثم 2 ثم 2 ثم 3.', 'الميزان الأعرج يُحَسّ ولا يُحسب: كرره حتى تمشي عليه.'], { goal: ['near', 80], bpm: [46, 66], rhythm: 'samai_thaqil' }),

  U('speed1', 'speed', 1, 'ضعف السرعة', 'من النوار إلى الكروش دون أن يتحرك النبض', ['النبض ثابت، والريشة وحدها تتضاعف.', 'إن اهتز النبض عند الكروش فانزل خمساً.'], { goal: ['near', 80], bpm: [60, 88] }),
  U('speed2', 'speed', 2, 'الجذع متصلاً', 'كروش متصلة على أربع نغمات أو خمس', ['الأصابع تنزل من قرب، ولا ترتفع أكثر من سنتيمتر.', 'اليدان في اللحظة نفسها.'], { goal: ['near', 80], bpm: [76, 112] }),
  U('speed3', 'speed', 3, 'دفعات قصيرة', 'أربع دوبل كروش ثم وقفة', ['الوقفة للراحة: أرخِ اليدين فيها.', 'الدفعة حركة واحدة لا أربع حركات.'], { goal: ['fingers', 82], bpm: [58, 84] }),
  U('speed4', 'speed', 4, 'السلّم متصلاً', 'دوبل كروش من القرار إلى الجواب والعودة', ['علّم المواضع التي يتغير فيها الوتر وتدرّب عليها وحدها.', 'ارفع السرعة خمساً حين تأتي ثلاث مرات نظيفة.'], { goal: ['fingers', 82], bpm: [52, 76] }),
  U('speed5', 'speed', 5, 'سريع بلا تسارع', 'السرعة العالية والنبض في مكانه', ['نقرة على أول المازورة وحدها.', 'سجّل نفسك مرة واسمع آخرها ثم أولها.'], { goal: ['steady', 88], bpm: [60, 84], beside: 'bar' }),

  U('phrase1', 'phrase', 1, 'سؤال وجواب', 'جملة تقف على الغمّاز، وأخرى تعود إلى القرار', ['تنفّس بين الجملتين.', 'النغمة الأخيرة أطول وأهدأ.'], { goal: ['score', 82], bpm: [60, 80] }),
  U('phrase2', 'phrase', 2, 'الفكرة تعلو درجة', 'النموذج نفسه من درجة أعلى', ['الإيقاع واحد في المرتين، والنغمات هي التي تتغير.', 'المنقوطة أطول مما تظن: عدّها.'], { goal: ['score', 82], bpm: [60, 84] }),
  U('phrase3', 'phrase', 3, 'القفلة', 'العودة إلى القرار كما يعود المقام', ['انزل درجة درجة، ولا تستعجل القرار.', 'خفّف الصوت مع النزول.'], { goal: ['score', 83], bpm: [60, 84] }),
  U('phrase4', 'phrase', 4, 'جملة كاملة السير', 'من القرار إلى الجواب، ثم العودة', ['ذروة الجملة نغمة واحدة: اصعد إليها.', 'قسّمها على أنفاس، لا على مازورات.'], { goal: ['score', 84], bpm: [66, 92] }),
  U('phrase5', 'phrase', 5, 'جملة على السماعي', 'لحن يمشي على عشر كروشات', ['اسمع الإيقاع وحده أولاً.', 'مواضع الثقل: الأولى والرابعة والسادسة والثامنة.'], { goal: ['score', 84], bpm: [50, 72], rhythm: 'samai_thaqil' }),

  U('modulate1', 'modulate', 1, 'تبديل الفرع', 'الجذع باقٍ، والجنس الذي فوقه يتغير', ['الغمّاز مشترك بين الفرعين: قف عليه قبل التبديل.', 'النغمة التي تتغير تأتي بعد الغمّاز مباشرة أو بعدها بواحدة: حضّرها.'], { goal: ['place', 78], bpm: [54, 72] }),
  U('modulate2', 'modulate', 2, 'إلى مقام قريب', 'تخرج بجنس واحد وتعود', ['غنِّ قرار المقام الجديد قبل أن تنتقل إليه.', 'أثبت المقام الأول قبل أن تتركه.'], { goal: ['place', 80], bpm: [54, 76] }),
  U('modulate3', 'modulate', 3, 'المقام الجديد كاملاً', 'سلّم من كل مقام، ثم العودة', ['لا توقف عند التحويل.', 'اسمع الفرق في الدرجة التي تغيرت.'], { goal: ['place', 82], bpm: [60, 84] }),
  U('modulate4', 'modulate', 4, 'طريق آخر من المقام نفسه', 'تحويل ثانٍ، بأصابع مختلفة', ['قارن بين التحويلين: ما الذي تغير في كل منهما؟', 'الهبوط أصعب من الصعود: ابدأ به.'], { goal: ['place', 82], bpm: [60, 84] }),
  U('modulate5', 'modulate', 5, 'ثلاثة مقامات في نفس واحد', 'خروج، ثم خروج، ثم عودة إلى القرار الأول', ['احفظ الطريق قبل أن ترفع السرعة.', 'القرار الأخير هو القرار الأول نفسه.'], { goal: ['place', 84], bpm: [60, 88] }),

  U('music1', 'music', 1, 'أسهل جملة عندك', 'جملة قصيرة من مقطوعة في مكتبتك', ['اسمعها كما كُتبت، ثم غنّها.', 'اعزفها ثلاث مرات بلا خطأ قبل أن ترفع السرعة.'], { goal: ['score', 82] }),
  U('music2', 'music', 2, 'جملتان متصلتان', 'تصل الجملتين بلا توقف بينهما', ['تدرّب على آخر الأولى وأول الثانية وحدهما.', 'ثم اعزف الجملتين.'], { goal: ['score', 83] }),
  U('music3', 'music', 3, 'على سرعتها', 'الجملتان على السرعة المكتوبة', ['ارفع السرعة خمساً خمساً.', 'إن أخطأت مرتين متتاليتين فانزل خمساً.'], { goal: ['score', 84] }),
  U('music4', 'music', 4, 'أصعب جملة عندك', 'الموضع الذي تتجنبه', ['قسّمها إلى نصفين، ثم صلهما.', 'اعزف أصعب نغمتين فيها عشر مرات ببطء.'], { goal: ['score', 84] }),
  U('music5', 'music', 5, 'القسم كاملاً', 'ثماني مازورات فيها أصعب ما عندك', ['ابدأ من المازورة التي قبل الموضع الصعب.', 'بعدها قيّم المقطوعة كلها.'], { goal: ['score', 85] }),
];
export const unitById = (id: string | null | undefined): Unit | null => UNITS.find((u) => u.id === id) || null;
export const unitsOf = (f: FieldId): Unit[] => UNITS.filter((u) => u.field === f);
export const LVL_AR = ['', 'بداية', 'سهل', 'متوسط', 'صعب', 'متقدم'];

/* ---------- from words to notes ---------- */
type N = { step: Step; acc: Acc; oct: number };
interface Voices { up: Degree[]; down: Degree[]; /** other scales, by a letter */ x?: Record<string, Degree[]>; /** open strings by a letter */ o?: Record<string, N> }
const shift = (d: Degree, oct: number): N => ({ step: d.step, acc: d.acc, oct: d.oct + oct });
/** Bars from a line of words. 0 to 7 are the degrees going up, d0 to d7 going down, x3 a degree of the scale x, a negative number a degree under the tonic, a letter an open string, r a rest. After a colon stands the
    note value, which stays until another one comes; a dot makes it longer by half; > is an accent, n and u the direction of the plectrum. */
export function write(line: string, V: Voices, meter: Meter = [4, 4]): Measure[] {
  let den = 4, dots = 0; return line.split('|').map((b) => b.trim()).filter(Boolean).map((b) => bar(b.split(/\s+/).map((w): ScoreNote => {
    const q = /^([a-z]?)(-?\d+)?(?::(\d+)(\.?))?(!?(?:pp|p|mf|f))?([>nu]*)$/.exec(w); if (!q) throw new Error('unreadable: ' + w); const [, l, k, dn, dt, dy, sg] = q; if (dn) { den = +dn; dots = dt ? 1 : 0; } const o = { dots, ...(sg.includes('>') ? { mark: 'ac' as Mark } : {}), ...(sg.includes('n') ? { pick: 'd' as const } : sg.includes('u') ? { pick: 'u' as const } : {}), ...(dy ? { dyn: dy.replace('!', '') as Dyn } : {}) };
    if (l === 'r' && k === undefined) return nt(null, den, o); if (k === undefined) { const s = V.o?.[l]; if (!s) throw new Error('no string ' + l); return nt(s, den, o); } const S = l === 'd' ? V.down : l ? V.x?.[l] : V.up; if (!S) throw new Error('no scale ' + l); const i = +k, at = ((i % 7) + 7) % 7, oct = Math.floor(i / 7); return nt(i === 7 ? shift(S[7], 0) : shift(S[at], oct), den, o);
  }), meter));
}
const heard = (n: N) => writtenCents(n) + pitchSettings.transpose * 100;
/** Where a maqam lies best on these strings: the octave in which all its degrees can be reached without leaving the first positions. */
export function lay(m: MaqamInfo, t: Tonic, courses: Here['courses'], a4 = 440): { tonic: Tonic; far: number } {
  const s = seat(t), L = [s.oct, s.oct + 1, s.oct - 1].map((oct) => { const q = { ...s, oct }, P = [...degreesOn(m, 'up', q), ...degreesOn(m, 'down', q)].map((d) => placeOf(heard(shift(d, 0)), courses, a4)), far = P.some((p) => !p) ? 99 : Math.max(...P.map((p) => p!.semis)); return { tonic: q, far }; }); return L[0].far <= 7.5 ? L[0] : L.sort((a, b) => a.far - b.far)[0];
}
/** Another tonic for the same maqam: the nearest to a fifth or a fourth away that lies well and needs few signs. */
function elsewhere(m: MaqamInfo, t: Tonic, x: Here): Tonic | null { const want = tonicKey(t), L = tonicsFor(m).filter((q) => tonicKey(q) !== want && q.acc === t.acc).map((q) => { const l = lay(m, q, x.courses, x.a4), D = degreesOn(m, 'up', l.tonic), signs = D.slice(0, 7).reduce((s, d) => s + Math.abs(d.acc), 0), d = Math.abs(heard(l.tonic) - heard(lay(m, t, x.courses, x.a4).tonic)) % 1200; return { t: l.tonic, c: signs + (l.far > 7.5 ? 30 : 0) + Math.min(Math.abs(d - 500), Math.abs(d - 700)) / 60 }; }).sort((a, b) => a.c - b.c); return L[0]?.t || null; }

interface Raw { ms: Measure[]; meter?: Meter; maqam?: MaqamInfo; tonic?: Tonic; key?: Degree[]; note?: string; title?: string; start?: number; target?: number; text?: string; bars?: number[]; pid?: string }
const F4: Meter = [4, 4];
/** A line of quarters that fills whole bars: the last note takes what is left. */
const fill = (ix: string[]): string => { const out: string[] = []; for (let i = 0; i < ix.length; i += 4) { const g = ix.slice(i, i + 4), left = 4 - g.length; if (left && i + 4 >= ix.length) { const last = g[g.length - 1]; g[g.length - 1] = last + (left === 3 ? ':1' : left === 2 ? ':2.' : ':2'); } g[0] = g[0].includes(':') ? g[0] : g[0] + ':4'; out.push(g.join(' ')); } return out.join(' | ').replace(/(\d+):4 (.*?):(1|2\.?)$/, '$1:4 $2:$3'); };
const run = (a: number, b: number, p = ''): string[] => { const o: string[] = []; for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) o.push(p + i); return o; };

function strings(x: Here): Record<string, N> {
  const S = x.courses.map((c) => 6900 + 1200 * Math.log2(c.freq / (x.a4 ?? 440))).sort((a, b) => a - b).filter((c, i, L) => !i || c - L[i - 1] > 60), p = base(), top = S.length - 1, k = Math.max(0, Math.min(top - 1, S.length >= 5 ? top - 2 : top - 1)), w = (c: number) => fromCents(Math.round(c / 50) * 50, p); return { a: w(S[k]), b: w(S[Math.min(top, k + 1)]), c: w(S[Math.max(0, k - 1)]) };
}
let blank: Piece | null = null; const base = (): Piece => { blank ??= parse('title: x\nmeter: 4/4\ntempo: 60\n| r:1 |').piece; return { ...blank, transpose: pitchSettings.transpose, key: {} }; };
/** The strokes of a rhythm as notes: each lasts until the next one. `what` chooses the note of a stroke. */
function onHits(r: Iqa, cycles: number, what: (s: string, i: number, c: number) => N): Measure[] {
  const C = cycleTicks(r), /* a rhythm with a swing is written straight, as every sheet does */ H = hitsOf(r).filter((h) => h.inst === r.lead && 'DTKS'.includes(h.s)).map((h) => ({ ...h, o: Math.round(h.o / r.slot) * r.slot })), bars = Math.max(1, Math.round(C / ((192 * r.meter[0]) / r.meter[1]))), T = C / bars, out: Measure[] = []; let i = 0;
  const cut = (t: number): [number, number][] => { const L: [number, number][] = []; for (const [v, d, o] of [[192, 1, 0], [144, 2, 1], [96, 2, 0], [72, 4, 1], [48, 4, 0], [36, 8, 1], [24, 8, 0], [18, 16, 1], [12, 16, 0]] as [number, number, number][]) while (t >= v) { L.push([d, o]); t -= v; } return L; };
  for (let c = 0; c < cycles; c++) for (let b = 0; b < bars; b++) { const from = b * T, h = H.filter((q) => q.o >= from && q.o < from + T).sort((p, q) => p.o - q.o), ns: ScoreNote[] = []; if (!h.length || h[0].o > from) cut((h[0]?.o ?? from + T) - from).forEach(([d, o]) => ns.push(nt(null, d, { dots: o }))); h.forEach((q, j) => { const L = cut((h[j + 1]?.o ?? from + T) - q.o); ns.push(nt(what(q.s, i++, c), L[0][0], { dots: L[0][1] })); L.slice(1).forEach(([d, o]) => ns.push(nt(null, d, { dots: o }))); }); out.push(bar(ns, r.meter)); }
  return out;
}
const near = (x: Here) => { const l = lay(x.maqam, x.tonic || x.maqam.home, x.courses, x.a4); return { t: l.tonic, up: degreesOn(x.maqam, 'up', l.tonic), down: degreesOn(x.maqam, 'down', l.tonic), g: x.maqam.ghammaz - 1 }; };
/** The turns of a maqam to others, the nearest first: those that change the fewest notes and stay on the strings. */
export function turnsOf(m: MaqamInfo, t: Tonic, x: Here): { to: MaqamInfo; on: Tonic; say: string }[] { return m.moves.flatMap((v) => { const to = maqamInfo(v.to); if (!to) return []; const q = moveOf(m, v, t), on = { step: q.to.step, acc: q.to.acc, oct: q.to.oct ?? t.oct } as Tonic, best = [on.oct, on.oct + 1, on.oct - 1].map((oct) => ({ ...on, oct })).filter((o) => [...degreesOn(to, 'up', o), ...degreesOn(to, 'down', o)].every((d) => { const p = placeOf(heard(shift(d, 0)), x.courses, x.a4); return p && p.semis <= 9; })).sort((a, b) => Math.abs(heard(a) - heard(t)) - Math.abs(heard(b) - heard(t)))[0]; return best && degreesOn(to, 'up', best).every((d) => d.ok) && degreesOn(to, 'down', best).every((d) => d.ok) ? [{ to, on: best, say: q.ar, n: q.changed.length + (tonicKey(best) === tonicKey(t) ? 0 : 1) }] : []; }).sort((a, b) => a.n - b.n).map(({ n, ...o }) => (void n, o)); }

const MAKE: Record<string, (x: Here) => Raw | null> = {
  pick1: (x) => ({ ms: write('a:4n an an an | bn bn bn bn | an an bn bn | an bn an bn | bn bn an an | a:1n', { up: [], down: [], o: strings(x) }) }),
  pick2: (x) => ({ ms: write('a:8n au an au an au an au | an au an au an au an au | bn bu bn bu bn bu bn bu | bn bu bn bu an au an au | an au bn bu an au bn bu | a:1n', { up: [], down: [], o: strings(x) }) }),
  pick3: (x) => ({ ms: write('a:8n au bn bu an au bn bu | an bu an bu an bu an bu | bn au bn au bn au bn au | an bu bn au an bu bn au | cn cu an au bn bu an au | an bu an cu an bu an cu | a:2n b:2n', { up: [], down: [], o: strings(x) }) }),
  pick4: (x) => { const V = { up: [], down: [], o: strings(x) }; return { ms: write('a:8n> au an au an au an au | bn> bu bn bu bn bu bn bu | an> au an bu bn bu an au | bn> bu an au an bu bn bu | an> bu an bu an bu an bu | a:16n> au an au an au an au bn bu bn bu an au an au | a:1n>', V) }; },
  pick5: (x) => { const q = near(x), s = (k: string) => Array.from({ length: 4 }, (_, i) => k + (i ? '' : ':16')).join(' '), V = { up: q.up, down: q.down, o: strings(x) }; return { ms: write([[s('a'), s('a'), s('a'), s('a')].join(' '), [s('b'), s('b'), s('a'), s('a')].join(' '), [s('0'), s('0'), s('1'), s('1')].join(' '), [s('2'), s('2'), s('1'), s('1')].join(' '), [s('0'), s('1'), s('2'), s('3')].join(' '), [s('3'), s('2'), s('1'), s('0')].join(' '), '0:1'].join(' | '), V), maqam: x.maqam, tonic: q.t }; },

  exact1: (x) => { const q = near(x); return { ms: write('0:4 0 0 0 | 1 1 0 0 | 2 2 1 1 | 0 1 2 1 | 0 0 1 1 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  exact2: (x) => { const q = near(x); return { ms: write('0:1 | 1:2 2:2 | 2:4 1 2 1 | 0:8 1 2 1 0 1 2 1 | 1:2. 2:4 | 2:8 1 1:4 1:2 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  exact3: (x) => { const q = near(x); return { ms: write('0:4 1 2 3 | 3 2 1 0 | 0:8 1 2 3 3 2 1 0 | 0:2 2:4 1 | 1:8 2 3 2 1:4 2 | 3:4. 2:8 1 2 3:4 | 2:4 1 0:2 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  exact4: (x) => { const q = near(x); return { ms: write('0:4 1 2 1 | 0:8 1 2 1 0:4 0 | 1:4 2 3 2 | 1:8 2 3 2 1:4 1 | 3:8 2 1 0 1 2 3 2 | 3:4 2 1 0 | 0:8 1 2 3 2 1 0 1 | 2:4 1:8 2 1:4 0 | 0:8 0 1 1 2 2 1 1 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  exact5: (x) => { const q = near(x); return { ms: write('0:4 r:8 0 r 1 1:4 | r:8 0 r 1 r 2 r 1 | r 2 r 1 r 0 r 1 | 0:4. 1:8 2:4. 1:8 | 0:8 1:4 1 2 2:8 | r:16 0:8 0:16 r:16 1:8 1:16 r:16 2:8 2:16 r:16 1:8 1:16 | 0:1', q), maqam: x.maqam, tonic: q.t }; },

  maqam1: (x) => { const q = near(x), n = x.maqam.up[0][2] - 1, h = (L: string[]) => { const o: string[] = []; for (let i = 0; i < L.length; i += 2) o.push(L[i + 1] !== undefined ? L[i] + ':2 ' + L[i + 1] : L[i] + ':1'); return o.join(' | '); }; return { ms: write([h(run(0, n)), h(run(n, 0)), fill(run(0, n)), fill(run(n, 0)), ...(n < 3 ? ['0:4 1 2 1 | 0 2 1 2 | 0:1'] : [])].join(' | '), q), maqam: x.maqam, tonic: q.t }; },
  maqam2: (x) => { const q = near(x), g = q.g; return { ms: write([fill(run(0, g)), fill(run(g, 7)), fill(run(7, g, 'd')), fill(run(g, 0, 'd'))].join(' | ') + ' | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  maqam3: (x) => { const q = near(x); return { ms: write('0:4 1 2 3 | 4 5 6 7 | 7:1 | d7:4 d6 d5 d4 | d3 d2 d1 d0 | 0 2 1 3 | 2 4 3 5 | 4 6 7:2 | d7:4 d5 d6 d4 | d5 d3 d4 d2 | d3 d1 0:2', q), maqam: x.maqam, tonic: q.t }; },
  maqam5: (x) => { const q = near(x); return { ms: write('0:8 1 2 3 4 5 6 7 | d7 d6 d5 d4 d3 d2 d1 d0 | 0 1 2 1 1 2 3 2 | 2 3 4 3 3 4 5 4 | 4 5 6 5 5 6 7:4 | d7:8 d6 d5 d6 d6 d5 d4 d5 | d5 d4 d3 d4 d4 d3 d2 d3 | d3 d2 d1 d2 d2 d1 d0:4 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  maqam4: (x) => { const t = elsewhere(x.maqam, x.tonic || x.maqam.home, x); if (!t) return null; const q = near({ ...x, tonic: t }); return { ms: write('0:4 1 2 3 | 4 5 6 7 | d7 d6 d5 d4 | d3 d2 d1 d0 | 0:8 1 2 1 1 2 3 2 | 2 3 4 3 3 4 5 4 | 4 5 6 5 5 6 7:4 | d7:8 d6 d5 d4 d3 d2 d1 d0 | 0:1', q), maqam: x.maqam, tonic: q.t, note: 'القرار هنا ' + q.up[0].ar + '.' }; },

  steps1: (x) => { const q = near(x); return { ms: write('0:4 1 0 1 | 1 2 1 2 | 2 3 2 3 | 3 4 3 4 | 4 3 4 3 | 3 2 3 2 | 2 1 2 1 | 1:2 0:2', q), maqam: x.maqam, tonic: q.t }; },
  steps2: (x) => { const q = near(x); return { ms: write('0:4 2 1 3 | 2 4 3 5 | 4 6 5 7 | 7:1 | d7:4 d5 d6 d4 | d5 d3 d4 d2 | d3 d1 d2 d0 | 0:8 2 1 3 2 4 3 5 | 4 6 7:4 7:2 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  steps3: (x) => { const q = near(x); return { ms: write('0:4 3 1 4 | 2 5 3 6 | 4 7 7:2 | d7:4 d4 d6 d3 | d5 d2 d4 d1 | 0 4 0 4 | 1 5 1 5 | 2:8 6 3 7 4:4 0 | 0:8 3 1 4 2 5 3 6 | d7 d4 d6 d3 d5 d2 d4 d1 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  steps4: (x) => { const q = near(x); return { ms: write('0:8 1 2 3 1 2 3 4 | 2 3 4 5 3 4 5 6 | 4 5 6 7 7:2 | d7:8 d6 d5 d4 d6 d5 d4 d3 | d5 d4 d3 d2 d4 d3 d2 d1 | d3 d2 d1 d0 d0:2 | 0:16 1 2 3 1 2 3 4 2 3 4 5 3 4 5 6 | 4 5 6 7 d7:4 d7:16 d6 d5 d4 d6 d5 d4 d3 | d5 d4 d3 d2 d4 d3 d2 d1 0:2', q), maqam: x.maqam, tonic: q.t }; },
  steps5: (x) => { const q = near(x); return { ms: write('0:8 7 1 6 2 5 3 4 | 4 3 5 2 6 1 7 0 | 0 4 1 5 2 6 3 7 | d7 d3 d6 d2 d5 d1 d4 d0 | 0:16 7 0 7 1:8 6 2:16 5 2 5 3:8 4 | 0:16 4 1 5 2 6 3 7 d7 d3 d6 d2 d5 d1 d4 d0 | 0:8 7 7:4 0:2', q), maqam: x.maqam, tonic: q.t }; },

  rhythm2: (x) => { const q = near(x), r = rhythmById(x.rhythm || 'maqsum'); if (!r) return null; const four = r.meter[0] === 4 && r.meter[1] === 4; if (!four) { const n = r.meter[0], v = r.meter[1]; return { ms: Array.from({ length: 4 }, (_, k) => bar(Array.from({ length: n }, (_, i) => nt(shift(q.up[(i + k) % 3], 0), v)), r.meter)), meter: r.meter, maqam: x.maqam, tonic: q.t }; } return { ms: write('0:4 0 0 0 | 0 0 1 1 | 2 2 1 1 | 0 1 0 0 | 2 1 2 1 | 0:4 1 0:2', q), maqam: x.maqam, tonic: q.t }; },
  rhythm3: (x) => { const r = rhythmById(x.rhythm || 'maqsum'), o = strings(x); return r ? { ms: onHits(r, 4, (s) => (s === 'D' ? o.a : o.b)), meter: r.meter } : null; },
  rhythm4: (x) => { const r = rhythmById(x.rhythm || 'baladi'), o = strings(x), q = near(x); if (!r) return null; return { ms: [...onHits(r, 3, (s) => (s === 'D' ? o.a : o.b)), ...onHits(r, 2, (s, i) => (s === 'D' ? o.a : i % 2 ? o.b : shift(q.up[0], 0)))], meter: r.meter, maqam: x.maqam, tonic: q.t }; },
  rhythm5: (x) => { const r = rhythmById(x.rhythm || 'saidi'), q = near(x), W = [0, 1, 2, 3, 2, 1, 2, 3, 4, 3, 2, 1]; return r ? { ms: onHits(r, 5, (s, i) => shift(q.up[s === 'D' ? 0 : W[i % W.length] || 2], 0)), meter: r.meter, maqam: x.maqam, tonic: q.t } : null; },
  rhythm6: (x) => { const r = rhythmById(x.rhythm || 'samai_thaqil'), o = strings(x), q = near(x), W = [2, 1, 2, 3, 1, 0]; return r ? { ms: [...onHits(r, 3, (s) => (s === 'D' ? o.a : o.b)), ...onHits(r, 3, (s, i) => shift(q.up[s === 'D' ? 0 : W[i % W.length]], 0))], meter: r.meter, maqam: x.maqam, tonic: q.t } : null; },

  speed1: (x) => { const q = near(x); return { ms: write('0:4 1 2 1 | 0:8 1 2 1 0 1 2 1 | 1:4 2 3 2 | 1:8 2 3 2 1 2 3 2 | 3:4 2 1 0 | 3:8 2 1 0 1 2 1 0 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  speed2: (x) => { const q = near(x); return { ms: write('0:8 1 2 3 3 2 1 0 | 0 1 2 3 3 2 1 0 | 1 2 3 4 4 3 2 1 | 1 2 3 4 4 3 2 1 | 0 2 1 3 2 4 3 1 | 0 1 2 3 4 3 2 1 | 0 1 2 1 0 1 2 1 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  speed3: (x) => { const q = near(x); return { ms: write('0:16 1 2 3 3:4 3:16 2 1 0 0:4 | 1:16 2 3 4 4:4 4:16 3 2 1 1:4 | 0:16 1 2 1 0:4 1:16 2 3 2 1:4 | 2:16 3 4 3 2:4 0:16 1 2 3 3:4 | 0:16 1 2 3 3 2 1 0 0:2 | 1:16 2 3 4 4 3 2 1 0:2', q), maqam: x.maqam, tonic: q.t }; },
  speed4: (x) => { const q = near(x); return { ms: write('0:16 1 2 3 4 5 6 7 d7 d6 d5 d4 d3 d2 d1 d0 | 0 1 2 3 4 5 6 7 d7 d6 d5 d4 d3 d2 d1 d0 | 0 1 2 3 1 2 3 4 2 3 4 5 3 4 5 6 | d7 d6 d5 d4 d6 d5 d4 d3 d5 d4 d3 d2 d4 d3 d2 d1 | 0 1 2 3 4 5 6 7 d7 d6 d5 d4 d3 d2 d1 d0 | 0:1', q), maqam: x.maqam, tonic: q.t }; },
  speed5: (x) => { const q = near(x); return { ms: write('0:16 1 2 1 0 1 2 1 0 1 2 3 2 1 0 1 | 1 2 3 2 1 2 3 2 1 2 3 4 3 2 1 2 | 2 3 4 3 2 3 4 3 2 3 4 5 4 3 2 3 | 0 1 2 3 4 5 6 7 d7 d6 d5 d4 d3 d2 d1 d0 | 0 2 1 3 2 4 3 5 4 6 5 7 d7 d5 d6 d4 | d5 d3 d4 d2 d3 d1 d2 d0 0 1 2 3 2 1 0 1 | 0 1 2 3 1 2 3 4 2 3 4 5 3 4 5 6 | d7 d6 d5 d4 d3 d2 d1 d0 0:2', q), maqam: x.maqam, tonic: q.t }; },

  phrase1: (x) => { const q = near(x), g = q.g, a = opensOf(x.maqam)[0]; return { ms: write(a === 'high' ? `7:4 6 7:8 6 5:4 | 4 5 ${g}:2 | ${g}:4 ${g - 1} ${g}:8 ${g - 1} ${Math.max(1, g - 2)}:4 | 1 0 0:2` : a === 'mid' ? `${g}:4 ${g} ${g + 1}:8 ${g} ${g - 1}:4 | ${g - 1} ${g} ${g}:2 | ${g}:4 ${g - 1} ${Math.max(1, g - 2)}:8 ${g - 1} ${Math.max(1, g - 2)}:4 | 1 0 0:2` : `0:4 1 2:8 1 2:4 | ${g - 1} ${g} ${g}:2 | ${g}:4 ${g - 1} ${Math.max(1, g - 2)}:8 ${g - 1} ${Math.max(1, g - 2)}:4 | 1 0 0:2`, q), maqam: x.maqam, tonic: q.t }; },
  phrase2: (x) => { const q = near(x); return { ms: write('0:4. 1:8 2 1 2:4 | 1:4. 2:8 3 2 3:4 | 2:4. 3:8 4 3 4:4 | 4:8 3 2 3 2:2 | d4:4. d3:8 d2 d3 d2:4 | d3:4. d2:8 d1 d2 d1:4 | 1:8 2 1 0 0:2', q), maqam: x.maqam, tonic: q.t }; },
  phrase3: (x) => { const q = near(x), g = q.g; return { ms: write(`d7:4 d6 d5:8 d6 d5 d4 | d5:4 d4:8 d3 d4:2 | ${g}:4. ${g + 1}:8 ${g} ${g - 1} ${g}:4 | d${g}:8 d${g - 1} d${Math.max(1, g - 2)} d${g - 1} d${Math.max(1, g - 2)}:4 d1 | 2:8 1 0 1 2 1 0:4 | -1:8 0 1 2 1 0 -1 0 | 0:1`, q), maqam: x.maqam, tonic: q.t }; },
  phrase4: (x) => { const q = near(x), g = q.g; return { ms: write(`0:8 1 2:4 1:8 2 ${g - 1}:4 | ${g}:4. ${g - 1}:8 ${g}:2 | ${g}:8 ${g + 1} ${g} ${g - 1} ${g} ${g + 1} 6:4 | 7:4. 6:8 7:2 | d7:8 d6 d5 d6 d5 d4 d5:4 | d4:8 d5 d4 d3 d4:4 d3:8 d2 | d3 d2 d1 d2 d1 d0 d1:4 | 2:16 1 0 1 2:8 1 0:2`, q), maqam: x.maqam, tonic: q.t }; },
  phrase5: (x) => { const q = near(x), g = q.g, M: Meter = [10, 8]; return { ms: write(`0:4. 1:4 2:8 1 2:4 ${g - 1}:8 | ${g}:4. ${g}:8 ${g - 1} ${g}:4 ${g}:4. | ${g}:8 ${g + 1} ${g} ${g - 1}:4 ${g}:8 ${g - 1} ${Math.max(1, g - 2)}:4 1:8 | 2:4. 1:8 2 1:4 0:4. | d7:4. d6:8 d5 d6:16 d5 d4 d5 d6:4 d5:8 | d5:16 d4 d3:8 d4 d4:16 d3 d2 d3 d4:8 d3:16 d2 d1:8 d2 d1 | 2:16 1 0:8 1 2:16 3 2 1 1:8 0 0:4.`, q, M), meter: M, maqam: x.maqam, tonic: q.t }; },

  modulate1: (x) => {
    const F = formsOf(x.maqam), q = near(x), g = q.g; if (F.length < 2) return null; const other = F[1], A = degreesOn(withForm(x.maqam, F[0]), 'up', q.t), B = degreesOn(withForm(x.maqam, other), 'up', q.t); if (!A.every((d) => d.ok) || !B.every((d) => d.ok)) return null; const V = { up: A, down: A, x: { x: B } };
    return { ms: write([fill(run(0, g)), fill(run(g, 7)), fill(run(7, g)), fill(run(g, 7, 'x')), fill(run(7, g, 'x')), fill(run(g, 0))].join(' | ') + ' | 0:1', V), maqam: x.maqam, tonic: q.t, note: 'الفرع أولاً ' + F[0].ar + '، ثم ' + other.ar + '.' };
  },
  modulate2: (x) => turn(x, 0, (g, h) => [fill(run(0, g)), fill(run(g, 0)), fill(run(0, h, 'x')), fill(run(h, 0, 'x')), fill(run(0, g)), fill(run(g, 0))]),
  modulate3: (x) => turn(x, 0, () => ['0:4 1 2 3 | 4 5 6 7', 'd7 d6 d5 d4 | d3 d2 d1 d0', 'x0 x1 x2 x3 | x4 x5 x6 x7', 'y7 y6 y5 y4 | y3 y2 y1 y0', '0:8 1 2 3 4 5 6 7 | d7 d6 d5 d4 d3 d2 d1 d0', '0:1']),
  modulate4: (x) => turn(x, 1, () => ['0:4 1 2 3 | 4 5 6 7', 'd7:8 d6 d5 d4 d3 d2 d1 d0', 'x0:4 x1 x2 x3 | x4 x5 x6 x7', 'y7:8 y6 y5 y4 y3 y2 y1 y0', '0:8 1 2 3 4 5 6 7 | d7 d6 d5 d4 d3 d2 d1 d0', '0:1']),
  modulate5: (x) => { const q = near(x), T = turnsOf(x.maqam, q.t, x); if (T.length < 2) return null; const [a, b] = T, V = { up: q.up, down: q.down, x: { x: degreesOn(a.to, 'up', a.on), y: degreesOn(a.to, 'down', a.on), v: degreesOn(b.to, 'up', b.on), w: degreesOn(b.to, 'down', b.on) } }; return { ms: write('0:8 1 2 3 4 3 2 1 | 0 1 2 3 4 5 6 7 | x0 x1 x2 x3 x4 x3 x2 x1 | y7 y6 y5 y4 y3 y2 y1 y0 | v0 v1 v2 v3 v4 v3 v2 v1 | w7 w6 w5 w4 w3 w2 w1 w0 | d7 d6 d5 d4 d3 d2 d1 d0 | 0 1 2 1 0:2', V), maqam: x.maqam, tonic: q.t, note: 'من ' + x.maqam.ar + ' إلى ' + a.to.ar + '، ثم إلى ' + b.to.ar + '، ثم العودة.' }; },
};
function turn(x: Here, k: number, L: (g: number, h: number) => string[]): Raw | null { const q = near(x), T = turnsOf(x.maqam, q.t, x)[k]; if (!T) return null; const V = { up: q.up, down: q.down, x: { x: degreesOn(T.to, 'up', T.on), y: degreesOn(T.to, 'down', T.on) } }; return { ms: write(L(q.g, T.to.ghammaz - 1).join(' | '), V), maqam: x.maqam, tonic: q.t, note: 'من ' + x.maqam.ar + ' إلى ' + T.to.ar + (T.to.ar.includes('على') ? '' : ' على ' + V.x.x[0].ar) + '، ثم العودة.' }; }

/** A piece of the library for the last field. */
export interface Own { id: string; title: string; piece: Piece; maqam?: string | null }
/** The phrases of the library from the easiest to the hardest, each with the piece it comes from. */
export function phrasesFrom(L: Own[], x: Pick<Here, 'courses' | 'a4'>): { o: Own; from: number; to: number; hard: number }[] {
  return L.flatMap((o) => phrases(o.piece).filter((p) => o.piece.measures.slice(p.from, p.to + 1).some((m) => m.notes.some((n) => n.kind === 'n'))).map((p) => { let hard = 0; try { hard = pointsOf(parse(excerpt(o.piece, p.from, p.to)).piece, x.courses, x.a4); } catch { /* a bar that cannot stand alone */ } return { o, from: p.from, to: p.to, hard }; })).filter((p) => p.hard > 0).sort((a, b) => a.hard - b.hard || a.from - b.from);
}
const inRange = (o: Own, a: number, b: number): [number, number] => [Math.max(0, a), Math.min(o.piece.measures.length - 1, b)];
/** Which bars of which piece a unit of the last field takes. */
export function musicOf(u: Unit, L: Own[], x: Pick<Here, 'courses' | 'a4'>): { o: Own; from: number; to: number; rate: [number, number] } | null {
  const P = phrasesFrom(L, x); if (!P.length) return null; const next = (p: (typeof P)[number]) => { const q = P.find((y) => y.o.id === p.o.id && y.from === p.to + 1); return q ? [p.from, q.to] : inRange(p.o, p.from, p.to + 2); }, e = P[0], h = P[P.length - 1];
  if (u.lvl === 1) return { o: e.o, from: e.from, to: e.to, rate: [0.6, 0.85] }; if (u.lvl === 2) { const [a, b] = next(e); return { o: e.o, from: a, to: b, rate: [0.65, 0.85] }; } if (u.lvl === 3) { const [a, b] = next(e); return { o: e.o, from: a, to: b, rate: [0.8, 1] }; } if (u.lvl === 4) return { o: h.o, from: h.from, to: h.to, rate: [0.55, 0.9] }; const mid = Math.round((h.from + h.to) / 2), [a, b] = inRange(h.o, mid - 3, mid + 4); return { o: h.o, from: a, to: b, rate: [0.7, 1] };
}

/* ---------- a unit as an exercise ---------- */
const KIND: Record<FieldId, DrillKind> = { ear: 'pitch', pick: 'pick', exact: 'pulse', maqam: 'maqam', steps: 'move', rhythm: 'pulse', speed: 'finger', phrase: 'loop', modulate: 'maqam', music: 'loop' };
const GOAL_AR: Record<string, string> = { timing: 'التوقيت', pitch: 'دقة الطبقة', hold: 'مدة النغمة', steady: 'ثبات السرعة', score: 'النتيجة كلها', done: 'اكتمال العزف', notes: 'إصابة النغمات', moves: 'الانتقال بين النغمات', clean: 'النظافة والوضوح', pick: 'التحكم في الريشة', alt: 'تناوب الريشة', fingers: 'سرعة الأصابع', voice: 'القوة والخفوت' };
const METRICS = ['timing', 'pitch', 'hold', 'done', 'steady', 'score', 'near', 'place', 'accent'];
const SAID: Record<string, (v: number) => string> = { near: (v) => v + '% من الضربات في حدود 40 جزءاً من الألف من وقتها', place: (v) => v + '% من النغمات على أقل من 25 سنتاً من موضعها', accent: (v) => 'أول المازورة أقوى من غيره بـ ' + v + ' ديسيبل' };
const goalFor = ([m, min]: [Goal['metric'] | CritId, number]): Goal => (SAID[m] ? { metric: m as Goal['metric'], min, ar: SAID[m](min) } : METRICS.includes(m) ? { metric: m as Goal['metric'], min, ar: GOAL_AR[m] + ' ' + min + ' من 100' } : { metric: 'crit', crit: m as CritId, min, ar: (GOAL_AR[m] || m) + ' ' + min + ' من 100' });
/** The name of a unit's exercise: the same unit in the same maqam on the same tonic is the same exercise, so its tries stay together. */
export const drillId = (u: Unit, x: Pick<Here, 'maqam' | 'tonic' | 'rhythm'>, pid?: string | null, bars?: number[]): string => 'c-' + u.id + (u.field === 'music' ? '-' + pid + '-' + bars?.[0] + '-' + bars?.[bars.length - 1] : (fieldOf(u.field).inMaqam ? '-' + x.maqam.id + '-' + tonicKey(x.tonic || x.maqam.home) : '') + (x.rhythm && x.rhythm !== u.rhythm ? '-' + x.rhythm : ''));
/** Writes a unit as an exercise. Null when it cannot be built here: a maqam without a second branch, a library without pieces. */
export function drillOf(u: Unit, x: Here, own: Own[] = [], now = Date.now()): Drill | null {
  if (!u.goal) return null; const g = goalFor(u.goal), last = u.lvl === 5; let r: Raw | null = null, text = '', start = u.bpm?.[0] || 60, target = u.bpm?.[1] || 80, title = u.ar, pid: string | null = null, bars: number[] = [], drone: number | undefined, why = u.aim + '.';
  if (u.field === 'music') { const q = musicOf(u, own, x); if (!q) return null; const b = q.o.piece.bpm, r5 = (v: number) => Math.max(30, Math.round(v / 5) * 5); start = r5(b * q.rate[0]); target = Math.max(start + 5, r5(b * q.rate[1])); text = excerpt(q.o.piece, q.from, q.to, q.o.title, start); pid = q.o.id; bars = Array.from({ length: q.to - q.from + 1 }, (_, i) => q.from + i); title = u.ar + ': ' + q.o.title; why += ' المازورات ' + (q.from + 1) + ' إلى ' + (q.to + 1) + ' من «' + q.o.title + '».'; }
  else {
    const mk = MAKE[u.id]; if (!mk) return null; const at = x.rhythm || u.rhythm; r = mk(at ? { ...x, rhythm: at } : x); if (!r) return null; const meter = r.meter || F4, D = r.tonic && r.maqam ? degreesOn(r.maqam, 'up', r.tonic) : [], key: Record<string, Acc> = {}; D.slice(0, 7).forEach((d) => { if (d.acc) key[d.step] = d.acc; }); r.ms[r.ms.length - 1].fin = true;
    text = toText({ title: u.ar + (r.maqam && fieldOf(u.field).inMaqam ? '، ' + r.maqam.ar + ' على ' + D[0].ar : ''), ...(r.maqam ? { maqam: r.maqam.ar } : {}), meter, key, bpm: start, measures: r.ms, transpose: pitchSettings.transpose }); if (r.maqam && fieldOf(u.field).inMaqam) title += '، ' + r.maqam.ar + ' على ' + D[0].ar; if (r.note) why += ' ' + r.note; if (r.tonic && ['maqam', 'modulate'].includes(u.field)) drone = heard(r.tonic);
  }
  return { id: drillId(u, x, pid, bars), ts: now, kind: KIND[u.field], from: 'course', unit: u.id, needs: last ? 2 : 1, ...(fieldOf(u.field).inMaqam ? { maqam: x.maqam.id } : {}), ...(u.rhythm || x.rhythm ? { rhythm: x.rhythm || u.rhythm } : {}), title, why, how: u.how, text, pid, aid: null, bars, start, target, step: 4, bpm: start, reps: 4, drone, goal: g, beside: u.beside || 'beat', hands: u.hands, status: 'new', tries: [] };
}
/** The parts of the first test, each a little harder than the one before: whoever stops in the middle is judged by what he played. */
export const START: { ar: string; bars: [number, number] }[] = [{ ar: 'ضربات متساوية على وترين', bars: [0, 1] }, { ar: 'السلّم صعوداً وهبوطاً', bars: [2, 5] }, { ar: 'قفزات قصيرة', bars: [6, 7] }, { ar: 'كروش بين الأوتار', bars: [8, 9] }, { ar: 'دوبل كروش، ثم نغمة طويلة', bars: [10, 12] }];
export const START_BPM = 66;
/** The sheet of the first test, on the player's own strings and in the maqam of his exercises. */
export function startText(x: Here): string {
  const q = near(x), V = { up: q.up, down: q.down, o: strings(x) }, ms = write('a:4 a a a | b b b b | 0 1 2 3 | 4 5 6 7 | d7 d6 d5 d4 | d3 d2 d1 d0 | 0 2 1 3 | 2 4 3 0 | 0:8 1 2 3 4 3 2 1 | a b a b a b a:4 | 0:16 1 2 3 4 3 2 1 0:4 0 | 0:16 1 2 3 4 5 6 7 d7 d6 d5 d4 d3 d2 d1 d0 | 0:1', V), key: Record<string, Acc> = {}; q.up.slice(0, 7).forEach((d) => { if (d.acc) key[d.step] = d.acc; }); ms[ms.length - 1].fin = true;
  return toText({ title: 'اختبار البداية', maqam: x.maqam.ar, meter: F4, key, bpm: START_BPM, measures: ms, transpose: pitchSettings.transpose });
}
/** How hard a unit is on these strings, 0 to 100, at the tempo it aims at. */
export function hardnessOf(d: Drill, x: Pick<Here, 'courses' | 'a4'>): number { const p = parse(d.text).piece; return pointsOf({ ...p, bpm: d.target }, x.courses, x.a4); }
export const toneOf = (n: { step: Step; acc: Acc; oct: number }) => centsToHz(heard(n));
