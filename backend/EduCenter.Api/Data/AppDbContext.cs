using EduCenter.Api.Entities;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Teacher> Teachers => Set<Teacher>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<StudyGroup> Groups => Set<StudyGroup>();
    public DbSet<GroupStudent> GroupStudents => Set<GroupStudent>();
    public DbSet<ClassSession> Sessions => Set<ClassSession>();
    public DbSet<Attendance> Attendances => Set<Attendance>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<Exam> Exams => Set<Exam>();
    public DbSet<ExamResult> ExamResults => Set<ExamResult>();

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        // SQLite cannot aggregate/sort decimals, so store them as REAL there.
        // SQL Server keeps a proper decimal(18,2).
        if (Database.IsSqlite())
            builder.Properties<decimal>().HaveConversion<double>();
        else
            builder.Properties<decimal>().HavePrecision(18, 2);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<AppUser>(e =>
        {
            e.HasIndex(x => x.UserName).IsUnique();
            e.Property(x => x.UserName).HasMaxLength(50).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Phone).HasMaxLength(30);
        });

        b.Entity<Teacher>(e =>
        {
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Phone).HasMaxLength(30);
            e.Property(x => x.Subject).HasMaxLength(100);
            e.Property(x => x.Notes).HasMaxLength(500);
        });

        b.Entity<Student>(e =>
        {
            e.HasIndex(x => x.Code).IsUnique();
            e.HasIndex(x => x.Phone);
            e.Property(x => x.Code).HasMaxLength(20).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(150).IsRequired();
            e.Property(x => x.Phone).HasMaxLength(30);
            e.Property(x => x.ParentPhone).HasMaxLength(30);
            e.Property(x => x.GradeLevel).HasMaxLength(100);
            e.Property(x => x.School).HasMaxLength(150);
            e.Property(x => x.Address).HasMaxLength(250);
            e.Property(x => x.Notes).HasMaxLength(500);
        });

        b.Entity<StudyGroup>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150).IsRequired();
            e.Property(x => x.Subject).HasMaxLength(100);
            e.Property(x => x.GradeLevel).HasMaxLength(100);
            e.Property(x => x.ScheduleDays).HasMaxLength(150);
            e.Property(x => x.Room).HasMaxLength(50);
            e.HasOne(x => x.Teacher).WithMany(t => t.Groups)
                .HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<GroupStudent>(e =>
        {
            e.HasIndex(x => new { x.GroupId, x.StudentId }).IsUnique();
            e.HasOne(x => x.Group).WithMany(g => g.Enrollments)
                .HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Student).WithMany(s => s.Enrollments)
                .HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ClassSession>(e =>
        {
            e.HasIndex(x => new { x.GroupId, x.Date }).IsUnique();
            e.Property(x => x.Topic).HasMaxLength(250);
            e.HasOne(x => x.Group).WithMany(g => g.Sessions)
                .HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Attendance>(e =>
        {
            e.HasIndex(x => new { x.SessionId, x.StudentId }).IsUnique();
            e.Property(x => x.Notes).HasMaxLength(250);
            e.HasOne(x => x.Session).WithMany(s => s.Attendances)
                .HasForeignKey(x => x.SessionId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Student).WithMany()
                .HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Payment>(e =>
        {
            e.HasIndex(x => x.ReceiptNo).IsUnique();
            // One subscription payment per student / group / month.
            e.HasIndex(x => new { x.StudentId, x.GroupId, x.Year, x.Month }).IsUnique();
            e.Property(x => x.ReceiptNo).HasMaxLength(30).IsRequired();
            e.Property(x => x.Notes).HasMaxLength(250);
            e.HasOne(x => x.Student).WithMany(s => s.Payments)
                .HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Group).WithMany()
                .HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ReceivedBy).WithMany()
                .HasForeignKey(x => x.ReceivedById).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<Expense>(e =>
        {
            e.Property(x => x.Description).HasMaxLength(250).IsRequired();
            e.HasIndex(x => x.Date);
            e.HasOne(x => x.Teacher).WithMany()
                .HasForeignKey(x => x.TeacherId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(x => x.CreatedBy).WithMany()
                .HasForeignKey(x => x.CreatedById).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<Exam>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(150).IsRequired();
            e.Property(x => x.Notes).HasMaxLength(500);
            e.HasOne(x => x.Group).WithMany(g => g.Exams)
                .HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ExamResult>(e =>
        {
            e.HasIndex(x => new { x.ExamId, x.StudentId }).IsUnique();
            e.Property(x => x.Notes).HasMaxLength(250);
            e.HasOne(x => x.Exam).WithMany(x => x.Results)
                .HasForeignKey(x => x.ExamId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Student).WithMany()
                .HasForeignKey(x => x.StudentId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
