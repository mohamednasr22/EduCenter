using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize(Roles = Roles.Any)]
public class DashboardController(AppDbContext db) : ControllerBase
{
    /// <summary>Home dashboard. Financial figures are returned for admins only.</summary>
    [HttpGet("dashboard")]
    public async Task<DashboardDto> Dashboard()
    {
        var now = DateTime.Now;
        var today = DateOnly.FromDateTime(now);
        int year = now.Year, month = now.Month;
        var isAdmin = User.IsAdmin();

        var students = await db.Students.CountAsync(s => s.IsActive);
        var teachers = await db.Teachers.CountAsync(t => t.IsActive);
        var groups = await db.Groups.CountAsync(g => g.IsActive);
        var todaySessions = await db.Sessions.CountAsync(s => s.Date == today);
        var todayAttendance = await db.Attendances.CountAsync(a => a.Session!.Date == today
            && (a.Status == AttendanceStatus.Present || a.Status == AttendanceStatus.Late));

        var unpaid = await db.GroupStudents.CountAsync(e => e.IsActive && e.Group!.IsActive && e.Student!.IsActive
            && !db.Payments.Any(p => p.StudentId == e.StudentId && p.GroupId == e.GroupId && p.Year == year && p.Month == month));

        var dayName = GroupsController.DayName(today);
        var todayGroups = (await GroupsController.Project(db.Groups.AsNoTracking()
                .Where(g => g.IsActive && g.ScheduleDays.Contains(dayName))).ToListAsync())
            .OrderBy(g => g.StartTime).ToList();

        var recentPayments = await PaymentsController.Project(db.Payments.AsNoTracking()
            .OrderByDescending(p => p.PaidAt).Take(8)).ToListAsync();

        decimal? income = null, expenses = null;
        List<MonthlyPointDto>? last6 = null;
        if (isAdmin)
        {
            var monthStart = new DateOnly(year, month, 1);
            var (inc, exp) = await Totals(monthStart, monthStart.AddMonths(1).AddDays(-1));
            income = inc;
            expenses = exp;

            last6 = [];
            for (var i = 5; i >= 0; i--)
            {
                var start = monthStart.AddMonths(-i);
                var (mi, me) = await Totals(start, start.AddMonths(1).AddDays(-1));
                last6.Add(new MonthlyPointDto(start.Year, start.Month, mi, me));
            }
        }

        return new DashboardDto(students, teachers, groups, todaySessions, todayAttendance, unpaid,
            income, expenses, isAdmin ? income - expenses : null, last6, recentPayments, todayGroups);
    }

    /// <summary>Financial report for a date range (by payment date / expense date).</summary>
    [HttpGet("reports/financial")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<FinancialReportDto> Financial([FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
    {
        var now = DateOnly.FromDateTime(DateTime.Now);
        var f = from ?? new DateOnly(now.Year, now.Month, 1);
        var t = to ?? f.AddMonths(1).AddDays(-1);
        if (t < f) throw new AppException("تاريخ النهاية قبل تاريخ البداية");

        var fromDt = f.ToDateTime(TimeOnly.MinValue);
        var toDt = t.AddDays(1).ToDateTime(TimeOnly.MinValue);

        var payments = db.Payments.AsNoTracking().Where(p => p.PaidAt >= fromDt && p.PaidAt < toDt);
        var expenses = db.Expenses.AsNoTracking().Where(e => e.Date >= f && e.Date <= t);

        var byGroup = await payments
            .GroupBy(p => new { p.GroupId, p.Group!.Name, Teacher = p.Group.Teacher!.FullName })
            .Select(g => new GroupIncomeDto(g.Key.GroupId, g.Key.Name, g.Key.Teacher, g.Count(), g.Sum(p => p.Amount)))
            .ToListAsync();

        var byCategory = await expenses
            .GroupBy(e => e.Category)
            .Select(g => new CategoryExpenseDto(g.Key, g.Sum(e => e.Amount)))
            .ToListAsync();

        var incomeByTeacher = await payments
            .GroupBy(p => p.Group!.TeacherId)
            .Select(g => new { TeacherId = g.Key, Income = g.Sum(p => p.Amount) })
            .ToDictionaryAsync(x => x.TeacherId, x => x.Income);

        var paidToTeacher = await expenses
            .Where(e => e.Category == ExpenseCategory.TeacherPayment && e.TeacherId != null)
            .GroupBy(e => e.TeacherId!.Value)
            .Select(g => new { TeacherId = g.Key, Paid = g.Sum(e => e.Amount) })
            .ToDictionaryAsync(x => x.TeacherId, x => x.Paid);

        var teacherIds = incomeByTeacher.Keys.Union(paidToTeacher.Keys).ToList();
        var teachers = await db.Teachers.AsNoTracking().Where(x => teacherIds.Contains(x.Id)).ToListAsync();
        var shares = teachers.Select(x =>
        {
            var inc = incomeByTeacher.GetValueOrDefault(x.Id);
            var share = Math.Round(inc * x.SharePercentage / 100m, 2);
            var paid = paidToTeacher.GetValueOrDefault(x.Id);
            return new TeacherShareDto(x.Id, x.FullName, x.SharePercentage, inc, share, paid, share - paid);
        }).OrderByDescending(x => x.Income).ToList();

        var totalIncome = byGroup.Sum(x => x.Income);
        var totalExpenses = byCategory.Sum(x => x.Total);

        return new FinancialReportDto(f, t, totalIncome, totalExpenses, totalIncome - totalExpenses,
            byGroup.OrderByDescending(x => x.Income).ToList(),
            byCategory.OrderByDescending(x => x.Total).ToList(),
            shares);
    }

    private async Task<(decimal Income, decimal Expenses)> Totals(DateOnly from, DateOnly to)
    {
        var f = from.ToDateTime(TimeOnly.MinValue);
        var t = to.AddDays(1).ToDateTime(TimeOnly.MinValue);
        var income = await db.Payments.Where(p => p.PaidAt >= f && p.PaidAt < t).SumAsync(p => (decimal?)p.Amount) ?? 0;
        var expenses = await db.Expenses.Where(e => e.Date >= from && e.Date <= to).SumAsync(e => (decimal?)e.Amount) ?? 0;
        return (income, expenses);
    }
}
