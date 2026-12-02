namespace EduCenter.Api.Entities;

/// <summary>A class/group taught by one teacher on a fixed weekly schedule.</summary>
public class StudyGroup
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int TeacherId { get; set; }
    public Teacher? Teacher { get; set; }
    public string Subject { get; set; } = string.Empty;
    public string GradeLevel { get; set; } = string.Empty;
    public decimal MonthlyFee { get; set; }
    public int Capacity { get; set; } = 30;
    /// <summary>Comma separated week days, e.g. "السبت,الثلاثاء".</summary>
    public string ScheduleDays { get; set; } = string.Empty;
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public string? Room { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.Now;

    public ICollection<GroupStudent> Enrollments { get; set; } = new List<GroupStudent>();
    public ICollection<ClassSession> Sessions { get; set; } = new List<ClassSession>();
    public ICollection<Exam> Exams { get; set; } = new List<Exam>();
}

/// <summary>Student enrollment in a group.</summary>
public class GroupStudent
{
    public int Id { get; set; }
    public int GroupId { get; set; }
    public StudyGroup? Group { get; set; }
    public int StudentId { get; set; }
    public Student? Student { get; set; }
    public DateTime JoinedAt { get; set; } = DateTime.Now;
    public bool IsActive { get; set; } = true;
}

/// <summary>A single lesson (حصة) held for a group on a given date.</summary>
public class ClassSession
{
    public int Id { get; set; }
    public int GroupId { get; set; }
    public StudyGroup? Group { get; set; }
    public DateOnly Date { get; set; }
    public string? Topic { get; set; }
    public int? CreatedById { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.Now;

    public ICollection<Attendance> Attendances { get; set; } = new List<Attendance>();
}

public class Attendance
{
    public int Id { get; set; }
    public int SessionId { get; set; }
    public ClassSession? Session { get; set; }
    public int StudentId { get; set; }
    public Student? Student { get; set; }
    public AttendanceStatus Status { get; set; }
    public string? Notes { get; set; }
    public DateTime RecordedAt { get; set; } = DateTime.Now;
}
