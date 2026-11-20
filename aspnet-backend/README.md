# راهنمای کامل استقرار روی Windows Server + IIS + Microsoft SQL Server

این پروژه به‌صورت کامل برای اجرا روی **Windows Server + IIS** با بک‌اند **ASP.NET Core 8 Web API**، دیتابیس **Microsoft SQL Server** و فرانت‌اند یکپارچه **React + Vite + PWA** (میزبانی تک‌سایتی داخل `wwwroot`) آماده شده است — بدون هیچ وابستگی به Firebase یا سرویس‌های Google Auth.

---

## ۱. پیش‌نیازهای سرور ویندوز
1. **ASP.NET Core 8.0 Hosting Bundle** (برای اجرای برنامه روی IIS — شامل Runtime و ماژول `AspNetCoreModuleV2`)
2. **Microsoft SQL Server 2019 / 2022 / Express** همراه با **SQL Server Management Studio (SSMS)**
3. **Node.js 20 LTS** (فقط روی سیستم بیلد برای تولید خروجی فرانت‌اند)
4. **IIS (Internet Information Services)** فعال روی Windows Server

---

## ۲. ساخت دیتابیس و وارد کردن تمام ۴٬۵۲۰ واژه در SQL Server

### الف) ایجاد دیتابیس و جداول
1. برنامه **SQL Server Management Studio (SSMS)** را باز کرده و به سرور محلی متصل شوید.
2. فایل زیر را در SSMS باز کرده و کلید **Execute (F5)** را بزنید:
   - `aspnet-backend/Database/SqlServerInit.sql`
   این اسکریپت دیتابیس `LegalTerminologyDb` را با Collation فارسی (`Persian_100_CI_AI`)، تمام جداول (کاربران، اشتراک‌ها، درخواست‌های ارتقا، واژگان نشان‌شده، تحلیل‌ها، لوایح، واژه‌نامه جامع، کلیدهای رمزنگاری‌شده هوش مصنوعی، مسیریابی ابزارها، کدهای تخفیف و سیستم دعوت دوستان) و داده‌های پایه (`WELCOME20` و ۵ پلن اشتراک) می‌سازد.

### ب) وارد کردن یک‌باره تمام ۴٬۵۲۰ واژه حقوقی
یکی از دو روش زیر را انتخاب کنید:
- **روش ۱ (سریع‌ترین روش در SSMS):**
  فایل آماده زیر را در SSMS باز کرده و **Execute (F5)** بزنید:
  - `aspnet-backend/Database/SeedLegalTerms.sql`
  این فایل با کدگذاری UTF-8 BOM و دستور idempotent `MERGE` در دسته‌های ۲۰۰تایی نوشته شده و بدون ایجاد تکراری، تمام ۴٬۵۲۰ اصطلاح را در چند ثانیه وارد جدول `dbo.LegalTerms` می‌کند.
- **روش ۲ (از خط فرمان `sqlcmd` برای فایل‌های حجیم):**
  ```powershell
  sqlcmd -S localhost -E -d LegalTerminologyDb -f 65001 -i "aspnet-backend\Database\SeedLegalTerms.sql"
  ```
- **نکته:** علاوه بر این فایل آماده، در **پنل مدیریت ← واژگان و دیتابیس** دکمه **«خروجی SQL Server»** و **«خروجی JSON»** نیز اضافه شده و با دستور `npm run export:sql` نیز هر زمان بخواهید فایل `SeedLegalTerms.sql` مجدداً تولید می‌شود.

---

## ۳. تنظیمات امنیتی و اتصال به SQL Server
در پوشه `aspnet-backend` فایل `appsettings.Production.json` بسازید (یا در `appsettings.json` / Environment Variables سرور تنظیم کنید):

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=localhost;Database=LegalTerminologyDb;User Id=YOUR_SQL_USER;Password=YOUR_STRONG_PASSWORD;TrustServerCertificate=True;"
  },
  "Jwt": {
    "Issuer": "LegalTerminology.Api",
    "Audience": "LegalTerminology.Client",
    "SigningKey": "یک_کلید_تصادفی_قوی_با_حداقل_۳۲_کاراکتر_برای_امضای_JWT"
  },
  "AiSecurity": {
    "EncryptionKey": "یک_کلید_تصادفی_قوی_برای_رمزنگاری_AES256_کلیدهای_هوش_مصنوعی"
  },
  "Gemini": {
    "ApiKey": "کلید_اختیاری_جمنای_در_سمت_سرور",
    "Model": "gemini-2.5-flash"
  },
  "Admin": {
    "BootstrapEmails": [
      "mojtabaa.abedzadeh@gmail.com"
    ]
  }
}
```
> **نکته:** کلیدهای سرویس‌دهنده‌های هوش مصنوعی ایرانی (AvalAI، GapGPT، Liara، Metis) و خارجی (OpenAI، Claude، DeepSeek، OpenRouter و...) پس از ورود ادمین مستقیماً از داخل **پنل مدیریت ← کلیدهای هوش مصنوعی** ثبت و با رمزنگاری AES-256-GCM در SQL Server ذخیره می‌شوند.

---

## ۴. بیلد یکپارچه فرانت‌اند + بک‌اند (استقرار تک‌سایتی روی IIS)

1. در ریشه پروژه، با یک دستور فرانت‌اند را در حالت **ASP.NET Core (`VITE_BACKEND_MODE=dotnet`)** بیلد کرده و خودکار داخل `aspnet-backend/wwwroot/` کپی کنید:
   ```powershell
   npm install
   npm run build:iis
   ```
2. از پوشه `aspnet-backend` خروجی Release بگیرید:
   ```powershell
   cd aspnet-backend
   dotnet publish -c Release -o C:\inetpub\wwwroot\LegalTerminology
   ```
   (فایل `web.config` و پوشه `wwwroot` به‌صورت خودکار همراه خروجی کپی می‌شوند.)

---

## ۵. راه‌اندازی سایت در IIS
1. در **IIS Manager** یک **Application Pool** جدید بسازید و گزینه **.NET CLR version** را روی **`No Managed Code`** قرار دهید.
2. یک **Website** جدید بسازید و مسیر فیزیکی (`Physical Path`) را به `C:\inetpub\wwwroot\LegalTerminology` اشاره دهید.
3. گواهی **SSL / HTTPS** دامنه خود را در Bindings تنظیم کنید (برای عملکرد کامل PWA و نصب روی گوشی ضروری است).
4. در مسیر `https://your-domain.com/api/health` باید پاسخ زیر را ببینید:
   ```json
   { "ok": true, "runtime": "aspnet-core-8", "database": "sql-server" }
   ```
5. وارد تب **حساب کاربری ← ثبت‌نام حساب جدید** شوید و با ایمیل مدیر (`mojtabaa.abedzadeh@gmail.com`) ثبت‌نام کنید؛ نقش **Admin** به‌صورت خودکار برایتان فعال شده و دکمه ورود به پنل مدیریت نمایش داده می‌شود.

---

## ۶. اجرای آزمایشی محلی (Visual Studio + Vite)
اگر حین توسعه می‌خواهید فرانت‌اند و بک‌اند را جداگانه اجرا کنید:
1. در پوشه `aspnet-backend` دستور `dotnet run` را اجرا کنید (مثلاً روی `https://localhost:5001`).
2. در ریشه پروژه فایل `.env.local` بسازید:
   ```env
   VITE_BACKEND_MODE=dotnet
   VITE_API_BASE_URL=https://localhost:5001
   ```
3. سپس `npx vite` را اجرا کنید.
