# EduCenter — نظام إدارة السناتر التعليمية

نظام ويب متكامل لإدارة السناتر التعليمية (الدروس الخصوصية): تسجيل الطلاب والمدرسين، تنظيم المجموعات ومواعيدها، متابعة الحضور والغياب، تحصيل الاشتراكات الشهرية، المصروفات، الامتحانات والدرجات، والتقارير المالية — بصلاحيتين: **مدير النظام** و**الموظف**.

A full-stack educational center management system built with **ASP.NET Core Web API (.NET 10)**, **Entity Framework Core**, **SQL Server** and **Angular 17** (standalone components, signals, new control flow), with a fully Arabic RTL interface and JWT role-based security.

---

## المميزات

| الموديول | المميزات |
|---|---|
| **الطلاب** | تسجيل الطالب بكود تلقائي (`ST-00001`)، بيانات ولي الأمر، البحث بالاسم/الكود/الهاتف، منع تكرار رقم الهاتف، ملف كامل للطالب (المجموعات، المدفوعات، نسبة الحضور، نتائج الامتحانات) |
| **المدرسين** | بيانات المدرس والمادة ونسبته من الاشتراكات، عدد مجموعاته وطلابه |
| **المجموعات** | المدرس، الصف، الاشتراك الشهري، السعة، أيام ومواعيد الحصص، القاعة، منع تجاوز السعة، مجموعات اليوم تلقائياً |
| **الحضور والغياب** | فتح كشف حضور لكل حصة، حاضر/غائب/متأخر/بعذر، "الكل حاضر"، تسجيل سريع بكود الطالب (يدعم قارئ الباركود) |
| **الاشتراكات** | تحصيل اشتراك شهري مع خصم وطريقة دفع، إيصال برقم مسلسل قابل للطباعة، منع تحصيل نفس الشهر مرتين، قائمة المتأخرين في الدفع مع تذكير واتساب |
| **المصروفات** | بنود المصروفات (إيجار، رواتب، مرافق، مستحقات مدرسين...) مع فلترة بالفترة والبند |
| **الامتحانات** | امتحانات لكل مجموعة، رصد الدرجات في كشف واحد، المتوسط والنسب |
| **التقارير** | الإيرادات حسب المجموعة، المصروفات حسب البند، صافي الربح، مستحقات كل مدرس (المستحق / المصروف / المتبقي) |
| **المستخدمين** | إدارة حسابات المدير والموظفين، إيقاف حساب، إعادة تعيين كلمة المرور |

## الصلاحيات

| الإجراء | مدير النظام | موظف |
|---|:---:|:---:|
| لوحة التحكم (الأعداد) | ✅ | ✅ |
| الأرقام المالية في لوحة التحكم | ✅ | ❌ |
| تسجيل وتعديل الطلاب | ✅ | ✅ |
| حذف الطلاب | ✅ | ❌ |
| عرض المدرسين والمجموعات | ✅ | ✅ |
| إضافة/تعديل/حذف المدرسين والمجموعات | ✅ | ❌ |
| تسجيل الطلاب في المجموعات | ✅ | ✅ |
| الحضور والغياب | ✅ | ✅ (الحذف للمدير) |
| تحصيل الاشتراكات | ✅ | ✅ (الحذف للمدير) |
| الامتحانات ورصد الدرجات | ✅ | ✅ (الحذف للمدير) |
| المصروفات والتقارير المالية | ✅ | ❌ |
| إدارة المستخدمين | ✅ | ❌ |

الصلاحيات مطبقة في الـ API نفسه (`[Authorize(Roles = ...)]`) وليس في الواجهة فقط.

## التقنيات

- **Backend:** ASP.NET Core Web API (.NET 10), EF Core 10, SQL Server (أو SQLite للتجربة السريعة), JWT Bearer, Swagger
- **Frontend:** Angular 17 (Standalone, Signals, `@if/@for`), Bootstrap 5 RTL, Bootstrap Icons, خط Cairo
- **Architecture:** Controllers + DTOs (records) + EF projections، معالجة أخطاء مركزية برسائل عربية (`ProblemDetails`)

## التشغيل

### المتطلبات
- .NET SDK 10
- Node.js 18+ و Angular CLI 17 (`npm i -g @angular/cli@17`)
- SQL Server (أو LocalDB / Express) — أو استخدم SQLite بدون أي إعداد

### 1) الـ API

```bash
cd backend/EduCenter.Api
dotnet run
```

- يعمل على `http://localhost:5000` و Swagger على `http://localhost:5000/swagger`
- عند أول تشغيل يتم إنشاء قاعدة البيانات `EduCenterDb` تلقائياً (Migrations) وإضافة الحسابات الافتراضية وبيانات تجريبية.
- غيّر الاتصال من `appsettings.json` → `ConnectionStrings:SqlServer`.

**تشغيل سريع بدون SQL Server (SQLite):**

```bash
dotnet run -- --Database:Provider=Sqlite
```

> ⚠️ قبل النشر غيّر `Jwt:Key` وكلمة مرور المدير في `appsettings.json` (أو بمتغيرات البيئة `Jwt__Key` و `Seed__AdminPassword`)، واجعل `Seed:DemoData` = `false`.

### 2) الواجهة (Angular)

```bash
cd frontend/edu-center-ui
npm install
ng serve
```

افتح `http://localhost:4200`

### الحسابات الافتراضية

| الصلاحية | اسم المستخدم | كلمة المرور |
|---|---|---|
| مدير النظام | `admin` | `Admin@123` |
| موظف | `employee` | `Employee@123` |

## اختبار الـ API

سكريبت PowerShell يشغّل الـ API على SQLite ويختبر كل الموديولات بالحسابين (بما فيها منع الموظف من العمليات غير المسموحة):

```powershell
powershell -ExecutionPolicy Bypass -File tools\smoke-test.ps1
```

## هيكل المشروع

```
EduCenter/
├── backend/
│   └── EduCenter.Api/
│       ├── Controllers/   Auth, Users, Students, Teachers, Groups, Sessions (الحضور),
│       │                  Payments (الاشتراكات), Expenses, Exams, Dashboard & Reports
│       ├── Data/          AppDbContext, DbSeeder, Migrations
│       ├── DTOs/          Request/Response records
│       ├── Entities/      Student, Teacher, StudyGroup, ClassSession, Attendance,
│       │                  Payment, Expense, Exam, ExamResult, AppUser
│       └── Services/      JWT, error handling, roles
├── frontend/
│   └── edu-center-ui/src/app/
│       ├── core/          ApiService, AuthService, interceptor & guards, models
│       ├── layout/        Sidebar shell
│       ├── shared/        Modal, pager, pipes
│       └── pages/         Dashboard, Students, Teachers, Groups, Attendance,
│                          Payments, Exams, Expenses, Reports, Users, Profile
└── tools/smoke-test.ps1
```

## أهم الـ Endpoints

| Method | Endpoint | الوصف |
|---|---|---|
| POST | `/api/auth/login` | تسجيل الدخول (JWT) |
| GET | `/api/dashboard` | لوحة التحكم |
| GET/POST/PUT/DELETE | `/api/students` | الطلاب (`/details`, `/by-code/{code}`) |
| GET/POST/PUT/DELETE | `/api/teachers` | المدرسين |
| GET/POST/PUT/DELETE | `/api/groups` | المجموعات (`/today`, `/{id}/students`) |
| GET/POST | `/api/sessions` | الحصص وكشف الحضور (`/{id}/attendance`, `/quick-attendance`) |
| GET/POST/DELETE | `/api/payments` | الاشتراكات (`/unpaid`) |
| GET/POST/PUT/DELETE | `/api/expenses` | المصروفات (مدير) |
| GET/POST/PUT/DELETE | `/api/exams` | الامتحانات (`/{id}/results`) |
| GET | `/api/reports/financial` | التقرير المالي (مدير) |
| GET/POST/PUT/DELETE | `/api/users` | المستخدمين (مدير) |

---

Developed by [Mohammed Nasr](https://www.linkedin.com/in/mohammed-nasr-dev)
