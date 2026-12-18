# Rabe3 Football

منصة إدارة كرة القدم: فرق، لاعبين، بطولات بأنظمتها، مباريات وأحداث، ترتيب وإحصائيات تتحسب أوتوماتيك من النتائج.

- `web/` — تطبيق الويب (React + Vite + TypeScript) عربي RTL بوضع ليلي/نهاري، بينشر على GitHub Pages.
- `db/` — سكيما قاعدة البيانات (Postgres / Supabase): الجداول، الصلاحيات (RLS)، ودوال توليد الجدول والترتيب والإحصائيات.
- `android/` — (لاحقاً) غلاف Capacitor لبناء APK.

## قاعدة البيانات

Supabase — المشروع `rabe3-football`. الملفات في `db/` بتتطبق بالترتيب: 001_schema، 002_fixtures، 003_views، 004_auth_guard.

## التشغيل محلياً

```bash
cd web && npm install && npm run dev
```
