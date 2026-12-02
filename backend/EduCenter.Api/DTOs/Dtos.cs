using System.ComponentModel.DataAnnotations;
using EduCenter.Api.Entities;

namespace EduCenter.Api.DTOs;

public record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

// ---------- Auth / Users ----------
public record LoginRequest([Required] string UserName, [Required] string Password);
public record LoginResponse(string Token, DateTime ExpiresAt, UserDto User);
public record ChangePasswordRequest([Required] string CurrentPassword, [Required, MinLength(6)] string NewPassword);

public record UserDto(int Id, string FullName, string UserName, string? Phone, UserRole Role, bool IsActive,
    DateTime CreatedAt, DateTime? LastLoginAt);

public record CreateUserRequest(
    [Required, MaxLength(150)] string FullName,
    [Required, MaxLength(50)] string UserName,
    [Required, MinLength(6)] string Password,
    string? Phone,
    UserRole Role);

public record UpdateUserRequest(
    [Required, MaxLength(150)] string FullName,
    string? Phone,
    UserRole Role,
    bool IsActive);

public record ResetPasswordRequest([Required, MinLength(6)] string NewPassword);

// ---------- Teachers ----------
public record TeacherDto(int Id, string FullName, string Phone, string Subject, decimal SharePercentage,
    string? Notes, bool IsActive, int GroupsCount, int StudentsCount);

public record TeacherUpsert(
    [Required, MaxLength(150)] string FullName,
    [Required, MaxLength(30)] string Phone,
    [Required, MaxLength(100)] string Subject,
    [Range(0, 100)] decimal SharePercentage,
    string? Notes,
    bool IsActive = true);

// ---------- Students ----------
public record StudentDto(int Id, string Code, string FullName, string Phone, string? ParentPhone, string GradeLevel,
    string? School, string? Address, string? Notes, bool IsActive, DateTime CreatedAt, int GroupsCount);

public record StudentUpsert(
    [Required, MaxLength(150)] string FullName,
    [Required, MaxLength(30)] string Phone,
    string? ParentPhone,
    [Required, MaxLength(100)] string GradeLevel,
    string? School,
    string? Address,
    string? Notes,
    bool IsActive = true,
    int[]? GroupIds = null);

public record StudentGroupDto(int GroupId, string GroupName, string Subject, string TeacherName, decimal MonthlyFee,
    DateTime JoinedAt, bool IsActive);

public record StudentDetailsDto(
    StudentDto Student,
    IReadOnlyList<StudentGroupDto> Groups,
    IReadOnlyList<PaymentDto> Payments,
    AttendanceSummaryDto Attendance,
    IReadOnlyList<StudentExamResultDto> Exams);

public record AttendanceSummaryDto(int Total, int Present, int Absent, int Late, int Excused, double Rate);
public record StudentExamResultDto(int ExamId, string Title, string GroupName, DateOnly Date, decimal MaxScore, decimal? Score);

// ---------- Groups ----------
public record GroupDto(int Id, string Name, int TeacherId, string TeacherName, string Subject, string GradeLevel,
    decimal MonthlyFee, int Capacity, string ScheduleDays, TimeOnly StartTime, TimeOnly EndTime, string? Room,
    bool IsActive, int StudentsCount);

public record GroupUpsert(
    [Required, MaxLength(150)] string Name,
    [Range(1, int.MaxValue)] int TeacherId,
    [Required, MaxLength(100)] string Subject,
    [Required, MaxLength(100)] string GradeLevel,
    [Range(0, 1_000_000)] decimal MonthlyFee,
    [Range(1, 1000)] int Capacity,
    [Required] string ScheduleDays,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Room,
    bool IsActive = true);

public record GroupStudentDto(int StudentId, string Code, string FullName, string Phone, string? ParentPhone,
    DateTime JoinedAt, bool PaidCurrentMonth);

public record GroupDetailsDto(GroupDto Group, IReadOnlyList<GroupStudentDto> Students,
    IReadOnlyList<SessionDto> RecentSessions, IReadOnlyList<ExamDto> Exams);

public record EnrollRequest([Range(1, int.MaxValue)] int StudentId);

// ---------- Sessions & Attendance ----------
public record SessionDto(int Id, int GroupId, string GroupName, DateOnly Date, string? Topic,
    int PresentCount, int AbsentCount, int TotalStudents);

public record CreateSessionRequest([Range(1, int.MaxValue)] int GroupId, DateOnly Date, string? Topic);

public record AttendanceRowDto(int StudentId, string Code, string FullName, string Phone, string? ParentPhone,
    AttendanceStatus? Status, string? Notes);

public record AttendanceSheetDto(SessionDto Session, IReadOnlyList<AttendanceRowDto> Rows);

public record AttendanceItem(int StudentId, AttendanceStatus Status, string? Notes);
public record SaveAttendanceRequest([Required] List<AttendanceItem> Items);

public record QuickAttendanceRequest([Required] string StudentCode, [Range(1, int.MaxValue)] int SessionId);

// ---------- Payments ----------
public record PaymentDto(int Id, string ReceiptNo, int StudentId, string StudentName, string StudentCode,
    int GroupId, string GroupName, int Year, int Month, decimal Amount, decimal Discount, PaymentMethod Method,
    DateTime PaidAt, string? ReceivedBy, string? Notes);

public record CreatePaymentRequest(
    [Range(1, int.MaxValue)] int StudentId,
    [Range(1, int.MaxValue)] int GroupId,
    [Range(2000, 2100)] int Year,
    [Range(1, 12)] int Month,
    [Range(0, 1_000_000)] decimal Amount,
    [Range(0, 1_000_000)] decimal Discount,
    PaymentMethod Method,
    string? Notes);

public record UnpaidStudentDto(int StudentId, string Code, string FullName, string Phone, string? ParentPhone,
    int GroupId, string GroupName, decimal MonthlyFee);

// ---------- Expenses ----------
public record ExpenseDto(int Id, ExpenseCategory Category, string Description, decimal Amount, DateOnly Date,
    int? TeacherId, string? TeacherName, string? CreatedBy);

public record ExpenseUpsert(
    ExpenseCategory Category,
    [Required, MaxLength(250)] string Description,
    [Range(0.01, 10_000_000)] decimal Amount,
    DateOnly Date,
    int? TeacherId);

// ---------- Exams ----------
public record ExamDto(int Id, int GroupId, string GroupName, string Title, DateOnly Date, decimal MaxScore,
    string? Notes, int ResultsCount, decimal? Average);

public record ExamUpsert(
    [Range(1, int.MaxValue)] int GroupId,
    [Required, MaxLength(150)] string Title,
    DateOnly Date,
    [Range(1, 1000)] decimal MaxScore,
    string? Notes);

public record ExamResultRowDto(int StudentId, string Code, string FullName, decimal? Score, string? Notes);
public record ExamSheetDto(ExamDto Exam, IReadOnlyList<ExamResultRowDto> Rows);
public record ExamResultItem(int StudentId, decimal? Score, string? Notes);
public record SaveExamResultsRequest([Required] List<ExamResultItem> Items);

// ---------- Dashboard & Reports ----------
public record MonthlyPointDto(int Year, int Month, decimal Income, decimal Expenses);

public record DashboardDto(
    int StudentsCount,
    int TeachersCount,
    int GroupsCount,
    int TodaySessions,
    int TodayAttendance,
    int UnpaidThisMonth,
    decimal? IncomeThisMonth,
    decimal? ExpensesThisMonth,
    decimal? NetThisMonth,
    IReadOnlyList<MonthlyPointDto>? Last6Months,
    IReadOnlyList<PaymentDto> RecentPayments,
    IReadOnlyList<GroupDto> TodayGroups);

public record GroupIncomeDto(int GroupId, string GroupName, string TeacherName, int PaymentsCount, decimal Income);
public record CategoryExpenseDto(ExpenseCategory Category, decimal Total);
public record TeacherShareDto(int TeacherId, string TeacherName, decimal SharePercentage, decimal Income,
    decimal Share, decimal PaidToTeacher, decimal Remaining);

public record FinancialReportDto(DateOnly From, DateOnly To, decimal TotalIncome, decimal TotalExpenses, decimal Net,
    IReadOnlyList<GroupIncomeDto> IncomeByGroup, IReadOnlyList<CategoryExpenseDto> ExpensesByCategory,
    IReadOnlyList<TeacherShareDto> TeacherShares);
