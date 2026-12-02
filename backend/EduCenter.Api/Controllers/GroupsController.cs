using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

[ApiController]
[Route("api/groups")]
[Authorize(Roles = Roles.Any)]
public class GroupsController(AppDbContext db) : ControllerBase
{
    public static readonly string[] ArabicDays =
        ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

    public static string DayName(DateOnly date) => ArabicDays[(int)date.DayOfWeek];

    internal static IQueryable<GroupDto> Project(IQueryable<StudyGroup> q) => q.Select(g => new GroupDto(
        g.Id, g.Name, g.TeacherId, g.Teacher!.FullName, g.Subject, g.GradeLevel, g.MonthlyFee, g.Capacity,
        g.ScheduleDays, g.StartTime, g.EndTime, g.Room, g.IsActive, g.Enrollments.Count(e => e.IsActive)));

    [HttpGet]
    public async Task<IEnumerable<GroupDto>> GetAll(
        [FromQuery] string? search, [FromQuery] int? teacherId, [FromQuery] string? gradeLevel, [FromQuery] bool? active)
    {
        var q = db.Groups.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(g => g.Name.Contains(search) || g.Subject.Contains(search) || g.Teacher!.FullName.Contains(search));
        if (teacherId.HasValue) q = q.Where(g => g.TeacherId == teacherId);
        if (!string.IsNullOrWhiteSpace(gradeLevel)) q = q.Where(g => g.GradeLevel == gradeLevel);
        if (active.HasValue) q = q.Where(g => g.IsActive == active);
        return await Project(q.OrderBy(g => g.Name)).ToListAsync();
    }

    /// <summary>Active groups that meet on the given date (default: today).</summary>
    [HttpGet("today")]
    public async Task<IEnumerable<GroupDto>> Today([FromQuery] DateOnly? date)
    {
        var day = DayName(date ?? DateOnly.FromDateTime(DateTime.Now));
        var groups = await Project(db.Groups.AsNoTracking().Where(g => g.IsActive && g.ScheduleDays.Contains(day)))
            .ToListAsync();
        return groups.OrderBy(g => g.StartTime);
    }

    [HttpGet("{id:int}")]
    public async Task<GroupDto> Get(int id) =>
        await Project(db.Groups.AsNoTracking().Where(g => g.Id == id)).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("المجموعة");

    [HttpGet("{id:int}/details")]
    public async Task<GroupDetailsDto> Details(int id)
    {
        var group = await Get(id);
        var now = DateTime.Now;
        int year = now.Year, month = now.Month;

        var students = await db.GroupStudents.AsNoTracking()
            .Where(e => e.GroupId == id && e.IsActive)
            .OrderBy(e => e.Student!.FullName)
            .Select(e => new GroupStudentDto(e.StudentId, e.Student!.Code, e.Student.FullName, e.Student.Phone,
                e.Student.ParentPhone, e.JoinedAt,
                db.Payments.Any(p => p.StudentId == e.StudentId && p.GroupId == id && p.Year == year && p.Month == month)))
            .ToListAsync();

        var sessions = await SessionsController.Project(db.Sessions.AsNoTracking().Where(s => s.GroupId == id)
            .OrderByDescending(s => s.Date).Take(10)).ToListAsync();

        var exams = await ExamsController.Project(db.Exams.AsNoTracking().Where(e => e.GroupId == id)
            .OrderByDescending(e => e.Date)).ToListAsync();

        return new GroupDetailsDto(group, students, sessions, exams);
    }

    [HttpPost]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<GroupDto>> Create(GroupUpsert req)
    {
        await Validate(req);
        var g = new StudyGroup();
        Apply(g, req);
        db.Groups.Add(g);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = g.Id }, await Get(g.Id));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<GroupDto> Update(int id, GroupUpsert req)
    {
        var g = await db.Groups.FindAsync(id) ?? throw AppException.NotFound("المجموعة");
        await Validate(req);
        Apply(g, req);
        await db.SaveChangesAsync();
        return await Get(id);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var g = await db.Groups.FindAsync(id) ?? throw AppException.NotFound("المجموعة");
        if (await db.Payments.AnyAsync(p => p.GroupId == id))
            throw new AppException("لا يمكن حذف مجموعة لها مدفوعات مسجلة، يمكنك إيقافها بدلاً من ذلك");
        db.Groups.Remove(g);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:int}/students")]
    public async Task<IActionResult> Enroll(int id, EnrollRequest req)
    {
        var g = await db.Groups.FindAsync(id) ?? throw AppException.NotFound("المجموعة");
        if (!g.IsActive) throw new AppException("المجموعة موقوفة");
        _ = await db.Students.FindAsync(req.StudentId) ?? throw AppException.NotFound("الطالب");

        var enrollment = await db.GroupStudents.FirstOrDefaultAsync(e => e.GroupId == id && e.StudentId == req.StudentId);
        if (enrollment is { IsActive: true }) throw new AppException("الطالب مسجل بالفعل في هذه المجموعة");

        var count = await db.GroupStudents.CountAsync(e => e.GroupId == id && e.IsActive);
        if (count >= g.Capacity) throw new AppException("المجموعة مكتملة العدد");

        if (enrollment is null)
            db.GroupStudents.Add(new GroupStudent { GroupId = id, StudentId = req.StudentId });
        else
        {
            enrollment.IsActive = true;
            enrollment.JoinedAt = DateTime.Now;
        }
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}/students/{studentId:int}")]
    public async Task<IActionResult> Unenroll(int id, int studentId)
    {
        var e = await db.GroupStudents.FirstOrDefaultAsync(x => x.GroupId == id && x.StudentId == studentId && x.IsActive)
                ?? throw AppException.NotFound("تسجيل الطالب في المجموعة");
        // Keep the row so history (attendance, payments) stays meaningful.
        e.IsActive = false;
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task Validate(GroupUpsert r)
    {
        if (r.EndTime <= r.StartTime) throw new AppException("وقت النهاية يجب أن يكون بعد وقت البداية");
        if (!await db.Teachers.AnyAsync(t => t.Id == r.TeacherId)) throw AppException.NotFound("المدرس");
        var days = r.ScheduleDays.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (days.Length == 0 || days.Any(d => !ArabicDays.Contains(d)))
            throw new AppException("أيام المواعيد غير صحيحة");
    }

    private static void Apply(StudyGroup g, GroupUpsert r)
    {
        g.Name = r.Name.Trim();
        g.TeacherId = r.TeacherId;
        g.Subject = r.Subject.Trim();
        g.GradeLevel = r.GradeLevel.Trim();
        g.MonthlyFee = r.MonthlyFee;
        g.Capacity = r.Capacity;
        g.ScheduleDays = string.Join(',',
            r.ScheduleDays.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
        g.StartTime = r.StartTime;
        g.EndTime = r.EndTime;
        g.Room = r.Room?.Trim();
        g.IsActive = r.IsActive;
    }
}
