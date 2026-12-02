import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/http';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login.component').then(m => m.LoginComponent)
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'الرئيسية', loadComponent: () => import('./pages/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'students', title: 'الطلاب', loadComponent: () => import('./pages/students.component').then(m => m.StudentsComponent) },
      { path: 'students/:id', title: 'ملف الطالب', loadComponent: () => import('./pages/student-details.component').then(m => m.StudentDetailsComponent) },
      { path: 'teachers', title: 'المدرسين', loadComponent: () => import('./pages/teachers.component').then(m => m.TeachersComponent) },
      { path: 'groups', title: 'المجموعات', loadComponent: () => import('./pages/groups.component').then(m => m.GroupsComponent) },
      { path: 'groups/:id', title: 'تفاصيل المجموعة', loadComponent: () => import('./pages/group-details.component').then(m => m.GroupDetailsComponent) },
      { path: 'attendance', title: 'الحضور والغياب', loadComponent: () => import('./pages/attendance.component').then(m => m.AttendanceComponent) },
      { path: 'payments', title: 'الاشتراكات', loadComponent: () => import('./pages/payments.component').then(m => m.PaymentsComponent) },
      { path: 'exams', title: 'الامتحانات', loadComponent: () => import('./pages/exams.component').then(m => m.ExamsComponent) },
      { path: 'expenses', title: 'المصروفات', canActivate: [adminGuard], loadComponent: () => import('./pages/expenses.component').then(m => m.ExpensesComponent) },
      { path: 'reports', title: 'التقارير', canActivate: [adminGuard], loadComponent: () => import('./pages/reports.component').then(m => m.ReportsComponent) },
      { path: 'users', title: 'المستخدمين', canActivate: [adminGuard], loadComponent: () => import('./pages/users.component').then(m => m.UsersComponent) },
      { path: 'profile', title: 'حسابي', loadComponent: () => import('./pages/profile.component').then(m => m.ProfileComponent) }
    ]
  },
  { path: '**', redirectTo: '' }
];
