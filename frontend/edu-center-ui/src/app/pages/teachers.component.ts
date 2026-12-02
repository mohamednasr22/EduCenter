import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Teacher } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface TeacherForm { id?: number; fullName: string; phone: string; subject: string; sharePercentage: number; notes: string; isActive: boolean; }

@Component({
  selector: 'app-teachers',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <div class="card-x">
      <div class="card-x-header">
        <div class="search-box">
          <i class="bi bi-search"></i>
          <input class="form-control" placeholder="بحث بالاسم أو المادة أو الهاتف..." [(ngModel)]="search" (keyup.enter)="load()" (ngModelChange)="!search && load()">
        </div>
        <button class="btn btn-outline-secondary" (click)="load()"><i class="bi bi-search"></i></button>
        @if (auth.isAdmin()) {
          <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-person-plus"></i> مدرس جديد</button>
        }
      </div>

      @if (items().length) {
        <div class="table-responsive">
          <table class="table table-x">
            <thead><tr><th>الاسم</th><th>المادة</th><th>الهاتف</th><th>نسبة المدرس</th><th>المجموعات</th><th>الطلاب</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              @for (t of items(); track t.id) {
                <tr>
                  <td class="fw-semibold">{{ t.fullName }}</td>
                  <td>{{ t.subject }}</td>
                  <td class="phone">{{ t.phone }}</td>
                  <td>{{ t.sharePercentage }}%</td>
                  <td><a routerLink="/groups" [queryParams]="{ teacherId: t.id }">{{ t.groupsCount }}</a></td>
                  <td>{{ t.studentsCount }}</td>
                  <td><span class="badge-soft" [class.badge-success]="t.isActive" [class.badge-muted]="!t.isActive">{{ t.isActive ? 'نشط' : 'موقوف' }}</span></td>
                  <td class="text-end text-nowrap">
                    @if (auth.isAdmin()) {
                      <button class="btn btn-light icon-btn" (click)="openEdit(t)" title="تعديل"><i class="bi bi-pencil"></i></button>
                      <button class="btn btn-light icon-btn ms-1 text-danger" (click)="remove(t)" title="حذف"><i class="bi bi-trash"></i></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else { <app-empty text="لا يوجد مدرسين" icon="bi-person-badge" /> }
    </div>

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل بيانات المدرس' : 'إضافة مدرس'" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="teacherForm" (ngSubmit)="save()">
          <div class="row g-3">
            <div class="col-12"><label class="form-label">الاسم *</label><input class="form-control" name="fullName" [(ngModel)]="f.fullName" required></div>
            <div class="col-md-6"><label class="form-label">المادة *</label><input class="form-control" name="subject" [(ngModel)]="f.subject" required></div>
            <div class="col-md-6"><label class="form-label">الهاتف *</label><input class="form-control ltr text-end" name="phone" [(ngModel)]="f.phone" required></div>
            <div class="col-md-6">
              <label class="form-label">نسبة المدرس من الاشتراكات %</label>
              <input type="number" class="form-control" name="share" min="0" max="100" [(ngModel)]="f.sharePercentage">
            </div>
            <div class="col-md-6 d-flex align-items-end">
              <div class="form-check form-switch mb-2">
                <input class="form-check-input" type="checkbox" id="tActive" name="isActive" [(ngModel)]="f.isActive">
                <label class="form-check-label" for="tActive">مدرس نشط</label>
              </div>
            </div>
            <div class="col-12"><label class="form-label">ملاحظات</label><textarea class="form-control" rows="2" name="notes" [(ngModel)]="f.notes"></textarea></div>
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="teacherForm" [disabled]="saving()"><i class="bi bi-check2"></i> حفظ</button>
      </ng-container>
    </app-modal>
  `
})
export class TeachersComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  auth = inject(AuthService);

  items = signal<Teacher[]>([]);
  form = signal<TeacherForm | null>(null);
  saving = signal(false);
  search = '';

  constructor() { this.load(); }

  load() { this.api.teachers({ search: this.search }).subscribe(t => this.items.set(t)); }

  openNew() { this.form.set({ fullName: '', phone: '', subject: '', sharePercentage: 60, notes: '', isActive: true }); }
  openEdit(t: Teacher) { this.form.set({ ...t, notes: t.notes ?? '' }); }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.fullName.trim() || !f.subject.trim() || !f.phone.trim()) { this.toast.error('أكمل البيانات المطلوبة (*)'); return; }
    this.saving.set(true);
    const body = { fullName: f.fullName, phone: f.phone, subject: f.subject, sharePercentage: f.sharePercentage || 0, notes: f.notes || null, isActive: f.isActive };
    (f.id ? this.api.updateTeacher(f.id, body) : this.api.createTeacher(body)).subscribe({
      next: () => { this.saving.set(false); this.form.set(null); this.toast.success('تم حفظ بيانات المدرس'); this.load(); },
      error: () => this.saving.set(false)
    });
  }

  async remove(t: Teacher) {
    if (!(await this.confirm.ask(`حذف المدرس "${t.fullName}"؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteTeacher(t.id).subscribe(() => { this.toast.success('تم حذف المدرس'); this.load(); });
  }
}
