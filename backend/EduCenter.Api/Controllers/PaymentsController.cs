using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

/// <summary>Monthly subscriptions (الاشتراكات) collected from students.</summary>
[ApiController]
[Route("api/payments")]
[Authorize(Roles = Roles.Any)]
public class PaymentsController(AppDbContext db) : ControllerBase
{
    internal static IQueryable<PaymentDto> Project(IQueryable<Payment> q) => q.Select(p => new PaymentDto(
        p.Id, p.ReceiptNo, p.StudentId, p.Student!.FullName, p.Student.Code, p.GroupId, p.Group!.Name,
        p.Year, p.Month, p.Amount, p.Discount, p.Method, p.PaidAt,
        p.ReceivedBy != null ? p.ReceivedBy.FullName : null, p.Notes));

    [HttpGet]
    public async Task<PagedResult<PaymentDto>> GetAll(
        [FromQuery] string? search, [FromQuery] int? studentId, [FromQuery] int? groupId,
        [FromQuery] int? year, [FromQuery] int? month, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var q = db.Payments.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(p => p.ReceiptNo.Contains(search) || p.Student!.FullName.Contains(search) || p.Student.Code.Contains(search));
        if (studentId.HasValue) q = q.Where(p => p.StudentId == studentId);
        if (groupId.HasValue) q = q.Where(p => p.GroupId == groupId);
        if (year.HasValue) q = q.Where(p => p.Year == year);
        if (month.HasValue) q = q.Where(p => p.Month == month);
        if (from.HasValue)
        {
            var f = from.Value.ToDateTime(TimeOnly.MinValue);
            q = q.Where(p => p.PaidAt >= f);
        }
        if (to.HasValue)
        {
            var t = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue);
            q = q.Where(p => p.PaidAt < t);
        }

        var total = await q.CountAsync();
        var items = await Project(q.OrderByDescending(p => p.PaidAt).Skip((page - 1) * pageSize).Take(pageSize)).ToListAsync();
        return new PagedResult<PaymentDto>(items, total, page, pageSize);
    }

    [HttpGet("{id:int}")]
    public async Task<PaymentDto> Get(int id) =>
        await Project(db.Payments.AsNoTracking().Where(p => p.Id == id)).FirstOrDefaultAsync()
        ?? throw AppException.NotFound("الإيصال");

    /// <summary>Students enrolled in active groups who have not paid for the given month.</summary>
    [HttpGet("unpaid")]
    public async Task<IEnumerable<UnpaidStudentDto>> Unpaid([FromQuery] int? groupId, [FromQuery] int? year, [FromQuery] int? month)
    {
        var now = DateTime.Now;
        int y = year ?? now.Year, m = month ?? now.Month;

        var q = db.GroupStudents.AsNoTracking()
            .Where(e => e.IsActive && e.Group!.IsActive && e.Student!.IsActive)
            .Where(e => !db.Payments.Any(p => p.StudentId == e.StudentId && p.GroupId == e.GroupId && p.Year == y && p.Month == m));
        if (groupId.HasValue) q = q.Where(e => e.GroupId == groupId);

        return await q.OrderBy(e => e.Group!.Name).ThenBy(e => e.Student!.FullName)
            .Select(e => new UnpaidStudentDto(e.StudentId, e.Student!.Code, e.Student.FullName, e.Student.Phone,
                e.Student.ParentPhone, e.GroupId, e.Group!.Name, e.Group.MonthlyFee))
            .ToListAsync();
    }

    [HttpPost]
    public async Task<ActionResult<PaymentDto>> Create(CreatePaymentRequest req)
    {
        var enrollment = await db.GroupStudents.Include(e => e.Group).Include(e => e.Student)
            .FirstOrDefaultAsync(e => e.StudentId == req.StudentId && e.GroupId == req.GroupId)
            ?? throw new AppException("الطالب غير مسجل في هذه المجموعة");

        var duplicate = await db.Payments.Where(p => p.StudentId == req.StudentId && p.GroupId == req.GroupId
                                                     && p.Year == req.Year && p.Month == req.Month)
            .Select(p => p.ReceiptNo).FirstOrDefaultAsync();
        if (duplicate is not null)
            throw new AppException($"تم دفع اشتراك شهر {req.Month}/{req.Year} لهذه المجموعة مسبقاً (إيصال {duplicate})");

        if (req.Amount <= 0 && req.Discount <= 0)
            throw new AppException("المبلغ يجب أن يكون أكبر من صفر");

        var now = DateTime.Now;
        var payment = new Payment
        {
            ReceiptNo = $"TMP-{Guid.NewGuid():N}"[..20],
            StudentId = req.StudentId,
            GroupId = req.GroupId,
            Year = req.Year,
            Month = req.Month,
            Amount = req.Amount,
            Discount = req.Discount,
            Method = req.Method,
            Notes = req.Notes,
            PaidAt = now,
            ReceivedById = User.GetUserId()
        };
        db.Payments.Add(payment);
        await db.SaveChangesAsync();

        payment.ReceiptNo = $"R-{now:yyyyMM}-{payment.Id:D5}";
        await db.SaveChangesAsync();

        return CreatedAtAction(nameof(Get), new { id = payment.Id }, await Get(payment.Id));
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<IActionResult> Delete(int id)
    {
        var p = await db.Payments.FindAsync(id) ?? throw AppException.NotFound("الإيصال");
        db.Payments.Remove(p);
        await db.SaveChangesAsync();
        return NoContent();
    }
}
