import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { GRADE_LEVELS } from '../core/labels';
import { Group, Student } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface StudentForm {
  id?: number; fullName: string; phone: string; parentPhone: string; gradeLevel: string;
  school: string; address: string; notes: string; isActive: boolean; groupIds: number[];
}

@Component({
  selector: 'app-students',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <div class="card-x">
      <div class="card-x-header">
        <div class="search-box">
          <i class="bi bi-search"></i>
          <input class="form-control" placeholder="بحث بالاسم أو الكود أو الهاتف..." [(ngModel)]="search" (ngModelChange)="search$.next()">
        </div>
        <select class="form-select w-auto" [(ngModel)]="gradeLevel" (ngModelChange)="reload()">
          <option value="">كل الصفوف</option>
          @for (g of grades; track g) { <option [value]="g">{{ g }}</option> }
        </select>
        <select class="form-select w-auto" [(ngModel)]="groupId" (ngModelChange)="reload()">
          <option [ngValue]="null">كل المجموعات</option>
          @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
        </select>
        <select class="form-select w-auto" [(ngModel)]="active" (ngModelChange)="reload()">
          <option [ngValue]="true">النشطين</option>
          <option [ngValue]="false">الموقوفين</option>
          <option [ngValue]="null">الكل</option>
        </select>
        <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-person-plus"></i> طالب جديد</button>
      </div>

      @if (loading()) { <div class="loading-bar"></div> }

      @if (items().length) {
        <div class="table-responsive">
          <table class="table table-x">
            <thead>
              <tr><th>الكود</th><th>الاسم</th><th>الهاتف</th><th>ولي الأمر</th><th>الصف</th><th>المجموعات</th><th>الحالة</th><th></th></tr>
            </thead>
            <tbody>
              @for (s of items(); track s.id) {
                <tr>
                  <td><span class="code-chip">{{ s.code }}</span></td>
                  <td><a [routerLink]="['/students', s.id]" class="fw-semibold text-decoration-none">{{ s.fullName }}</a></td>
                  <td class="phone">{{ s.phone }}</td>
                  <td class="phone">{{ s.parentPhone || '—' }}</td>
                  <td>{{ s.gradeLevel }}</td>
                  <td>{{ s.groupsCount }}</td>
                  <td>
                    <span class="badge-soft" [class.badge-success]="s.isActive" [class.badge-muted]="!s.isActive">
                      {{ s.isActive ? 'نشط' : 'موقوف' }}
                    </span>
                  </td>
                  <td class="text-nowrap text-end">
                    <a class="btn btn-light icon-btn" [routerLink]="['/students', s.id]" title="الملف"><i class="bi bi-eye"></i></a>
                    <button class="btn btn-light icon-btn ms-1" (click)="openEdit(s)" title="تعديل"><i class="bi bi-pencil"></i></button>
                    @if (auth.isAdmin()) {
                      <button class="btn btn-light icon-btn ms-1 text-danger" (click)="remove(s)" title="حذف"><i class="bi bi-trash"></i></button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!loading()) {
        <app-empty text="لا يوجد طلاب مطابقين" icon="bi-people" />
      }
      <div class="px-3 pb-3"><app-pager [page]="page" [pageSize]="pageSize" [total]="total()" (change)="page = $event; load()" /></div>
    </div>

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل بيانات الطالب' : 'تسجيل طالب جديد'" size="lg" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="studentForm" (ngSubmit)="save()" #sf="ngForm">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label">اسم الطالب *</label>
              <input class="form-control" name="fullName" [(ngModel)]="f.fullName" required maxlength="150">
            </div>
            <div class="col-md-6">
              <label class="form-label">الصف الدراسي *</label>
              <input class="form-control" name="gradeLevel" [(ngModel)]="f.gradeLevel" required list="grades">
              <datalist id="grades">@for (g of grades; track g) { <option [value]="g"></option> }</datalist>
            </div>
            <div class="col-md-6">
              <label class="form-label">هاتف الطالب *</label>
              <input class="form-control ltr text-end" name="phone" [(ngModel)]="f.phone" required pattern="[0-9+ ]{8,15}">
            </div>
            <div class="col-md-6">
              <label class="form-label">هاتف ولي الأمر</label>
              <input class="form-control ltr text-end" name="parentPhone" [(ngModel)]="f.parentPhone" pattern="[0-9+ ]{8,15}">
            </div>
            <div class="col-md-6">
              <label class="form-label">المدرسة</label>
              <input class="form-control" name="school" [(ngModel)]="f.school">
            </div>
            <div class="col-md-6">
              <label class="form-label">العنوان</label>
              <input class="form-control" name="address" [(ngModel)]="f.address">
            </div>
            @if (!f.id) {
              <div class="col-12">
                <label class="form-label">التسجيل في مجموعات</label>
                <div class="d-flex flex-wrap gap-2">
                  @for (g of groupsFor(f.gradeLevel); track g.id) {
                    <span class="day-chip" [class.on]="f.groupIds.includes(g.id)" (click)="toggleGroup(f, g.id)">
                      {{ g.name }} <small class="opacity-75">({{ g.studentsCount }}/{{ g.capacity }})</small>
                    </span>
                  } @empty { <span class="text-muted small">لا توجد مجموعات نشطة</span> }
                </div>
              </div>
            }
            <div class="col-12">
              <label class="form-label">ملاحظات</label>
              <textarea class="form-control" rows="2" name="notes" [(ngModel)]="f.notes"></textarea>
            </div>
            <div class="col-12">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" id="sActive" name="isActive" [(ngModel)]="f.isActive">
                <label class="form-check-label" for="sActive">طالب نشط</label>
              </div>
            </div>
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="studentForm" [disabled]="saving()">
          <i class="bi bi-check2"></i> حفظ
        </button>
      </ng-container>
    </app-modal>
  `
})
export class StudentsComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  auth = inject(AuthService);

  grades = GRADE_LEVELS;
  items = signal<Student[]>([]);
  total = signal(0);
  groups = signal<Group[]>([]);
  loading = signal(false);
  saving = signal(false);
  form = signal<StudentForm | null>(null);

  search = '';
  gradeLevel = '';
  groupId: number | null = null;
  active: boolean | null = true;
  page = 1;
  pageSize = 20;
  search$ = new Subject<void>();

  constructor() {
    this.search$.pipe(debounceTime(300)).subscribe(() => this.reload());
    this.api.groups({ active: true }).subscribe(g => this.groups.set(g));
    this.load();
  }

  reload() { this.page = 1; this.load(); }

  load() {
    this.loading.set(true);
    this.api.students({
      search: this.search, gradeLevel: this.gradeLevel, groupId: this.groupId, active: this.active,
      page: this.page, pageSize: this.pageSize
    }).subscribe({
      next: r => { this.items.set(r.items); this.total.set(r.total); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }

  groupsFor(grade: string) {
    const all = this.groups();
    const matching = all.filter(g => g.gradeLevel === grade);
    return matching.length ? matching : all;
  }

  toggleGroup(f: StudentForm, id: number) {
    f.groupIds = f.groupIds.includes(id) ? f.groupIds.filter(x => x !== id) : [...f.groupIds, id];
  }

  openNew() {
    this.form.set({ fullName: '', phone: '', parentPhone: '', gradeLevel: this.gradeLevel, school: '', address: '', notes: '', isActive: true, groupIds: [] });
  }

  openEdit(s: Student) {
    this.form.set({
      id: s.id, fullName: s.fullName, phone: s.phone, parentPhone: s.parentPhone ?? '', gradeLevel: s.gradeLevel,
      school: s.school ?? '', address: s.address ?? '', notes: s.notes ?? '', isActive: s.isActive, groupIds: []
    });
  }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.fullName.trim() || !f.phone.trim() || !f.gradeLevel.trim()) {
      this.toast.error('أكمل البيانات المطلوبة (*)');
      return;
    }
    this.saving.set(true);
    const body = { ...f, parentPhone: f.parentPhone || null, school: f.school || null, address: f.address || null, notes: f.notes || null };
    const req = f.id ? this.api.updateStudent(f.id, body) : this.api.createStudent(body);
    req.subscribe({
      next: s => {
        this.saving.set(false);
        this.form.set(null);
        this.toast.success(f.id ? 'تم تحديث بيانات الطالب' : `تم تسجيل الطالب بكود ${s.code}`);
        if (!f.id) this.router.navigate(['/students', s.id]);
        else this.load();
      },
      error: () => this.saving.set(false)
    });
  }

  async remove(s: Student) {
    if (!(await this.confirm.ask(`حذف الطالب "${s.fullName}" نهائياً؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteStudent(s.id).subscribe(() => { this.toast.success('تم حذف الطالب'); this.load(); });
  }
}
