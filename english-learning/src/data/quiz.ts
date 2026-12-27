import type { PlacementQuestion, QuizQuestion } from '../types';

export const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  {
    id: 'p1', category: 'grammar', level: 'A1', weight: 1,
    q: 'She ___ a doctor.',
    options: ['is', 'are', 'am', 'be'], answer: 0,
    explain: 'با she از is استفاده می‌کنیم.',
  },
  {
    id: 'p2', category: 'vocabulary', level: 'A1', weight: 1,
    q: 'Which word means “آب‌وهوا”?',
    options: ['weather', 'neighbor', 'journey', 'discount'], answer: 0,
    explain: 'weather = آب‌وهوا.',
  },
  {
    id: 'p3', category: 'grammar', level: 'A1', weight: 1,
    q: '___ you like coffee?',
    options: ['Do', 'Does', 'Are', 'Is'], answer: 0,
    explain: 'با you از Do برای سؤال استفاده می‌کنیم.',
  },
  {
    id: 'p4', category: 'grammar', level: 'A2', weight: 2,
    q: 'I ___ to the park yesterday.',
    options: ['go', 'went', 'gone', 'going'], answer: 1,
    explain: 'گذشتهٔ go می‌شود went.',
  },
  {
    id: 'p5', category: 'vocabulary', level: 'A2', weight: 2,
    q: 'Choose the correct word: “Can I ___ your pen?”',
    options: ['borrow', 'lend', 'arrive', 'improve'], answer: 0,
    explain: 'borrow = قرض گرفتن؛ lend = قرض دادن.',
  },
  {
    id: 'p6', category: 'grammar', level: 'A2', weight: 2,
    q: 'There ___ some milk in the fridge.',
    options: ['is', 'are', 'have', 'were'], answer: 0,
    explain: 'milk غیرقابل‌شمارش است: there is.',
  },
  {
    id: 'p7', category: 'grammar', level: 'B1', weight: 3,
    q: 'I ___ in this city since 2018.',
    options: ['live', 'lived', 'have lived', 'am living'], answer: 2,
    explain: 'since + حال کامل: have lived.',
  },
  {
    id: 'p8', category: 'grammar', level: 'B1', weight: 3,
    q: 'She speaks English ___ than her brother.',
    options: ['good', 'well', 'better', 'best'], answer: 2,
    explain: 'صفت مقایسه‌ای well می‌شود better.',
  },
  {
    id: 'p9', category: 'vocabulary', level: 'B1', weight: 3,
    q: '“reliable” means:',
    options: ['قابل اعتماد', 'کنجکاو', 'کارآمد', 'بلندپرواز'], answer: 0,
    explain: 'reliable = قابل اعتماد.',
  },
  {
    id: 'p10', category: 'reading', level: 'B1', weight: 3,
    q: '“Ali missed the bus, so he was late for work.” Why was Ali late?',
    options: ['He missed the bus.', 'He woke up early.', 'He walked to work.', 'The bus was early.'], answer: 0,
    explain: 'so نشان می‌دهد از دست دادن اتوبوس دلیل تأخیر است.',
  },
  {
    id: 'p11', category: 'grammar', level: 'B2', weight: 4,
    q: 'If I ___ more time, I would learn guitar.',
    options: ['have', 'had', 'will have', 'am having'], answer: 1,
    explain: 'شرطی نوع دوم: If + گذشتهٔ ساده، would + فعل ساده.',
  },
  {
    id: 'p12', category: 'vocabulary', level: 'B2', weight: 4,
    q: '“negotiate” means:',
    options: ['مذاکره کردن', 'تردید کردن', 'راضی کردن', 'دست یافتن'], answer: 0,
    explain: 'negotiate = مذاکره کردن.',
  },
  {
    id: 'p13', category: 'grammar', level: 'B2', weight: 4,
    q: 'The report ___ by the manager yesterday.',
    options: ['wrote', 'was written', 'has written', 'is writing'], answer: 1,
    explain: 'مجهول گذشته: was + قسمت سوم فعل.',
  },
  {
    id: 'p14', category: 'grammar', level: 'C1', weight: 5,
    q: 'Hardly ___ the room when the phone rang.',
    options: ['he had entered', 'had he entered', 'he entered', 'did he entered'], answer: 1,
    explain: 'وارونگی بعد از Hardly: had he entered.',
  },
  {
    id: 'p15', category: 'vocabulary', level: 'C1', weight: 5,
    q: '“thorough” is closest in meaning to:',
    options: ['complete and careful', 'quick and careless', 'rare and strange', 'loud and angry'], answer: 0,
    explain: 'thorough = کامل و دقیق.',
  },
];

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1', category: 'grammar', level: 'A1',
    q: 'They ___ from Canada.',
    options: ['is', 'are', 'am', 'be'], answer: 1,
    explain: 'با they از are استفاده می‌کنیم.',
  },
  {
    id: 'q2', category: 'grammar', level: 'A2',
    q: 'We ___ dinner when he called.',
    options: ['had', 'were having', 'have', 'are have'], answer: 1,
    explain: 'گذشتهٔ استمراری برای عملی که در جریان بود.',
  },
  {
    id: 'q3', category: 'vocabulary', level: 'A2',
    q: '“discount” means:',
    options: ['تخفیف', 'رسید', 'قیمت', 'پول نقد'], answer: 0,
    explain: 'discount = تخفیف.',
  },
  {
    id: 'q4', category: 'vocabulary', level: 'B1',
    q: 'Choose the word that means “فرصت”:',
    options: ['opportunity', 'schedule', 'decision', 'insight'], answer: 0,
    explain: 'opportunity = فرصت.',
  },
  {
    id: 'q5', category: 'grammar', level: 'B1',
    q: 'He asked me where I ___.',
    options: ['live', 'lived', 'living', 'lives'], answer: 1,
    explain: 'در نقل قول غیرمستقیم، زمان یک قدم به گذشته می‌رود.',
  },
  {
    id: 'q6', category: 'reading', level: 'B1',
    q: '“The museum is free on Fridays, but you must book online.” What is required?',
    options: ['Online booking', 'A payment', 'A guide', 'A membership card'], answer: 0,
    explain: 'متن می‌گوید باید آنلاین رزرو کنی.',
  },
  {
    id: 'q7', category: 'listening', level: 'A2',
    q: 'به این جمله گوش کن: “I’d like two tickets, please.” گوینده چه می‌خواهد؟',
    options: ['دو بلیت', 'دو کیف', 'یک صندلی', 'دو بلیت بازگشت'], answer: 0,
    explain: 'two tickets = دو بلیت.',
  },
  {
    id: 'q8', category: 'grammar', level: 'B2',
    q: 'By the time we arrived, the film ___.',
    options: ['started', 'had started', 'has started', 'was starting'], answer: 1,
    explain: 'گذشتهٔ کامل برای عملی که قبل از عمل دیگر تمام شده بود.',
  },
  {
    id: 'q9', category: 'vocabulary', level: 'B2',
    q: '“efficient” means:',
    options: ['کارآمد', 'ظریف', 'ناگزیر', 'بی‌میل'], answer: 0,
    explain: 'efficient = کارآمد.',
  },
  {
    id: 'q10', category: 'grammar', level: 'C1',
    q: 'Not only ___ expensive, but it was also ugly.',
    options: ['it was', 'was it', 'it is', 'did it'], answer: 1,
    explain: 'وارونگی بعد از Not only: was it.',
  },
  {
    id: 'q11', category: 'vocabulary', level: 'C1',
    q: '“reluctant” means:',
    options: ['بی‌میل', 'مقاوم', 'منسجم', 'شکوفا'], answer: 0,
    explain: 'reluctant = بی‌میل.',
  },
  {
    id: 'q12', category: 'reading', level: 'B2',
    q: '“Sales rose sharply, yet profits fell.” What happened?',
    options: ['فروش بالا رفت اما سود کم شد', 'فروش و سود هر دو کم شد', 'فروش کم شد و سود بالا رفت', 'فقط سود بالا رفت'], answer: 0,
    explain: 'yet تضاد را نشان می‌دهد.',
  },
  {
    id: 'q13', category: 'listening', level: 'B1',
    q: 'جمله را گوش کن: “The meeting has been moved to Thursday.” جلسه چه زمانی است؟',
    options: ['پنجشنبه', 'سه‌شنبه', 'امروز', 'لغو شده'], answer: 0,
    explain: 'moved to Thursday = به پنجشنبه منتقل شد.',
  },
  {
    id: 'q14', category: 'grammar', level: 'A2',
    q: 'Choose the correct question:',
    options: ['Where you are from?', 'Where are you from?', 'Where from you are?', 'Where do you from?'], answer: 1,
    explain: 'ترتیب سؤال: کلمهٔ پرسشی + فعل + فاعل.',
  },
  {
    id: 'q15', category: 'vocabulary', level: 'B1',
    q: '“improve” means:',
    options: ['بهتر کردن', 'رسیدن', 'قرض گرفتن', 'خرید کردن'], answer: 0,
    explain: 'improve = بهتر کردن، پیشرفت دادن.',
  },
];

export const QUIZ_CATEGORIES: { id: QuizQuestion['category']; label: string }[] = [
  { id: 'grammar', label: 'گرامر' },
  { id: 'vocabulary', label: 'واژگان' },
  { id: 'reading', label: 'درک مطلب' },
  { id: 'listening', label: 'شنیدار' },
];

export function estimateLevel(correctWeighted: number, maxWeight: number): 'A1' | 'A2' | 'B1' | 'B2' | 'C1' {
  const pct = maxWeight ? correctWeighted / maxWeight : 0;
  if (pct < 0.25) return 'A1';
  if (pct < 0.45) return 'A2';
  if (pct < 0.65) return 'B1';
  if (pct < 0.82) return 'B2';
  return 'C1';
}
