using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

/// <summary>Center expenses (Admin only).</summary>
[ApiController]
[Route("api/expenses")]
[Authorize(Roles = Roles.Admin)]
public class ExpensesController(AppDbContext db) : ControllerBase
{
    private static IQueryable<ExpenseDto> Project(IQueryable<Expense> q) => q.Select(e => new ExpenseDto(
        e.Id, e.Category, e.Description, e.Amount, e.Date, e.TeacherId,
        e.Teacher != null ? e.Teacher.FullName : null,
        e.CreatedBy != null ? e.CreatedBy.FullName : null));

    [HttpGet]
    public async Task<IEnumerable<ExpenseDto>> GetAll(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] ExpenseCategory? category, [FromQuery] string? search)
    {
        var q = db.Expenses.AsNoTracking();
        if (from.HasValue) q = q.Where(e => e.Date >= from);
        if (to.HasValue) q = q.Where(e => e.Date <= to);
        if (category.HasValue) q = q.Where(e => e.Category == category);
        if (!string.IsNullOrWhiteSpace(search)) q = q.Where(e => e.Description.Contains(search));
        return await Project(q.OrderByDescending(e => e.Date).ThenByDescending(e => e.Id).Take(500)).ToListAsync();
    }

    [HttpGet("{id:int}")]
    public async Task<ExpenseDto> Get(int id) =>
        await Project(db.Expenses.AsNoTracking().Where(e => e.Id == id)).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("المصروف");

    [HttpPost]
    public async Task<ActionResult<ExpenseDto>> Create(ExpenseUpsert req)
    {
        await Validate(req);
        var e = new Expense { CreatedById = User.GetUserId() };
        Apply(e, req);
        db.Expenses.Add(e);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(Get), new { id = e.Id }, await Get(e.Id));
    }

    [HttpPut("{id:int}")]
    public async Task<ExpenseDto> Update(int id, ExpenseUpsert req)
    {
        var e = await db.Expenses.FindAsync(id) ?? throw AppException.NotFound("المصروف");
        await Validate(req);
        Apply(e, req);
        await db.SaveChangesAsync();
        return await Get(id);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var e = await db.Expenses.FindAsync(id) ?? throw AppException.NotFound("المصروف");
        db.Expenses.Remove(e);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task Validate(ExpenseUpsert r)
    {
        if (r.Category == ExpenseCategory.TeacherPayment && r.TeacherId is null)
            throw new AppException("اختر المدرس لمصروف مستحقات المدرسين");
        if (r.TeacherId.HasValue && !await db.Teachers.AnyAsync(t => t.Id == r.TeacherId))
            throw AppException.NotFound("المدرس");
    }

    private static void Apply(Expense e, ExpenseUpsert r)
    {
        e.Category = r.Category;
        e.Description = r.Description.Trim();
        e.Amount = r.Amount;
        e.Date = r.Date;
        e.TeacherId = r.Category == ExpenseCategory.TeacherPayment ? r.TeacherId : null;
    }
}
