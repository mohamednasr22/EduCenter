namespace EduCenter.Api.Entities;

public enum UserRole
{
    Admin = 1,
    Employee = 2
}

public enum AttendanceStatus
{
    Present = 1,
    Absent = 2,
    Late = 3,
    Excused = 4
}

public enum PaymentMethod
{
    Cash = 1,
    Card = 2,
    Wallet = 3,
    BankTransfer = 4
}

public enum ExpenseCategory
{
    Rent = 1,
    Salaries = 2,
    Utilities = 3,
    Supplies = 4,
    Maintenance = 5,
    TeacherPayment = 6,
    Marketing = 7,
    Other = 99
}
