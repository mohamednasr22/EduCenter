import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ROLE_LABELS, entries } from '../core/labels';
import { User, UserRole } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface UserForm { id?: number; fullName: string; userName: string; password: string; phone: string; role: UserRole; isActive: boolean; }

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule, ...SHARED],
  template: `
    <div class="card-x">
      <div class="card-x-header">
        <h3>حسابات النظام</h3>
        <span class="small text-muted">المدير: كل الصلاحيات · الموظف: الطلاب، الحضور، تحصيل الاشتراكات، الامتحانات</span>
        <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-person-plus"></i> مستخدم جديد</button>
      </div>
      <div class="table-responsive">
        <table class="table table-x">
          <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الصلاحية</th><th>الهاتف</th><th>آخر دخول</th><th>الحالة</th><th></th></tr></thead>
          <tbody>
            @for (u of items(); track u.id) {
              <tr>
                <td class="fw-semibold">{{ u.fullName }} @if (u.id === auth.user()?.id) { <span class="badge-soft badge-info">أنت</span> }</td>
                <td class="ltr text-end">{{ u.userName }}</td>
                <td><span class="badge-soft" [class.badge-warning]="u.role === 'Admin'" [class.badge-info]="u.role === 'Employee'">{{ u.role | label: 'role' }}</span></td>
                <td class="phone">{{ u.phone || '—' }}</td>
                <td class="small">{{ u.lastLoginAt | arDate: true }}</td>
                <td><span class="badge-soft" [class.badge-success]="u.isActive" [class.badge-muted]="!u.isActive">{{ u.isActive ? 'نشط' : 'موقوف' }}</span></td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-light icon-btn" title="تعديل" (click)="openEdit(u)"><i class="bi bi-pencil"></i></button>
                  <button class="btn btn-light icon-btn ms-1" title="إعادة تعيين كلمة المرور" (click)="resetFor.set(u); newPassword = ''"><i class="bi bi-key"></i></button>
                  @if (u.id !== auth.user()?.id) {
                    <button class="btn btn-light icon-btn ms-1 text-danger" title="حذف" (click)="remove(u)"><i class="bi bi-trash"></i></button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل مستخدم' : 'مستخدم جديد'" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="userForm" (ngSubmit)="save()">
          <div class="row g-3">
            <div class="col-12"><label class="form-label">الاسم *</label><input class="form-control" name="fullName" [(ngModel)]="f.fullName" required></div>
            <div class="col-md-6">
              <label class="form-label">اسم المستخدم *</label>
              <input class="form-control ltr" name="userName" [(ngModel)]="f.userName" [disabled]="!!f.id" required autocomplete="off">
            </div>
            <div class="col-md-6">
              <label class="form-label">الصلاحية *</label>
              <select class="form-select" name="role" [(ngModel)]="f.role">
                @for (r of roles; track r.value) { <option [value]="r.value">{{ r.label }}</option> }
              </select>
            </div>
            @if (!f.id) {
              <div class="col-md-6">
                <label class="form-label">كلمة المرور * (6 أحرف على الأقل)</label>
                <input type="password" class="form-control" name="password" [(ngModel)]="f.password" required minlength="6" autocomplete="new-password">
              </div>
            }
            <div class="col-md-6"><label class="form-label">الهاتف</label><input class="form-control ltr text-end" name="phone" [(ngModel)]="f.phone"></div>
            @if (f.id) {
              <div class="col-12">
                <div class="form-check form-switch">
                  <input class="form-check-input" type="checkbox" id="uActive" name="isActive" [(ngModel)]="f.isActive">
                  <label class="form-check-label" for="uActive">حساب نشط</label>
                </div>
              </div>
            }
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="userForm"><i class="bi bi-check2"></i> حفظ</button>
      </ng-container>
    </app-modal>

    <app-modal [open]="!!resetFor()" title="إعادة تعيين كلمة المرور" (closed)="resetFor.set(null)">
      <p>كلمة مرور جديدة للمستخدم <strong>{{ resetFor()?.fullName }}</strong></p>
      <input type="password" class="form-control" [(ngModel)]="newPassword" minlength="6" placeholder="6 أحرف على الأقل" autocomplete="new-password">
      <ng-container footer>
        <button class="btn btn-light" (click)="resetFor.set(null)">إلغاء</button>
        <button class="btn btn-primary" [disabled]="newPassword.length < 6" (click)="reset()">حفظ</button>
      </ng-container>
    </app-modal>
  `
})
export class UsersComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  auth = inject(AuthService);

  roles = entries(ROLE_LABELS);
  items = signal<User[]>([]);
  form = signal<UserForm | null>(null);
  resetFor = signal<User | null>(null);
  newPassword = '';

  constructor() { this.load(); }

  load() { this.api.users().subscribe(u => this.items.set(u)); }

  openNew() { this.form.set({ fullName: '', userName: '', password: '', phone: '', role: 'Employee', isActive: true }); }
  openEdit(u: User) { this.form.set({ id: u.id, fullName: u.fullName, userName: u.userName, password: '', phone: u.phone ?? '', role: u.role, isActive: u.isActive }); }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.fullName.trim() || !f.userName.trim() || (!f.id && f.password.length < 6)) { this.toast.error('أكمل البيانات المطلوبة'); return; }
    const req = f.id
      ? this.api.updateUser(f.id, { fullName: f.fullName, phone: f.phone || null, role: f.role, isActive: f.isActive })
      : this.api.createUser({ fullName: f.fullName, userName: f.userName, password: f.password, phone: f.phone || null, role: f.role });
    req.subscribe(() => { this.form.set(null); this.toast.success('تم حفظ المستخدم'); this.load(); });
  }

  reset() {
    const u = this.resetFor();
    if (!u) return;
    this.api.resetPassword(u.id, this.newPassword).subscribe(() => { this.resetFor.set(null); this.toast.success('تم تغيير كلمة المرور'); });
  }

  async remove(u: User) {
    if (!(await this.confirm.ask(`حذف حساب "${u.fullName}"؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteUser(u.id).subscribe(() => { this.toast.success('تم حذف المستخدم'); this.load(); });
  }
}
