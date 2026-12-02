using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

[ApiController]
[Route("api/exams")]
[Authorize(Roles = Roles.Any)]
public class ExamsController(AppDbContext db) : ControllerBase
{
    internal static IQueryable<ExamDto> Project(IQueryable<Exam> q) => q.Select(e => new ExamDto(
        e.Id, e.GroupId, e.Group!.Name, e.Title, e.Date, e.MaxScore, e.Notes,
        e.Results.Count(r => r.Score != null),
        e.Results.Where(r => r.Score != null).Average(r => r.Score)));

    [HttpGet]
    public async Task<IEnumerable<ExamDto>> GetAll([FromQuery] int? groupId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
    {
        var q = db.Exams.AsNoTracking();
        if (groupId.HasValue) q = q.Where(e => e.GroupId == groupId);
        if (from.HasValue) q = q.Where(e => e.Date >= from);
        if (to.HasValue) q = q.Where(e => e.Date <= to);
        return await Project(q.OrderByDescending(e => e.Date).Take(300)).ToListAsync();
    }

    [HttpGet("{id:int}")]
    public async Task<ExamDto> Get(int id) =>
        await Project(db.Exams.AsNoTracking().Where(e => e.Id == id)).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("الامتحان");

    /// <summary>Results sheet: every active student of the group with their score (if any).</summary>
    [HttpGet("{id:int}/results")]
    public async Task<ExamSheetDto> Sheet(int id)
    {
        var exam = await Get(id);
        var results = await db.ExamResults.AsNoTracking().Where(r => r.ExamId == id).ToDictionaryAsync(r => r.StudentId);

        var students = await db.GroupStudents.AsNoTracking()
            .Where(e => e.GroupId == exam.GroupId && e.IsActive)
            .Select(e => e.Student!).ToListAsync();
        var missing = results.Keys.Except(students.Select(s => s.Id)).ToList();
        if (missing.Count > 0)
            students.AddRange(await db.Students.AsNoTracking().Where(s => missing.Contains(s.Id)).ToListAsync());

        var rows = students.OrderBy(s => s.FullName)
            .Select(s => results.TryGetValue(s.Id, out var r)
                ? new ExamResultRowDto(s.Id, s.Code, s.FullName, r.Score, r.Notes)
                : new ExamResultRowDto(s.Id, s.Code, s.FullName, null, null))
            .ToList();
        return new ExamSheetDto(exam, rows);
    }

    [HttpPost]
    public async Task<ActionResult<ExamDto>> Create(ExamUpsert req)
    {
        _ = await db.Groups.FindAsync(req.GroupId) ?? throw AppException.NotFound("المجموعة");
        var exam = new Exam();
        Apply(exam, req);
        db.Exams.Add(exam);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = exam.Id }, await Get(exam.Id));
    }

    [HttpPut("{id:int}")]
    public async Task<ExamDto> Update(int id, ExamUpsert req)
    {
        var exam = await db.Exams.FindAsync(id) ?? throw AppException.NotFound("الامتحان");
        if (req.GroupId != exam.GroupId && await db.ExamResults.AnyAsync(r => r.ExamId == id))
            throw new AppException("لا يمكن تغيير مجموعة امتحان تم رصد درجاته");
        if (await db.ExamResults.AnyAsync(r => r.ExamId == id && r.Score > req.MaxScore))
            throw new AppException("توجد درجات أكبر من الدرجة النهائية الجديدة");
        Apply(exam, req);
        await db.SaveChangesAsync();
        return await Get(id);
    }

    [HttpPut("{id:int}/results")]
    public async Task<ExamSheetDto> SaveResults(int id, SaveExamResultsRequest req)
    {
        var exam = await db.Exams.FindAsync(id) ?? throw AppException.NotFound("الامتحان");
        var invalid = req.Items.FirstOrDefault(i => i.Score < 0 || i.Score > exam.MaxScore);
        if (invalid is not null)
            throw new AppException($"الدرجة يجب أن تكون بين 0 و {exam.MaxScore:0.##}");

        var existing = await db.ExamResults.Where(r => r.ExamId == id).ToDictionaryAsync(r => r.StudentId);
        foreach (var item in req.Items.GroupBy(i => i.StudentId).Select(g => g.Last()))
        {
            if (existing.TryGetValue(item.StudentId, out var r))
            {
                r.Score = item.Score;
                r.Notes = item.Notes;
            }
            else if (item.Score.HasValue || !string.IsNullOrWhiteSpace(item.Notes))
            {
                db.ExamResults.Add(new ExamResult { ExamId = id, StudentId = item.StudentId, Score = item.Score, Notes = item.Notes });
            }
        }
        await db.SaveChangesAsync();
        return await Sheet(id);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var exam = await db.Exams.FindAsync(id) ?? throw AppException.NotFound("الامتحان");
        db.Exams.Remove(exam);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static void Apply(Exam e, ExamUpsert r)
    {
        e.GroupId = r.GroupId;
        e.Title = r.Title.Trim();
        e.Date = r.Date;
        e.MaxScore = r.MaxScore;
        e.Notes = r.Notes;
    }
}
