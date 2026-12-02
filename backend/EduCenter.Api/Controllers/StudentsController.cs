using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

[ApiController]
[Route("api/students")]
[Authorize(Roles = Roles.Any)]
public class StudentsController(AppDbContext db) : ControllerBase
{
    private IQueryable<StudentDto> Project(IQueryable<Student> q) => q.Select(s => new StudentDto(
        s.Id, s.Code, s.FullName, s.Phone, s.ParentPhone, s.GradeLevel, s.School, s.Address, s.Notes, s.IsActive,
        s.CreatedAt, s.Enrollments.Count(e => e.IsActive)));

    [HttpGet]
    public async Task<PagedResult<StudentDto>> GetAll(
        [FromQuery] string? search, [FromQuery] string? gradeLevel, [FromQuery] int? groupId,
        [FromQuery] bool? active, [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var q = db.Students.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            search = search.Trim();
            q = q.Where(s => s.FullName.Contains(search) || s.Phone.Contains(search) || s.Code.Contains(search)
                             || (s.ParentPhone != null && s.ParentPhone.Contains(search)));
        }
        if (!string.IsNullOrWhiteSpace(gradeLevel)) q = q.Where(s => s.GradeLevel == gradeLevel);
        if (groupId.HasValue) q = q.Where(s => s.Enrollments.Any(e => e.GroupId == groupId && e.IsActive));
        if (active.HasValue) q = q.Where(s => s.IsActive == active);

        var total = await q.CountAsync();
        var items = await Project(q.OrderByDescending(s => s.Id).Skip((page - 1) * pageSize).Take(pageSize)).ToListAsync();
        return new PagedResult<StudentDto>(items, total, page, pageSize);
    }

    [HttpGet("grade-levels")]
    public async Task<IEnumerable<string>> GradeLevels() =>
        await db.Students.Select(s => s.GradeLevel)
            .Union(db.Groups.Select(g => g.GradeLevel))
            .Distinct().OrderBy(x => x).ToListAsync();

    [HttpGet("{id:int}")]
    public async Task<StudentDto> Get(int id) =>
        await Project(db.Students.AsNoTracking().Where(s => s.Id == id)).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("الطالب");

    [HttpGet("by-code/{code}")]
    public async Task<StudentDto> GetByCode(string code) =>
        await Project(db.Students.AsNoTracking().Where(s => s.Code == code.Trim().ToUpper())).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("الطالب");

    [HttpGet("{id:int}/details")]
    public async Task<StudentDetailsDto> Details(int id)
    {
        var student = await Get(id);
        var now = DateTime.Now;

        var groups = await db.GroupStudents.AsNoTracking().Where(e => e.StudentId == id)
            .OrderByDescending(e => e.IsActive).ThenBy(e => e.Group!.Name)
            .Select(e => new StudentGroupDto(e.GroupId, e.Group!.Name, e.Group.Subject, e.Group.Teacher!.FullName,
                e.Group.MonthlyFee, e.JoinedAt, e.IsActive))
            .ToListAsync();

        var payments = await PaymentsController.Project(db.Payments.AsNoTracking().Where(p => p.StudentId == id)
            .OrderByDescending(p => p.Year).ThenByDescending(p => p.Month).Take(50)).ToListAsync();

        var statuses = await db.Attendances.AsNoTracking().Where(a => a.StudentId == id)
            .GroupBy(a => a.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync();
        int C(AttendanceStatus s) => statuses.FirstOrDefault(x => x.Key == s)?.Count ?? 0;
        var total = statuses.Sum(x => x.Count);
        var attended = C(AttendanceStatus.Present) + C(AttendanceStatus.Late);
        var summary = new AttendanceSummaryDto(total, C(AttendanceStatus.Present), C(AttendanceStatus.Absent),
            C(AttendanceStatus.Late), C(AttendanceStatus.Excused),
            total == 0 ? 0 : Math.Round(attended * 100.0 / total, 1));

        var exams = await db.ExamResults.AsNoTracking().Where(r => r.StudentId == id)
            .OrderByDescending(r => r.Exam!.Date)
            .Select(r => new StudentExamResultDto(r.ExamId, r.Exam!.Title, r.Exam.Group!.Name, r.Exam.Date,
                r.Exam.MaxScore, r.Score))
            .Take(50).ToListAsync();

        return new StudentDetailsDto(student, groups, payments, summary, exams);
    }

    [HttpPost]
    public async Task<ActionResult<StudentDto>> Create(StudentUpsert req)
    {
        await EnsurePhoneNotDuplicated(req.Phone, null);

        var s = new Student { Code = $"TMP-{Guid.NewGuid():N}"[..20] };
        Apply(s, req);
        db.Students.Add(s);
        await db.SaveChangesAsync();

        // Code is derived from the identity value so it is always unique.
        s.Code = $"ST-{s.Id:D5}";
        foreach (var groupId in (req.GroupIds ?? Array.Empty<int>()).Distinct())
            await EnrollAsync(s.Id, groupId);
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(Get), new { id = s.Id }, await Get(s.Id));
    }

    [HttpPut("{id:int}")]
    public async Task<StudentDto> Update(int id, StudentUpsert req)
    {
        var s = await db.Students.FindAsync(id) ?? throw AppException.NotFound("الطالب");
        await EnsurePhoneNotDuplicated(req.Phone, id);
        Apply(s, req);
        await db.SaveChangesAsync();
        return await Get(id);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var s = await db.Students.FindAsync(id) ?? throw AppException.NotFound("الطالب");
        if (await db.Payments.AnyAsync(p => p.StudentId == id))
            throw new AppException("لا يمكن حذف طالب له مدفوعات مسجلة، يمكنك إيقافه بدلاً من ذلك");
        db.Students.Remove(s);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task EnrollAsync(int studentId, int groupId)
    {
        var group = await db.Groups.FindAsync(groupId) ?? throw AppException.NotFound("المجموعة");
        var count = await db.GroupStudents.CountAsync(e => e.GroupId == groupId && e.IsActive);
        if (count >= group.Capacity) throw new AppException($"المجموعة \"{group.Name}\" مكتملة العدد");
        db.GroupStudents.Add(new GroupStudent { GroupId = groupId, StudentId = studentId });
    }

    private async Task EnsurePhoneNotDuplicated(string phone, int? exceptId)
    {
        var p = phone.Trim();
        var exists = await db.Students.Where(s => s.Phone == p && (exceptId == null || s.Id != exceptId))
            .Select(s => new { s.Code, s.FullName }).FirstOrDefaultAsync();
        if (exists is not null)
            throw new AppException($"رقم الهاتف مسجل بالفعل للطالب {exists.FullName} ({exists.Code})");
    }

    private static void Apply(Student s, StudentUpsert r)
    {
        s.FullName = r.FullName.Trim();
        s.Phone = r.Phone.Trim();
        s.ParentPhone = r.ParentPhone?.Trim();
        s.GradeLevel = r.GradeLevel.Trim();
        s.School = r.School?.Trim();
        s.Address = r.Address?.Trim();
        s.Notes = r.Notes;
        s.IsActive = r.IsActive;
    }
}
