namespace EduCenter.Api.Entities;

public class Exam
{
    public int Id { get; set; }
    public int GroupId { get; set; }
    public StudyGroup? Group { get; set; }
    public string Title { get; set; } = string.Empty;
    public DateOnly Date { get; set; }
    public decimal MaxScore { get; set; } = 100;
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;

    public ICollection<ExamResult> Results { get; set; } = new List<ExamResult>();
}

public class ExamResult
{
    public int Id { get; set; }
    public int ExamId { get; set; }
    public Exam? Exam { get; set; }
    public int StudentId { get; set; }
    public Student? Student { get; set; }
    /// <summary>Null means the student did not sit the exam.</summary>
    public decimal? Score { get; set; }
    public string? Notes { get; set; }
}
