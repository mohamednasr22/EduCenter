using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

[ApiController]
[Route("api/teachers")]
[Authorize(Roles = Roles.Any)]
public class TeachersController(AppDbContext db) : ControllerBase
{
    private static IQueryable<TeacherDto> Project(IQueryable<Teacher> q) => q.Select(t => new TeacherDto(
        t.Id, t.FullName, t.Phone, t.Subject, t.SharePercentage, t.Notes, t.IsActive,
        t.Groups.Count(g => g.IsActive),
        t.Groups.Where(g => g.IsActive).SelectMany(g => g.Enrollments).Count(e => e.IsActive)));

    [HttpGet]
    public async Task<IEnumerable<TeacherDto>> GetAll([FromQuery] string? search, [FromQuery] bool? active)
    {
        var q = db.Teachers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(t => t.FullName.Contains(search) || t.Phone.Contains(search) || t.Subject.Contains(search));
        if (active.HasValue) q = q.Where(t => t.IsActive == active);
        return await Project(q.OrderBy(t => t.FullName)).ToListAsync();
    }

    [HttpGet("{id:int}")]
    public async Task<TeacherDto> Get(int id) =>
        await Project(db.Teachers.AsNoTracking().Where(t => t.Id == id)).FirstOrDefaultAsync() ?? throw AppException.NotFound("المدرس");

    [HttpPost]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<TeacherDto>> Create(TeacherUpsert req)
    {
        var t = new Teacher();
        Apply(t, req);
        db.Teachers.Add(t);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = t.Id }, await Get(t.Id));
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<TeacherDto> Update(int id, TeacherUpsert req)
    {
        var t = await db.Teachers.FindAsync(id) ?? throw AppException.NotFound("المدرس");
        Apply(t, req);
        await db.SaveChangesAsync();
        return await Get(id);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var t = await db.Teachers.FindAsync(id) ?? throw AppException.NotFound("المدرس");
        if (await db.Groups.AnyAsync(g => g.TeacherId == id))
            throw new AppException("لا يمكن حذف مدرس له مجموعات، يمكنك إيقافه بدلاً من ذلك");
        db.Teachers.Remove(t);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static void Apply(Teacher t, TeacherUpsert r)
    {
        t.FullName = r.FullName.Trim();
        t.Phone = r.Phone.Trim();
        t.Subject = r.Subject.Trim();
        t.SharePercentage = r.SharePercentage;
        t.Notes = r.Notes;
        t.IsActive = r.IsActive;
    }
}
