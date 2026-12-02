import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { GRADE_LEVELS, WEEK_DAYS } from '../core/labels';
import { Group, Teacher } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface GroupForm {
  id?: number; name: string; teacherId: number | null; subject: string; gradeLevel: string; monthlyFee: number;
  capacity: number; days: string[]; startTime: string; endTime: string; room: string; isActive: boolean;
}

@Component({
  selector: 'app-groups',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <div class="toolbar">
      <div class="search-box">
        <i class="bi bi-search"></i>
        <input class="form-control" placeholder="بحث باسم المجموعة أو المادة أو المدرس..." [(ngModel)]="search" (keyup.enter)="load()" (ngModelChange)="!search && load()">
      </div>
      <select class="form-select w-auto" [(ngModel)]="filterTeacher" (ngModelChange)="load()">
        <option [ngValue]="null">كل المدرسين</option>
        @for (t of teachers(); track t.id) { <option [ngValue]="t.id">{{ t.fullName }}</option> }
      </select>
      <select class="form-select w-auto" [(ngModel)]="active" (ngModelChange)="load()">
        <option [ngValue]="true">النشطة</option>
        <option [ngValue]="false">الموقوفة</option>
        <option [ngValue]="null">الكل</option>
      </select>
      @if (auth.isAdmin()) {
        <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-plus-lg"></i> مجموعة جديدة</button>
      }
    </div>

    <div class="row g-3">
      @for (g of items(); track g.id) {
        <div class="col-md-6 col-xl-4">
          <div class="card-x h-100 d-flex flex-column">
            <div class="card-x-body flex-grow-1">
              <div class="d-flex align-items-start gap-2">
                <div class="stat-icon tone-brand" style="width:44px;height:44px;font-size:1.1rem"><i class="bi bi-collection"></i></div>
                <div class="flex-grow-1">
                  <a [routerLink]="['/groups', g.id]" class="fw-bold text-decoration-none text-body fs-6">{{ g.name }}</a>
                  <div class="small text-muted">{{ g.teacherName }} · {{ g.subject }}</div>
                </div>
                @if (!g.isActive) { <span class="badge-soft badge-muted">موقوفة</span> }
              </div>
              <hr class="my-3">
              <div class="small d-grid gap-2">
                <div><i class="bi bi-mortarboard text-muted"></i> {{ g.gradeLevel }}</div>
                <div><i class="bi bi-calendar-week text-muted"></i> {{ g.scheduleDays.split(',').join('، ') }}</div>
                <div><i class="bi bi-clock text-muted"></i> {{ g.startTime | time12 }} - {{ g.endTime | time12 }} @if (g.room) { · {{ g.room }} }</div>
                <div><i class="bi bi-cash text-muted"></i> {{ g.monthlyFee | money }} / شهرياً</div>
              </div>
              <div class="mt-3">
                <div class="d-flex justify-content-between small mb-1"><span>الطلاب</span><span class="fw-semibold">{{ g.studentsCount }} / {{ g.capacity }}</span></div>
                <div class="progress" style="height:6px">
                  <div class="progress-bar" [class.bg-danger]="g.studentsCount >= g.capacity" [style.width.%]="g.studentsCount * 100 / g.capacity"></div>
                </div>
              </div>
            </div>
            <div class="d-flex gap-2 p-3 pt-0">
              <a class="btn btn-sm btn-outline-primary flex-grow-1" [routerLink]="['/groups', g.id]">التفاصيل</a>
              <a class="btn btn-sm btn-light" routerLink="/attendance" [queryParams]="{ groupId: g.id }" title="الحضور"><i class="bi bi-calendar-check"></i></a>
              @if (auth.isAdmin()) {
                <button class="btn btn-sm btn-light" (click)="openEdit(g)" title="تعديل"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-light text-danger" (click)="remove(g)" title="حذف"><i class="bi bi-trash"></i></button>
              }
            </div>
          </div>
        </div>
      } @empty {
        <div class="col-12"><div class="card-x"><app-empty text="لا توجد مجموعات" icon="bi-collection" /></div></div>
      }
    </div>

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل المجموعة' : 'مجموعة جديدة'" size="lg" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="groupForm" (ngSubmit)="save()">
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">اسم المجموعة *</label><input class="form-control" name="name" [(ngModel)]="f.name" required></div>
            <div class="col-md-6">
              <label class="form-label">المدرس *</label>
              <select class="form-select" name="teacherId" [(ngModel)]="f.teacherId" (ngModelChange)="onTeacher(f)" required>
                <option [ngValue]="null" disabled>اختر المدرس</option>
                @for (t of teachers(); track t.id) { <option [ngValue]="t.id">{{ t.fullName }} - {{ t.subject }}</option> }
              </select>
            </div>
            <div class="col-md-6"><label class="form-label">المادة *</label><input class="form-control" name="subject" [(ngModel)]="f.subject" required></div>
            <div class="col-md-6">
              <label class="form-label">الصف الدراسي *</label>
              <select class="form-select" name="gradeLevel" [(ngModel)]="f.gradeLevel" required>
                @for (g of grades; track g) { <option [value]="g">{{ g }}</option> }
              </select>
            </div>
            <div class="col-md-4"><label class="form-label">الاشتراك الشهري *</label><input type="number" min="0" class="form-control" name="fee" [(ngModel)]="f.monthlyFee"></div>
            <div class="col-md-4"><label class="form-label">السعة القصوى *</label><input type="number" min="1" class="form-control" name="capacity" [(ngModel)]="f.capacity"></div>
            <div class="col-md-4"><label class="form-label">القاعة</label><input class="form-control" name="room" [(ngModel)]="f.room"></div>
            <div class="col-12">
              <label class="form-label">أيام الحصص *</label>
              <div class="d-flex flex-wrap gap-2">
                @for (d of days; track d) {
                  <span class="day-chip" [class.on]="f.days.includes(d)" (click)="toggleDay(f, d)">{{ d }}</span>
                }
              </div>
            </div>
            <div class="col-md-6"><label class="form-label">من *</label><input type="time" class="form-control" name="start" [(ngModel)]="f.startTime" required></div>
            <div class="col-md-6"><label class="form-label">إلى *</label><input type="time" class="form-control" name="end" [(ngModel)]="f.endTime" required></div>
            <div class="col-12">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" id="gActive" name="isActive" [(ngModel)]="f.isActive">
                <label class="form-check-label" for="gActive">مجموعة نشطة</label>
              </div>
            </div>
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="groupForm" [disabled]="saving()"><i class="bi bi-check2"></i> حفظ</button>
      </ng-container>
    </app-modal>
  `
})
export class GroupsComponent implements OnInit {
  @Input() teacherId?: string;
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  auth = inject(AuthService);

  grades = GRADE_LEVELS;
  days = WEEK_DAYS;
  items = signal<Group[]>([]);
  teachers = signal<Teacher[]>([]);
  form = signal<GroupForm | null>(null);
  saving = signal(false);

  search = '';
  filterTeacher: number | null = null;
  active: boolean | null = true;

  ngOnInit() {
    if (this.teacherId) this.filterTeacher = +this.teacherId;
    this.api.teachers({ active: true }).subscribe(t => this.teachers.set(t));
    this.load();
  }

  load() {
    this.api.groups({ search: this.search, teacherId: this.filterTeacher, active: this.active }).subscribe(g => this.items.set(g));
  }

  openNew() {
    this.form.set({
      name: '', teacherId: null, subject: '', gradeLevel: GRADE_LEVELS[GRADE_LEVELS.length - 1], monthlyFee: 300,
      capacity: 30, days: [], startTime: '16:00', endTime: '18:00', room: '', isActive: true
    });
  }

  openEdit(g: Group) {
    this.form.set({
      id: g.id, name: g.name, teacherId: g.teacherId, subject: g.subject, gradeLevel: g.gradeLevel, monthlyFee: g.monthlyFee,
      capacity: g.capacity, days: g.scheduleDays.split(','), startTime: g.startTime.slice(0, 5), endTime: g.endTime.slice(0, 5),
      room: g.room ?? '', isActive: g.isActive
    });
  }

  onTeacher(f: GroupForm) {
    const t = this.teachers().find(x => x.id === f.teacherId);
    if (t && !f.subject) f.subject = t.subject;
  }

  toggleDay(f: GroupForm, d: string) {
    f.days = f.days.includes(d) ? f.days.filter(x => x !== d) : WEEK_DAYS.filter(x => x === d || f.days.includes(x));
  }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.name.trim() || !f.teacherId || !f.subject.trim() || !f.days.length || !f.startTime || !f.endTime) {
      this.toast.error('أكمل البيانات المطلوبة واختر أيام الحصص');
      return;
    }
    const body = {
      name: f.name, teacherId: f.teacherId, subject: f.subject, gradeLevel: f.gradeLevel, monthlyFee: f.monthlyFee || 0,
      capacity: f.capacity || 1, scheduleDays: f.days.join(','), startTime: `${f.startTime.slice(0, 5)}:00`,
      endTime: `${f.endTime.slice(0, 5)}:00`, room: f.room || null, isActive: f.isActive
    };
    this.saving.set(true);
    (f.id ? this.api.updateGroup(f.id, body) : this.api.createGroup(body)).subscribe({
      next: () => { this.saving.set(false); this.form.set(null); this.toast.success('تم حفظ المجموعة'); this.load(); },
      error: () => this.saving.set(false)
    });
  }

  async remove(g: Group) {
    if (!(await this.confirm.ask(`حذف المجموعة "${g.name}" وكل الحصص والامتحانات الخاصة بها؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteGroup(g.id).subscribe(() => { this.toast.success('تم حذف المجموعة'); this.load(); });
  }
}
