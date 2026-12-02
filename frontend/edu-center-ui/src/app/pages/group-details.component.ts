import { Component, Input, OnChanges, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { ApiService } from '../core/api.service';
import { GroupDetails, Student } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-group-details',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <a routerLink="/groups" class="btn btn-link px-0 mb-2 no-print"><i class="bi bi-arrow-right"></i> رجوع للمجموعات</a>

    @if (data(); as d) {
      <div class="card-x mb-3">
        <div class="card-x-body d-flex flex-wrap gap-4 align-items-center">
          <div class="flex-grow-1">
            <h2 class="fw-800 fs-4 m-0">{{ d.group.name }}</h2>
            <div class="text-muted mt-1">{{ d.group.teacherName }} · {{ d.group.subject }} · {{ d.group.gradeLevel }}</div>
            <div class="mt-2 d-flex gap-4 flex-wrap small">
              <span><i class="bi bi-calendar-week"></i> {{ d.group.scheduleDays.split(',').join('، ') }}</span>
              <span><i class="bi bi-clock"></i> {{ d.group.startTime | time12 }} - {{ d.group.endTime | time12 }}</span>
              <span><i class="bi bi-cash"></i> {{ d.group.monthlyFee | money }}</span>
              <span><i class="bi bi-people"></i> {{ d.group.studentsCount }} / {{ d.group.capacity }}</span>
            </div>
          </div>
          <div class="d-flex gap-2 no-print">
            <a class="btn btn-primary" routerLink="/attendance" [queryParams]="{ groupId: d.group.id }"><i class="bi bi-calendar-check"></i> الحضور</a>
            <a class="btn btn-outline-primary" routerLink="/exams" [queryParams]="{ groupId: d.group.id }"><i class="bi bi-journal-text"></i> الامتحانات</a>
            <button class="btn btn-outline-secondary" (click)="print()"><i class="bi bi-printer"></i></button>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-8">
          <div class="card-x">
            <div class="card-x-header">
              <h3>طلاب المجموعة</h3>
              <span class="badge-soft badge-warning">{{ unpaidCount() }} لم يدفع هذا الشهر</span>
              <div class="ms-auto position-relative no-print" style="min-width:260px">
                <input class="form-control form-control-sm" placeholder="إضافة طالب (اسم / كود / هاتف)..." [(ngModel)]="q" (ngModelChange)="q$.next($event)">
                @if (results().length) {
                  <div class="list-group position-absolute w-100 shadow" style="z-index:10; max-height:260px; overflow:auto">
                    @for (s of results(); track s.id) {
                      <button class="list-group-item list-group-item-action small" (click)="add(s)">
                        <span class="code-chip">{{ s.code }}</span> {{ s.fullName }} <span class="text-muted">· {{ s.gradeLevel }}</span>
                      </button>
                    }
                  </div>
                }
              </div>
            </div>
            @if (d.students.length) {
              <div class="table-responsive">
                <table class="table table-x">
                  <thead><tr><th>#</th><th>الكود</th><th>الاسم</th><th>الهاتف</th><th>ولي الأمر</th><th>اشتراك الشهر</th><th class="no-print"></th></tr></thead>
                  <tbody>
                    @for (s of d.students; track s.studentId; let i = $index) {
                      <tr>
                        <td class="text-muted">{{ i + 1 }}</td>
                        <td><span class="code-chip">{{ s.code }}</span></td>
                        <td><a [routerLink]="['/students', s.studentId]" class="fw-semibold">{{ s.fullName }}</a></td>
                        <td class="phone">{{ s.phone }}</td>
                        <td class="phone">{{ s.parentPhone || '—' }}</td>
                        <td>
                          @if (s.paidCurrentMonth) { <span class="badge-soft badge-success">مدفوع</span> }
                          @else { <a class="badge-soft badge-danger text-decoration-none" routerLink="/payments" [queryParams]="{ studentId: s.studentId, groupId: d.group.id }">لم يدفع</a> }
                        </td>
                        <td class="text-end no-print">
                          <button class="btn btn-light icon-btn text-danger" title="إلغاء التسجيل" (click)="removeStudent(s.studentId, s.fullName)"><i class="bi bi-person-dash"></i></button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else { <app-empty text="لا يوجد طلاب في المجموعة" icon="bi-people" /> }
          </div>
        </div>

        <div class="col-lg-4">
          <div class="card-x mb-3">
            <div class="card-x-header"><h3>آخر الحصص</h3></div>
            @if (d.recentSessions.length) {
              <ul class="list-group list-group-flush">
                @for (s of d.recentSessions; track s.id) {
                  <a class="list-group-item list-group-item-action d-flex align-items-center" routerLink="/attendance" [queryParams]="{ groupId: d.group.id, sessionId: s.id }">
                    <div class="flex-grow-1">
                      <div class="fw-semibold">{{ s.date | arDate }}</div>
                      <div class="small text-muted">{{ s.topic || 'بدون عنوان' }}</div>
                    </div>
                    <span class="badge-soft badge-success">{{ s.presentCount }}/{{ s.totalStudents }}</span>
                  </a>
                }
              </ul>
            } @else { <app-empty text="لم تُسجل حصص بعد" icon="bi-calendar" /> }
          </div>

          <div class="card-x">
            <div class="card-x-header"><h3>الامتحانات</h3></div>
            @if (d.exams.length) {
              <ul class="list-group list-group-flush">
                @for (e of d.exams; track e.id) {
                  <a class="list-group-item list-group-item-action d-flex align-items-center" routerLink="/exams" [queryParams]="{ groupId: d.group.id, examId: e.id }">
                    <div class="flex-grow-1">
                      <div class="fw-semibold">{{ e.title }}</div>
                      <div class="small text-muted">{{ e.date | arDate }}</div>
                    </div>
                    <span class="small">متوسط {{ e.average !== null && e.average !== undefined ? e.average.toFixed(1) : '—' }} / {{ e.maxScore }}</span>
                  </a>
                }
              </ul>
            } @else { <app-empty text="لا توجد امتحانات" icon="bi-journal" /> }
          </div>
        </div>
      </div>
    } @else { <div class="loading-bar"></div> }
  `
})
export class GroupDetailsComponent implements OnChanges {
  @Input() id!: string;
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  data = signal<GroupDetails | null>(null);
  results = signal<Student[]>([]);
  unpaidCount = signal(0);
  q = '';
  q$ = new Subject<string>();

  constructor() {
    this.q$.pipe(
      debounceTime(250),
      switchMap(term => this.api.students({ search: term, active: true, pageSize: 8 }))
    ).subscribe(r => {
      const enrolled = new Set(this.data()?.students.map(s => s.studentId));
      this.results.set(this.q.trim() ? r.items.filter(s => !enrolled.has(s.id)) : []);
    });
  }

  ngOnChanges() { this.load(); }

  load() {
    this.api.groupDetails(+this.id).subscribe(d => {
      this.data.set(d);
      this.unpaidCount.set(d.students.filter(s => !s.paidCurrentMonth).length);
    });
  }

  add(s: Student) {
    this.api.enroll(+this.id, s.id).subscribe(() => {
      this.toast.success(`تمت إضافة ${s.fullName}`);
      this.q = '';
      this.results.set([]);
      this.load();
    });
  }

  async removeStudent(studentId: number, name: string) {
    if (!(await this.confirm.ask(`إلغاء تسجيل ${name} من المجموعة؟`, { confirmText: 'إلغاء التسجيل' }))) return;
    this.api.unenroll(+this.id, studentId).subscribe(() => { this.toast.success('تم إلغاء التسجيل'); this.load(); });
  }

  print() { window.print(); }
}
