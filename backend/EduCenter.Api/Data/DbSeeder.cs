using EduCenter.Api.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Data;

public static class DbSeeder
{
    public static async Task InitializeAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<AppUser>>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DbSeeder");

        // SQL Server uses EF migrations; SQLite (quick local demo) creates the schema directly.
        if (db.Database.IsSqlServer() && db.Database.GetMigrations().Any())
            await db.Database.MigrateAsync();
        else
            await db.Database.EnsureCreatedAsync();

        if (!await db.Users.AnyAsync())
        {
            var admin = new AppUser
            {
                FullName = "مدير النظام",
                UserName = config["Seed:AdminUserName"] ?? "admin",
                Role = UserRole.Admin
            };
            admin.PasswordHash = hasher.HashPassword(admin, config["Seed:AdminPassword"] ?? "Admin@123");

            var employee = new AppUser { FullName = "موظف الاستقبال", UserName = "employee", Role = UserRole.Employee };
            employee.PasswordHash = hasher.HashPassword(employee, "Employee@123");

            db.Users.AddRange(admin, employee);
            await db.SaveChangesAsync();
            logger.LogInformation("Seeded default admin and employee accounts");
        }

        if (config.GetValue<bool>("Seed:DemoData") && !await db.Teachers.AnyAsync())
        {
            await SeedDemoDataAsync(db);
            logger.LogInformation("Seeded demo data");
        }
    }

    private static async Task SeedDemoDataAsync(AppDbContext db)
    {
        var teachers = new[]
        {
            new Teacher { FullName = "أ. أحمد سمير", Phone = "01001234567", Subject = "رياضيات", SharePercentage = 60 },
            new Teacher { FullName = "أ. منى عبد الله", Phone = "01112345678", Subject = "لغة إنجليزية", SharePercentage = 55 },
            new Teacher { FullName = "أ. محمود فتحي", Phone = "01223456789", Subject = "فيزياء", SharePercentage = 60 },
        };
        db.Teachers.AddRange(teachers);
        await db.SaveChangesAsync();

        var groups = new[]
        {
            new StudyGroup { Name = "رياضيات - ثالثة ثانوي (أ)", TeacherId = teachers[0].Id, Subject = "رياضيات",
                GradeLevel = "الصف الثالث الثانوي", MonthlyFee = 350, Capacity = 40, ScheduleDays = "السبت,الثلاثاء",
                StartTime = new TimeOnly(16, 0), EndTime = new TimeOnly(18, 0), Room = "قاعة 1" },
            new StudyGroup { Name = "إنجليزي - ثانية ثانوي", TeacherId = teachers[1].Id, Subject = "لغة إنجليزية",
                GradeLevel = "الصف الثاني الثانوي", MonthlyFee = 250, Capacity = 30, ScheduleDays = "الأحد,الأربعاء",
                StartTime = new TimeOnly(17, 0), EndTime = new TimeOnly(18, 30), Room = "قاعة 2" },
            new StudyGroup { Name = "فيزياء - ثالثة ثانوي", TeacherId = teachers[2].Id, Subject = "فيزياء",
                GradeLevel = "الصف الثالث الثانوي", MonthlyFee = 300, Capacity = 35, ScheduleDays = "الاثنين,الخميس",
                StartTime = new TimeOnly(15, 0), EndTime = new TimeOnly(17, 0), Room = "قاعة 1" },
        };
        db.Groups.AddRange(groups);
        await db.SaveChangesAsync();

        string[] names =
        [
            "محمد علي حسن", "يوسف إبراهيم", "سارة محمود", "مريم أحمد", "عمر خالد", "نور الدين سعيد",
            "هبة مصطفى", "كريم عادل", "ريم طارق", "زياد حسام", "فاطمة الزهراء", "عبد الرحمن جمال"
        ];

        var students = new List<Student>();
        for (var i = 0; i < names.Length; i++)
        {
            var grade = i % 3 == 1 ? "الصف الثاني الثانوي" : "الصف الثالث الثانوي";
            students.Add(new Student
            {
                Code = $"ST-{i + 1:D5}",
                FullName = names[i],
                Phone = $"0100{1000000 + i * 7919:D7}",
                ParentPhone = $"0111{2000000 + i * 4231:D7}",
                GradeLevel = grade,
                School = i % 2 == 0 ? "مدرسة النصر الثانوية" : "مدرسة الشهيد الثانوية"
            });
        }
        db.Students.AddRange(students);
        await db.SaveChangesAsync();

        foreach (var s in students)
        {
            if (s.GradeLevel == "الصف الثاني الثانوي")
                db.GroupStudents.Add(new GroupStudent { GroupId = groups[1].Id, StudentId = s.Id });
            else
            {
                db.GroupStudents.Add(new GroupStudent { GroupId = groups[0].Id, StudentId = s.Id });
                db.GroupStudents.Add(new GroupStudent { GroupId = groups[2].Id, StudentId = s.Id });
            }
        }
        await db.SaveChangesAsync();

        // Payments for the current month for some students
        var now = DateTime.Now;
        var receipt = 1;
        var enrollments = await db.GroupStudents.Include(e => e.Group).ToListAsync();
        foreach (var e in enrollments.Where((_, idx) => idx % 3 != 0))
        {
            db.Payments.Add(new Payment
            {
                ReceiptNo = $"R-{now:yyyyMM}-{receipt++:D5}",
                StudentId = e.StudentId,
                GroupId = e.GroupId,
                Year = now.Year,
                Month = now.Month,
                Amount = e.Group!.MonthlyFee,
                PaidAt = now.AddDays(-receipt % 10)
            });
        }

        db.Expenses.AddRange(
            new Expense { Category = ExpenseCategory.Rent, Description = "إيجار المقر", Amount = 5000,
                Date = DateOnly.FromDateTime(now.AddDays(-now.Day + 1)) },
            new Expense { Category = ExpenseCategory.Utilities, Description = "فاتورة الكهرباء", Amount = 850,
                Date = DateOnly.FromDateTime(now.AddDays(-3)) },
            new Expense { Category = ExpenseCategory.Supplies, Description = "أوراق وأحبار طباعة", Amount = 400,
                Date = DateOnly.FromDateTime(now.AddDays(-1)) });

        // One past session with attendance and one exam with results
        var g = groups[0];
        var session = new ClassSession { GroupId = g.Id, Date = DateOnly.FromDateTime(now.AddDays(-2)), Topic = "التفاضل - مراجعة" };
        db.Sessions.Add(session);
        var exam = new Exam { GroupId = g.Id, Title = "اختبار شهري 1", Date = DateOnly.FromDateTime(now.AddDays(-2)), MaxScore = 50 };
        db.Exams.Add(exam);
        await db.SaveChangesAsync();

        var groupStudents = enrollments.Where(e => e.GroupId == g.Id).ToList();
        for (var i = 0; i < groupStudents.Count; i++)
        {
            db.Attendances.Add(new Attendance
            {
                SessionId = session.Id,
                StudentId = groupStudents[i].StudentId,
                Status = i % 5 == 0 ? AttendanceStatus.Absent : i % 4 == 0 ? AttendanceStatus.Late : AttendanceStatus.Present
            });
            if (i % 5 != 0)
                db.ExamResults.Add(new ExamResult { ExamId = exam.Id, StudentId = groupStudents[i].StudentId, Score = 30 + (i * 7) % 21 });
        }
        await db.SaveChangesAsync();
    }
}
