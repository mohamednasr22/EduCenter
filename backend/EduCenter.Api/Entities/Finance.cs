namespace EduCenter.Api.Entities;

/// <summary>A monthly subscription payment from a student for a group.</summary>
public class Payment
{
    public int Id { get; set; }
    public string ReceiptNo { get; set; } = string.Empty;
    public int StudentId { get; set; }
    public Student? Student { get; set; }
    public int GroupId { get; set; }
    public StudyGroup? Group { get; set; }
    public int Year { get; set; }
    public int Month { get; set; }
    public decimal Amount { get; set; }
    public decimal Discount { get; set; }
    public PaymentMethod Method { get; set; } = PaymentMethod.Cash;
    public DateTime PaidAt { get; set; } = DateTime.Now;
    public int? ReceivedById { get; set; }
    public AppUser? ReceivedBy { get; set; }
    public string? Notes { get; set; }
}

public class Expense
{
    public int Id { get; set; }
    public ExpenseCategory Category { get; set; }
    public string Description { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public DateOnly Date { get; set; }
    public int? TeacherId { get; set; }
    public Teacher? Teacher { get; set; }
    public int? CreatedById { get; set; }
    public AppUser? CreatedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;
}
