using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

/// <summary>Class sessions (الحصص) and attendance taking.</summary>
[ApiController]
[Route("api/sessions")]
[Authorize(Roles = Roles.Any)]
public class SessionsController(AppDbContext db) : ControllerBase
{
    internal static IQueryable<SessionDto> Project(IQueryable<ClassSession> q) => q.Select(s => new SessionDto(
        s.Id, s.GroupId, s.Group!.Name, s.Date, s.Topic,
        s.Attendances.Count(a => a.Status == AttendanceStatus.Present || a.Status == AttendanceStatus.Late),
        s.Attendances.Count(a => a.Status == AttendanceStatus.Absent),
        s.Group.Enrollments.Count(e => e.IsActive)));

    [HttpGet]
    public async Task<IEnumerable<SessionDto>> GetAll([FromQuery] int? groupId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
    {
        var q = db.Sessions.AsNoTracking();
        if (groupId.HasValue) q = q.Where(s => s.GroupId == groupId);
        if (from.HasValue) q = q.Where(s => s.Date >= from);
        if (to.HasValue) q = q.Where(s => s.Date <= to);
        return await Project(q.OrderByDescending(s => s.Date).Take(200)).ToListAsync();
    }

    /// <summary>Attendance sheet: every active student of the group with their recorded status (if any).</summary>
    [HttpGet("{id:int}")]
    public async Task<AttendanceSheetDto> Sheet(int id)
    {
        var session = await Project(db.Sessions.AsNoTracking().Where(s => s.Id == id)).FirstOrDefaultAsync()
                      ?? throw AppException.NotFound("الحصة");

        var records = await db.Attendances.AsNoTracking().Where(a => a.SessionId == id)
            .ToDictionaryAsync(a => a.StudentId);

        var enrolled = await db.GroupStudents.AsNoTracking()
            .Where(e => e.GroupId == session.GroupId && e.IsActive)
            .Select(e => e.Student!)
            .ToListAsync();

        // Include students that were recorded earlier but have since left the group.
        var missingIds = records.Keys.Except(enrolled.Select(s => s.Id)).ToList();
        if (missingIds.Count > 0)
            enrolled.AddRange(await db.Students.AsNoTracking().Where(s => missingIds.Contains(s.Id)).ToListAsync());

        var rows = enrolled
            .OrderBy(s => s.FullName)
            .Select(s => records.TryGetValue(s.Id, out var a)
                ? new AttendanceRowDto(s.Id, s.Code, s.FullName, s.Phone, s.ParentPhone, a.Status, a.Notes)
                : new AttendanceRowDto(s.Id, s.Code, s.FullName, s.Phone, s.ParentPhone, null, null))
            .ToList();

        return new AttendanceSheetDto(session, rows);
    }

    [HttpPost]
    public async Task<ActionResult<SessionDto>> Create(CreateSessionRequest req)
    {
        _ = await db.Groups.FindAsync(req.GroupId) ?? throw AppException.NotFound("المجموعة");
        var existing = await db.Sessions.FirstOrDefaultAsync(s => s.GroupId == req.GroupId && s.Date == req.Date);
        if (existing is not null)
            return Ok(await Project(db.Sessions.Where(s => s.Id == existing.Id)).FirstAsync());

        var session = new ClassSession { GroupId = req.GroupId, Date = req.Date, Topic = req.Topic, CreatedById = User.GetUserId() };
        db.Sessions.Add(session);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Sheet), new { id = session.Id },
            await Project(db.Sessions.Where(s => s.Id == session.Id)).FirstAsync());
    }

    [HttpPut("{id:int}/attendance")]
    public async Task<AttendanceSheetDto> SaveAttendance(int id, SaveAttendanceRequest req)
    {
        _ = await db.Sessions.FindAsync(id) ?? throw AppException.NotFound("الحصة");
        var existing = await db.Attendances.Where(a => a.SessionId == id).ToDictionaryAsync(a => a.StudentId);

        foreach (var item in req.Items.GroupBy(i => i.StudentId).Select(g => g.Last()))
        {
            if (existing.TryGetValue(item.StudentId, out var a))
            {
                a.Status = item.Status;
                a.Notes = item.Notes;
                a.RecordedAt = DateTime.Now;
            }
            else
            {
                db.Attendances.Add(new Attendance
                    { SessionId = id, StudentId = item.StudentId, Status = item.Status, Notes = item.Notes });
            }
        }
        await db.SaveChangesAsync();
        return await Sheet(id);
    }

    /// <summary>Mark one student present by code (for barcode / quick entry at the door).</summary>
    [HttpPost("quick-attendance")]
    public async Task<AttendanceRowDto> Quick(QuickAttendanceRequest req)
    {
        var session = await db.Sessions.FindAsync(req.SessionId) ?? throw AppException.NotFound("الحصة");
        var code = req.StudentCode.Trim().ToUpper();
        var student = await db.Students.FirstOrDefaultAsync(s => s.Code == code) ?? throw AppException.NotFound("الطالب");

        var enrolled = await db.GroupStudents.AnyAsync(e => e.GroupId == session.GroupId && e.StudentId == student.Id && e.IsActive);
        if (!enrolled) throw new AppException($"الطالب {student.FullName} غير مسجل في هذه المجموعة");

        var a = await db.Attendances.FirstOrDefaultAsync(x => x.SessionId == session.Id && x.StudentId == student.Id);
        if (a is null)
            db.Attendances.Add(a = new Attendance { SessionId = session.Id, StudentId = student.Id, Status = AttendanceStatus.Present });
        else
            a.Status = AttendanceStatus.Present;
        await db.SaveChangesAsync();

        return new AttendanceRowDto(student.Id, student.Code, student.FullName, student.Phone, student.ParentPhone, a.Status, a.Notes);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var s = await db.Sessions.FindAsync(id) ?? throw AppException.NotFound("الحصة");
        db.Sessions.Remove(s);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
