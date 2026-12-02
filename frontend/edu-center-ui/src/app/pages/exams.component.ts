import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { todayIso } from '../core/labels';
import { Exam, ExamResultRow, ExamSheet, Group } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface ExamForm { id?: number; groupId: number | null; title: string; date: string; maxScore: number; notes: string; }

@Component({
  selector: 'app-exams',
  standalone: true,
  imports: [FormsModule, ...SHARED],
  template: `
    @if (!sheet()) {
      <div class="card-x">
        <div class="card-x-header">
          <select class="form-select w-auto" [(ngModel)]="groupId" (ngModelChange)="load()">
            <option [ngValue]="null">كل المجموعات</option>
            @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
          </select>
          <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-plus-lg"></i> امتحان جديد</button>
        </div>
        @if (items().length) {
          <div class="table-responsive">
            <table class="table table-x">
              <thead><tr><th>الامتحان</th><th>المجموعة</th><th>التاريخ</th><th>الدرجة النهائية</th><th>تم رصد</th><th>المتوسط</th><th></th></tr></thead>
              <tbody>
                @for (e of items(); track e.id) {
                  <tr>
                    <td><a href="javascript:void(0)" class="fw-semibold" (click)="openSheet(e.id)">{{ e.title }}</a></td>
                    <td>{{ e.groupName }}</td>
                    <td>{{ e.date | arDate }}</td>
                    <td>{{ e.maxScore }}</td>
                    <td>{{ e.resultsCount }}</td>
                    <td>{{ e.average !== null && e.average !== undefined ? e.average.toFixed(1) : '—' }}</td>
                    <td class="text-end text-nowrap">
                      <button class="btn btn-sm btn-outline-primary" (click)="openSheet(e.id)">رصد الدرجات</button>
                      <button class="btn btn-light icon-btn ms-1" (click)="openEdit(e)"><i class="bi bi-pencil"></i></button>
                      @if (auth.isAdmin()) {
                        <button class="btn btn-light icon-btn ms-1 text-danger" (click)="remove(e)"><i class="bi bi-trash"></i></button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <app-empty text="لا توجد امتحانات" icon="bi-journal-text" /> }
      </div>
    } @else {
      @if (sheet(); as sh) {
        <button class="btn btn-link px-0 mb-2 no-print" (click)="closeSheet()"><i class="bi bi-arrow-right"></i> رجوع للامتحانات</button>
        <div class="card-x">
          <div class="card-x-header">
            <div>
              <h3>{{ sh.exam.title }}</h3>
              <div class="small text-muted">{{ sh.exam.groupName }} · {{ sh.exam.date | arDate }} · الدرجة النهائية {{ sh.exam.maxScore }}</div>
            </div>
            <div class="ms-auto d-flex gap-2 no-print">
              <span class="badge-soft badge-info align-self-center">المتوسط: {{ average() }}</span>
              <button class="btn btn-outline-secondary" (click)="print()"><i class="bi bi-printer"></i></button>
              <button class="btn btn-primary" [disabled]="saving()" (click)="saveResults()"><i class="bi bi-save"></i> حفظ الدرجات</button>
            </div>
          </div>
          <div class="table-responsive">
            <table class="table table-x">
              <thead><tr><th>#</th><th>الكود</th><th>الطالب</th><th style="width:160px">الدرجة</th><th>النسبة</th><th>ملاحظات</th></tr></thead>
              <tbody>
                @for (r of rows(); track r.studentId; let i = $index) {
                  <tr>
                    <td class="text-muted">{{ i + 1 }}</td>
                    <td><span class="code-chip">{{ r.code }}</span></td>
                    <td class="fw-semibold">{{ r.fullName }}</td>
                    <td>
                      <input type="number" class="form-control form-control-sm" min="0" [max]="sh.exam.maxScore" [(ngModel)]="r.score"
                             [class.is-invalid]="r.score !== null && r.score !== undefined && (r.score < 0 || r.score > sh.exam.maxScore)" placeholder="غائب">
                    </td>
                    <td>
                      @if (r.score !== null && r.score !== undefined) {
                        <span class="badge-soft" [class.badge-success]="r.score / sh.exam.maxScore >= .5" [class.badge-danger]="r.score / sh.exam.maxScore < .5">
                          {{ (r.score * 100 / sh.exam.maxScore).toFixed(0) }}%
                        </span>
                      } @else { — }
                    </td>
                    <td><input class="form-control form-control-sm" [(ngModel)]="r.notes"></td>
                  </tr>
                } @empty {
                  <tr><td colspan="6"><app-empty text="لا يوجد طلاب في المجموعة" /></td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل الامتحان' : 'امتحان جديد'" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="examForm" (ngSubmit)="save()">
          <div class="row g-3">
            <div class="col-12">
              <label class="form-label">المجموعة *</label>
              <select class="form-select" name="group" [(ngModel)]="f.groupId">
                <option [ngValue]="null" disabled>اختر المجموعة</option>
                @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
              </select>
            </div>
            <div class="col-12"><label class="form-label">عنوان الامتحان *</label><input class="form-control" name="title" [(ngModel)]="f.title" required></div>
            <div class="col-6"><label class="form-label">التاريخ *</label><input type="date" class="form-control" name="date" [(ngModel)]="f.date"></div>
            <div class="col-6"><label class="form-label">الدرجة النهائية *</label><input type="number" min="1" class="form-control" name="max" [(ngModel)]="f.maxScore"></div>
            <div class="col-12"><label class="form-label">ملاحظات</label><textarea class="form-control" rows="2" name="notes" [(ngModel)]="f.notes"></textarea></div>
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="examForm"><i class="bi bi-check2"></i> حفظ</button>
      </ng-container>
    </app-modal>
  `
})
export class ExamsComponent implements OnInit {
  @Input('groupId') groupIdParam?: string;
  @Input() examId?: string;

  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  auth = inject(AuthService);

  groups = signal<Group[]>([]);
  items = signal<Exam[]>([]);
  sheet = signal<ExamSheet | null>(null);
  rows = signal<ExamResultRow[]>([]);
  form = signal<ExamForm | null>(null);
  saving = signal(false);
  groupId: number | null = null;

  ngOnInit() {
    if (this.groupIdParam) this.groupId = +this.groupIdParam;
    this.api.groups({ active: true }).subscribe(g => this.groups.set(g));
    this.load();
    if (this.examId) this.openSheet(+this.examId);
  }

  load() { this.api.exams({ groupId: this.groupId }).subscribe(e => this.items.set(e)); }

  openNew() { this.form.set({ groupId: this.groupId, title: '', date: todayIso(), maxScore: 100, notes: '' }); }
  openEdit(e: Exam) { this.form.set({ id: e.id, groupId: e.groupId, title: e.title, date: e.date, maxScore: e.maxScore, notes: e.notes ?? '' }); }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.groupId || !f.title.trim() || !f.date || !(f.maxScore > 0)) { this.toast.error('أكمل البيانات المطلوبة'); return; }
    const body = { groupId: f.groupId, title: f.title, date: f.date, maxScore: f.maxScore, notes: f.notes || null };
    (f.id ? this.api.updateExam(f.id, body) : this.api.createExam(body)).subscribe(e => {
      this.form.set(null);
      this.toast.success('تم حفظ الامتحان');
      this.load();
      if (!f.id) this.openSheet(e.id);
    });
  }

  openSheet(id: number) {
    this.api.examSheet(id).subscribe(sh => {
      this.sheet.set(sh);
      this.rows.set(sh.rows.map(r => ({ ...r })));
      this.router.navigate([], { queryParams: { groupId: this.groupId, examId: id }, replaceUrl: true });
    });
  }

  closeSheet() {
    this.sheet.set(null);
    this.router.navigate([], { queryParams: { groupId: this.groupId }, replaceUrl: true });
    this.load();
  }

  average() {
    const scores = this.rows().map(r => r.score).filter((s): s is number => s !== null && s !== undefined && (s as unknown) !== '');
    return scores.length ? (scores.reduce((a, b) => a + Number(b), 0) / scores.length).toFixed(1) : '—';
  }

  saveResults() {
    const sh = this.sheet();
    if (!sh) return;
    const items = this.rows().map(r => ({
      studentId: r.studentId,
      score: r.score === null || r.score === undefined || (r.score as unknown) === '' ? null : Number(r.score),
      notes: r.notes || null
    }));
    if (items.some(i => i.score !== null && (i.score < 0 || i.score > sh.exam.maxScore))) {
      this.toast.error(`الدرجات يجب أن تكون بين 0 و ${sh.exam.maxScore}`);
      return;
    }
    this.saving.set(true);
    this.api.saveExamResults(sh.exam.id, items).subscribe({
      next: res => { this.saving.set(false); this.sheet.set(res); this.rows.set(res.rows.map(r => ({ ...r }))); this.toast.success('تم حفظ الدرجات'); },
      error: () => this.saving.set(false)
    });
  }

  async remove(e: Exam) {
    if (!(await this.confirm.ask(`حذف امتحان "${e.title}" وكل درجاته؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteExam(e.id).subscribe(() => { this.toast.success('تم حذف الامتحان'); this.load(); });
  }

  print() { window.print(); }
}
