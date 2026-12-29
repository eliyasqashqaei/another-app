# English Learning — دورهٔ آموزش انگلیسی

اپ آموزشی انگلیسی با رابط فارسی (RTL) و محتوای انگلیسی (LTR). **آزمون ندارد**؛ فقط درس.

## محتوا

- ۵ سطح: A1، A2، B1، B2، C1
- هر سطح ۱۵ درس، هر درس ۲۰ واژه → ۷۵ درس و ۱۵۰۰ واژه
- هر درس سه بخش دارد:
  1. **واژگان** — واژه، معنی فارسی، جملهٔ نمونه + ترجمه، مترادف و متضاد با معنی، دکمهٔ تلفظ
  2. **مکالمه** — دیالوگ دونفره یا چندنفره با نام گویندگان، ترجمه و دکمهٔ تلفظ هر خط
  3. **گرامر** — توضیح کامل + مثال‌های یک‌نفره، دوم‌شخص و جمع برای روشن شدن جای فاعل و ساختار جمله

محتوا در `data-pack/` داخل همین مخزن است. این پوشه شش فایل `part1.b64` تا `part6.b64` دارد که تکه‌های Base64 از یک بستهٔ Brotli هستند. اسکریپت `scripts/unpack-data.mjs` آن‌ها را به هم می‌چسباند، sha256 را بررسی می‌کند و `src/data/courses.json` را می‌سازد. build خودکار این کار را انجام می‌دهد (`prebuild`)، پس اینترنت لازم نیست.

## اجرا

```bash
npm install
npm run dev     # http://localhost:3001
npm run build   # خروجی در dist/
```

## ذخیره‌سازی

پیشرفت، XP، کارت‌های مرور و تنظیمات در `localStorage` با کلید `english-learning:v1` ذخیره می‌شوند. بدون ثبت‌نام و بدون سرور.

## ساختار

```
data-pack/    بستهٔ فشردهٔ محتوا (منبع اصلی درس‌ها)
scripts/      unpack-data.mjs — ساخت courses.json از بسته
src/data/     curriculum.ts (خواندن داده)، vocab.ts (جست‌وجوی واژه)، stories.ts
src/lib/      store.tsx (وضعیت + localStorage)، speech.ts (تلفظ)
src/pages/    LearningPath، LessonRunner، Reader، Vocabulary، SettingsPage
```

## تلفظ

تلفظ روی اندروید با `@capacitor-community/text-to-speech` و در مرورگر با Web Speech API انجام می‌شود.

## اندروید

ورک‌فلو `‎.github/workflows/build-apk.yml` با هر push روی `main` (تغییر در `english-learning/**`) یا با اجرای دستی، وابستگی‌ها را نصب می‌کند، اپ را build می‌کند، پوشهٔ `android` را با Capacitor می‌سازد و `app-debug.apk` را به ریلیز `v1.0.0` با نام `english-learning-v1.0.0.apk` پیوست می‌کند.
