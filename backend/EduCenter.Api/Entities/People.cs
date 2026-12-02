namespace EduCenter.Api.Entities;

public class Teacher
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    /// <summary>Teacher share of collected fees, in percent (0-100).</summary>
    public decimal SharePercentage { get; set; }
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;

    public ICollection<StudyGroup> Groups { get; set; } = new List<StudyGroup>();
}

public class Student
{
    public int Id { get; set; }
    /// <summary>Human-friendly code printed on cards/receipts, e.g. ST-00012.</summary>
    public string Code { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? ParentPhone { get; set; }
    public string GradeLevel { get; set; } = string.Empty;
    public string? School { get; set; }
    public string? Address { get; set; }
    public string? Notes { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;

    public ICollection<GroupStudent> Enrollments { get; set; } = new List<GroupStudent>();
    public ICollection<Payment> Payments { get; set; } = new List<Payment>();
}
