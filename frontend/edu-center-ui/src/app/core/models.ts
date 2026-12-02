export type UserRole = 'Admin' | 'Employee';
export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';
export type PaymentMethod = 'Cash' | 'Card' | 'Wallet' | 'BankTransfer';
export type ExpenseCategory =
  | 'Rent' | 'Salaries' | 'Utilities' | 'Supplies' | 'Maintenance' | 'TeacherPayment' | 'Marketing' | 'Other';

export interface PagedResult<T> { items: T[]; total: number; page: number; pageSize: number; }

export interface User {
  id: number; fullName: string; userName: string; phone?: string | null; role: UserRole;
  isActive: boolean; createdAt: string; lastLoginAt?: string | null;
}
export interface LoginResponse { token: string; expiresAt: string; user: User; }

export interface Teacher {
  id: number; fullName: string; phone: string; subject: string; sharePercentage: number;
  notes?: string | null; isActive: boolean; groupsCount: number; studentsCount: number;
}

export interface Student {
  id: number; code: string; fullName: string; phone: string; parentPhone?: string | null; gradeLevel: string;
  school?: string | null; address?: string | null; notes?: string | null; isActive: boolean; createdAt: string;
  groupsCount: number;
}

export interface StudentGroup {
  groupId: number; groupName: string; subject: string; teacherName: string; monthlyFee: number;
  joinedAt: string; isActive: boolean;
}
export interface AttendanceSummary { total: number; present: number; absent: number; late: number; excused: number; rate: number; }
export interface StudentExamResult { examId: number; title: string; groupName: string; date: string; maxScore: number; score?: number | null; }
export interface StudentDetails {
  student: Student; groups: StudentGroup[]; payments: Payment[]; attendance: AttendanceSummary; exams: StudentExamResult[];
}

export interface Group {
  id: number; name: string; teacherId: number; teacherName: string; subject: string; gradeLevel: string;
  monthlyFee: number; capacity: number; scheduleDays: string; startTime: string; endTime: string;
  room?: string | null; isActive: boolean; studentsCount: number;
}
export interface GroupStudent {
  studentId: number; code: string; fullName: string; phone: string; parentPhone?: string | null;
  joinedAt: string; paidCurrentMonth: boolean;
}
export interface GroupDetails { group: Group; students: GroupStudent[]; recentSessions: Session[]; exams: Exam[]; }

export interface Session {
  id: number; groupId: number; groupName: string; date: string; topic?: string | null;
  presentCount: number; absentCount: number; totalStudents: number;
}
export interface AttendanceRow {
  studentId: number; code: string; fullName: string; phone: string; parentPhone?: string | null;
  status?: AttendanceStatus | null; notes?: string | null;
}
export interface AttendanceSheet { session: Session; rows: AttendanceRow[]; }

export interface Payment {
  id: number; receiptNo: string; studentId: number; studentName: string; studentCode: string; groupId: number;
  groupName: string; year: number; month: number; amount: number; discount: number; method: PaymentMethod;
  paidAt: string; receivedBy?: string | null; notes?: string | null;
}
export interface UnpaidStudent {
  studentId: number; code: string; fullName: string; phone: string; parentPhone?: string | null;
  groupId: number; groupName: string; monthlyFee: number;
}

export interface Expense {
  id: number; category: ExpenseCategory; description: string; amount: number; date: string;
  teacherId?: number | null; teacherName?: string | null; createdBy?: string | null;
}

export interface Exam {
  id: number; groupId: number; groupName: string; title: string; date: string; maxScore: number;
  notes?: string | null; resultsCount: number; average?: number | null;
}
export interface ExamResultRow { studentId: number; code: string; fullName: string; score?: number | null; notes?: string | null; }
export interface ExamSheet { exam: Exam; rows: ExamResultRow[]; }

export interface MonthlyPoint { year: number; month: number; income: number; expenses: number; }
export interface Dashboard {
  studentsCount: number; teachersCount: number; groupsCount: number; todaySessions: number; todayAttendance: number;
  unpaidThisMonth: number; incomeThisMonth?: number | null; expensesThisMonth?: number | null; netThisMonth?: number | null;
  last6Months?: MonthlyPoint[] | null; recentPayments: Payment[]; todayGroups: Group[];
}

export interface FinancialReport {
  from: string; to: string; totalIncome: number; totalExpenses: number; net: number;
  incomeByGroup: { groupId: number; groupName: string; teacherName: string; paymentsCount: number; income: number }[];
  expensesByCategory: { category: ExpenseCategory; total: number }[];
  teacherShares: {
    teacherId: number; teacherName: string; sharePercentage: number; income: number; share: number;
    paidToTeacher: number; remaining: number;
  }[];
}
