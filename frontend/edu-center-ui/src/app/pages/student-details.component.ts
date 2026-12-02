import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { Group, StudentDetails } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-student-details',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <a routerLink="/students" class="btn btn-link px-0 mb-2 no-print"><i class="bi bi-arrow-right"></i> رجوع للطلاب</a>

    @if (data(); as d) {
      <div class="card-x mb-3">
        <div class="card-x-body d-flex flex-wrap gap-4 align-items-center">
          <div class="avatar" style="width:64px;height:64px;font-size:1.4rem">{{ d.student.fullName[0] }}</div>
          <div class="flex-grow-1">
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <h2 class="fw-800 m-0 fs-4">{{ d.student.fullName }}</h2>
              <span class="code-chip">{{ d.student.code }}</span>
              <span class="badge-soft" [class.badge-success]="d.student.isActive" [class.badge-muted]="!d.student.isActive">
                {{ d.student.isActive ? 'نشط' : 'موقوف' }}
              </span>
            </div>
            <div class="text-muted mt-1">{{ d.student.gradeLevel }} @if (d.student.school) { · {{ d.student.school }} }</div>
            <div class="mt-2 d-flex gap-4 flex-wrap small">
              <span><i class="bi bi-phone"></i> <span class="phone">{{ d.student.phone }}</span></span>
              @if (d.student.parentPhone) { <span><i class="bi bi-telephone"></i> ولي الأمر: <span class="phone">{{ d.student.parentPhone }}</span></span> }
              @if (d.student.address) { <span><i class="bi bi-geo-alt"></i> {{ d.student.address }}</span> }
            </div>
          </div>
          <div class="d-flex gap-2 no-print">
            <a class="btn btn-primary" routerLink="/payments" [queryParams]="{ studentId: d.student.id }"><i class="bi bi-cash-coin"></i> تحصيل اشتراك</a>
            <button class="btn btn-outline-secondary" (click)="print()"><i class="bi bi-printer"></i></button>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-6 col-md-3"><div class="card-x stat"><div class="stat-icon tone-green"><i class="bi bi-check2-circle"></i></div>
          <div><div class="stat-value">{{ d.attendance.rate }}%</div><div class="stat-label">نسبة الحضور</div></div></div></div>
        <div class="col-6 col-md-3"><div class="card-x stat"><div class="stat-icon tone-brand"><i class="bi bi-calendar3"></i></div>
          <div><div class="stat-value">{{ d.attendance.present + d.attendance.late }}/{{ d.attendance.total }}</div><div class="stat-label">حصص حضرها</div></div></div></div>
        <div class="col-6 col-md-3"><div class="card-x stat"><div class="stat-icon tone-red"><i class="bi bi-x-circle"></i></div>
          <div><div class="stat-value">{{ d.attendance.absent }}</div><div class="stat-label">غياب</div></div></div></div>
        <div class="col-6 col-md-3"><div class="card-x stat"><div class="stat-icon tone-amber"><i class="bi bi-cash-stack"></i></div>
          <div><div class="stat-value">{{ totalPaid() | money }}</div><div class="stat-label">إجمالي المدفوع</div></div></div></div>
      </div>

      <div class="row g-3">
        <div class="col-lg-6">
          <div class="card-x h-100">
            <div class="card-x-header">
              <h3>المجموعات</h3>
              <div class="ms-auto d-flex gap-2 no-print">
                <select class="form-select form-select-sm" [(ngModel)]="enrollGroupId">
                  <option [ngValue]="null">إضافة لمجموعة...</option>
                  @for (g of availableGroups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
                </select>
                <button class="btn btn-sm btn-primary" [disabled]="!enrollGroupId" (click)="enroll()"><i class="bi bi-plus-lg"></i></button>
              </div>
            </div>
            @if (d.groups.length) {
              <table class="table table-x">
                <thead><tr><th>المجموعة</th><th>المدرس</th><th>الاشتراك</th><th>الحالة</th><th></th></tr></thead>
                <tbody>
                  @for (g of d.groups; track g.groupId) {
                    <tr [class.opacity-50]="!g.isActive">
                      <td><a [routerLink]="['/groups', g.groupId]" class="fw-semibold">{{ g.groupName }}</a></td>
                      <td>{{ g.teacherName }}</td>
                      <td>{{ g.monthlyFee | money }}</td>
                      <td>{{ g.isActive ? 'مسجل' : 'منسحب' }}</td>
                      <td class="text-end no-print">
                        @if (g.isActive) {
                          <button class="btn btn-light icon-btn text-danger" title="إلغاء التسجيل" (click)="unenroll(g.groupId, g.groupName)"><i class="bi bi-box-arrow-right"></i></button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else { <app-empty text="غير مسجل في أي مجموعة" /> }
          </div>
        </div>

        <div class="col-lg-6">
          <div class="card-x h-100">
            <div class="card-x-header"><h3>المدفوعات</h3></div>
            @if (d.payments.length) {
              <div class="table-responsive" style="max-height: 340px">
                <table class="table table-x">
                  <thead><tr><th>الإيصال</th><th>المجموعة</th><th>الشهر</th><th>المبلغ</th></tr></thead>
                  <tbody>
                    @for (p of d.payments; track p.id) {
                      <tr>
                        <td><span class="code-chip">{{ p.receiptNo }}</span></td>
                        <td>{{ p.groupName }}</td>
                        <td>{{ p.month | monthName: p.year }}</td>
                        <td class="fw-semibold">{{ p.amount | money }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else { <app-empty text="لا توجد مدفوعات" icon="bi-receipt" /> }
          </div>
        </div>

        <div class="col-12">
          <div class="card-x">
            <div class="card-x-header"><h3>نتائج الامتحانات</h3></div>
            @if (d.exams.length) {
              <table class="table table-x">
                <thead><tr><th>الامتحان</th><th>المجموعة</th><th>التاريخ</th><th>الدرجة</th><th>النسبة</th></tr></thead>
                <tbody>
                  @for (e of d.exams; track e.examId) {
                    <tr>
                      <td class="fw-semibold">{{ e.title }}</td>
                      <td>{{ e.groupName }}</td>
                      <td>{{ e.date | arDate }}</td>
                      <td>{{ e.score ?? 'لم يحضر' }} / {{ e.maxScore }}</td>
                      <td>
                        @if (e.score !== null && e.score !== undefined) {
                          <span class="badge-soft" [class.badge-success]="e.score / e.maxScore >= .5" [class.badge-danger]="e.score / e.maxScore < .5">
                            {{ (e.score * 100 / e.maxScore).toFixed(0) }}%
                          </span>
                        } @else { — }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            } @else { <app-empty text="لا توجد نتائج امتحانات" icon="bi-journal-text" /> }
          </div>
        </div>
      </div>
    } @else { <div class="loading-bar"></div> }
  `
})
export class StudentDetailsComponent implements OnChanges {
  @Input() id!: string;
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  data = signal<StudentDetails | null>(null);
  groups = signal<Group[]>([]);
  enrollGroupId: number | null = null;

  totalPaid = computed(() => (this.data()?.payments ?? []).reduce((s, p) => s + p.amount, 0));
  availableGroups = computed(() => {
    const current = new Set((this.data()?.groups ?? []).filter(g => g.isActive).map(g => g.groupId));
    return this.groups().filter(g => !current.has(g.id));
  });

  constructor() {
    this.api.groups({ active: true }).subscribe(g => this.groups.set(g));
  }

  ngOnChanges() { this.load(); }

  load() { this.api.studentDetails(+this.id).subscribe(d => this.data.set(d)); }

  enroll() {
    if (!this.enrollGroupId) return;
    this.api.enroll(this.enrollGroupId, +this.id).subscribe(() => {
      this.toast.success('تم تسجيل الطالب في المجموعة');
      this.enrollGroupId = null;
      this.load();
    });
  }

  async unenroll(groupId: number, name: string) {
    if (!(await this.confirm.ask(`إلغاء تسجيل الطالب من "${name}"؟ سيبقى سجل الحضور والمدفوعات محفوظاً.`, { confirmText: 'إلغاء التسجيل' }))) return;
    this.api.unenroll(groupId, +this.id).subscribe(() => { this.toast.success('تم إلغاء التسجيل'); this.load(); });
  }

  print() { window.print(); }
}
