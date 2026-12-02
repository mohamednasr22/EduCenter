import { AttendanceStatus, ExpenseCategory, PaymentMethod, UserRole } from './models';

export const ROLE_LABELS: Record<UserRole, string> = { Admin: 'مدير النظام', Employee: 'موظف' };

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  Present: 'حاضر', Absent: 'غائب', Late: 'متأخر', Excused: 'بعذر'
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  Cash: 'نقدي', Card: 'بطاقة', Wallet: 'محفظة إلكترونية', BankTransfer: 'تحويل بنكي'
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  Rent: 'إيجار', Salaries: 'رواتب', Utilities: 'مرافق (كهرباء/مياه/إنترنت)', Supplies: 'أدوات ومستلزمات',
  Maintenance: 'صيانة', TeacherPayment: 'مستحقات مدرسين', Marketing: 'دعاية وتسويق', Other: 'أخرى'
};

export const WEEK_DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

export const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export const GRADE_LEVELS = [
  'الصف الأول الابتدائي', 'الصف الثاني الابتدائي', 'الصف الثالث الابتدائي', 'الصف الرابع الابتدائي',
  'الصف الخامس الابتدائي', 'الصف السادس الابتدائي', 'الصف الأول الإعدادي', 'الصف الثاني الإعدادي',
  'الصف الثالث الإعدادي', 'الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'
];

export function entries<K extends string>(rec: Record<K, string>): { value: K; label: string }[] {
  return (Object.keys(rec) as K[]).map(value => ({ value, label: rec[value] }));
}

/** Local date as yyyy-MM-dd (avoids UTC shift of toISOString). */
export function todayIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function formatTime(t?: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}
