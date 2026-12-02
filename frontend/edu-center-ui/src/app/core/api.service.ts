import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import {
  AttendanceRow, AttendanceSheet, AttendanceStatus, Dashboard, Exam, ExamSheet, Expense, FinancialReport, Group,
  GroupDetails, PagedResult, Payment, Session, Student, StudentDetails, Teacher, UnpaidStudent, User
} from './models';

type Query = Record<string, string | number | boolean | null | undefined>;

function params(q: Query = {}): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
  }
  return p;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  private get<T>(url: string, q?: Query) { return this.http.get<T>(`${this.base}/${url}`, { params: params(q) }); }
  private post<T>(url: string, body: unknown) { return this.http.post<T>(`${this.base}/${url}`, body); }
  private put<T>(url: string, body: unknown) { return this.http.put<T>(`${this.base}/${url}`, body); }
  private del(url: string) { return this.http.delete<void>(`${this.base}/${url}`); }

  // Dashboard & reports
  dashboard() { return this.get<Dashboard>('dashboard'); }
  financialReport(from?: string, to?: string) { return this.get<FinancialReport>('reports/financial', { from, to }); }

  // Users
  users() { return this.get<User[]>('users'); }
  createUser(body: unknown) { return this.post<User>('users', body); }
  updateUser(id: number, body: unknown) { return this.put<User>(`users/${id}`, body); }
  resetPassword(id: number, newPassword: string) { return this.post<void>(`users/${id}/reset-password`, { newPassword }); }
  deleteUser(id: number) { return this.del(`users/${id}`); }

  // Teachers
  teachers(q?: Query) { return this.get<Teacher[]>('teachers', q); }
  createTeacher(body: unknown) { return this.post<Teacher>('teachers', body); }
  updateTeacher(id: number, body: unknown) { return this.put<Teacher>(`teachers/${id}`, body); }
  deleteTeacher(id: number) { return this.del(`teachers/${id}`); }

  // Students
  students(q?: Query) { return this.get<PagedResult<Student>>('students', q); }
  gradeLevels() { return this.get<string[]>('students/grade-levels'); }
  student(id: number) { return this.get<Student>(`students/${id}`); }
  studentDetails(id: number) { return this.get<StudentDetails>(`students/${id}/details`); }
  studentByCode(code: string) { return this.get<Student>(`students/by-code/${encodeURIComponent(code)}`); }
  createStudent(body: unknown) { return this.post<Student>('students', body); }
  updateStudent(id: number, body: unknown) { return this.put<Student>(`students/${id}`, body); }
  deleteStudent(id: number) { return this.del(`students/${id}`); }

  // Groups
  groups(q?: Query) { return this.get<Group[]>('groups', q); }
  todayGroups() { return this.get<Group[]>('groups/today'); }
  groupDetails(id: number) { return this.get<GroupDetails>(`groups/${id}/details`); }
  createGroup(body: unknown) { return this.post<Group>('groups', body); }
  updateGroup(id: number, body: unknown) { return this.put<Group>(`groups/${id}`, body); }
  deleteGroup(id: number) { return this.del(`groups/${id}`); }
  enroll(groupId: number, studentId: number) { return this.post<void>(`groups/${groupId}/students`, { studentId }); }
  unenroll(groupId: number, studentId: number) { return this.del(`groups/${groupId}/students/${studentId}`); }

  // Sessions & attendance
  sessions(q?: Query) { return this.get<Session[]>('sessions', q); }
  createSession(groupId: number, date: string, topic?: string) { return this.post<Session>('sessions', { groupId, date, topic }); }
  attendanceSheet(id: number) { return this.get<AttendanceSheet>(`sessions/${id}`); }
  saveAttendance(id: number, items: { studentId: number; status: AttendanceStatus; notes?: string | null }[]) {
    return this.put<AttendanceSheet>(`sessions/${id}/attendance`, { items });
  }
  quickAttendance(sessionId: number, studentCode: string) {
    return this.post<AttendanceRow>('sessions/quick-attendance', { sessionId, studentCode });
  }
  deleteSession(id: number) { return this.del(`sessions/${id}`); }

  // Payments
  payments(q?: Query) { return this.get<PagedResult<Payment>>('payments', q); }
  unpaid(q?: Query) { return this.get<UnpaidStudent[]>('payments/unpaid', q); }
  createPayment(body: unknown) { return this.post<Payment>('payments', body); }
  deletePayment(id: number) { return this.del(`payments/${id}`); }

  // Expenses
  expenses(q?: Query) { return this.get<Expense[]>('expenses', q); }
  createExpense(body: unknown) { return this.post<Expense>('expenses', body); }
  updateExpense(id: number, body: unknown) { return this.put<Expense>(`expenses/${id}`, body); }
  deleteExpense(id: number) { return this.del(`expenses/${id}`); }

  // Exams
  exams(q?: Query) { return this.get<Exam[]>('exams', q); }
  createExam(body: unknown) { return this.post<Exam>('exams', body); }
  updateExam(id: number, body: unknown) { return this.put<Exam>(`exams/${id}`, body); }
  deleteExam(id: number) { return this.del(`exams/${id}`); }
  examSheet(id: number) { return this.get<ExamSheet>(`exams/${id}/results`); }
  saveExamResults(id: number, items: { studentId: number; score?: number | null; notes?: string | null }[]) {
    return this.put<ExamSheet>(`exams/${id}/results`, { items });
  }
}
