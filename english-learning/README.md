# English Learning

پلتفرم واکنش‌گرا برای یادگیری انگلیسی با رابط فارسی (RTL) و محتوای انگلیسی (LTR).

- **بدون ثبت‌نام، لاگین، احراز هویت یا پرداخت.** اپ مستقیم وارد داشبورد می‌شود.
- همهٔ پیشرفت، XP، کارت‌های لاینر، نتیجهٔ تعیین سطح و نشانک‌ها در `localStorage` همین مرورگر ذخیره می‌شوند.
- دکمهٔ **پشتیبان‌گیری JSON** و **بازیابی** در داشبورد و تنظیمات.

## بخش‌ها

1. **مسیر آموزشی** — نقشهٔ CEFR (A1 تا C1)، ۵ واحد و ۱۰ درس با حالت قفل/باز و کلید «باز کردن همهٔ درس‌ها». اجرای درس با چهار نوع مرحله: چندگزینه‌ای، جای‌گذاری، مرتب‌سازی جمله و دیکتهٔ صوتی. شامل Combo و خلاصهٔ XP.
2. **تمرین و سنجش** — آزمون تعیین سطح ۱۵ سوالی با تخمین سطح، و کوییز تمرینی ۵ سوالی با فیلتر دسته (گرامر، واژگان، درک مطلب، شنیدار) و درصد دقت.
3. **داستان‌ها** — ۴ داستان سطح‌بندی‌شده. کلیک روی هر کلمه: IPA، معنی فارسی، نقش دستوری، تلفظ (Web Speech API) و افزودن به لاینر.
4. **جعبهٔ لاینر و واژه‌نامه** — ۵ جعبه با بازه‌های ۱، ۲، ۴، ۷ و ۱۵ روز، صف مرور، ارزیابی دوباره/سخت/خوب/عالی، واژه‌نامهٔ جستجوپذیر با ۳۲ واژه و کارت‌های شخصی.
5. **دستیار هوشمند** — پرامپت‌های آمادهٔ فارسی و پاسخ‌های آفلاین قانون‌مند. کلید API (OpenAI-compatible) اختیاری است.

## اجرا

```bash
npm install
npm run dev     # http://localhost:3001
npm run build   # خروجی در dist/
npm run preview
```

## ساختار

```
src/
  data/       lessons.ts، stories.ts، vocab.ts، quiz.ts  (داده‌های نمونه)
  lib/        store.tsx (state + localStorage)، storage.ts، backup.ts
  pages/      LearningPath، LessonRunner، Practice، Reader، Vocabulary، Tutor، SettingsPage
  App.tsx     ناوبری (سایدبار دسکتاپ، نوار پایین موبایل)
  styles.css  تم روشن/تیره، RTL، فونت Vazirmatn
```

## ذخیره‌سازی

کلید `english-learning:v1` در `localStorage`. فرمت پشتیبان:

```json
{ "app": "english-learning", "version": 1, "exportedAt": "…", "state": { "xp": 0, "level": "A1", "cards": {}, "settings": {} } }
```

## اندروید

APK با گیت‌هاب اکشن ساخته می‌شود. ورک‌فلو `.github/workflows/build-apk.yml` این کارها را انجام می‌دهد:

1. وابستگی‌ها را نصب و اپ وب را build می‌کند.
2. با Capacitor پوشهٔ `android` را می‌سازد (`capacitor.config.ts`).
3. با Gradle فایل `app-debug.apk` را می‌سازد.
4. APK را با نام `english-learning-v1.0.0.apk` به ریلیز `v1.0.0` پیوست می‌کند.

### ساخت محلی

```bash
npm install
npx cap add android
cd android && ./gradlew assembleDebug
# خروجی: android/app/build/outputs/apk/debug/app-debug.apk
```
