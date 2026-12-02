import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ATTENDANCE_LABELS, todayIso } from '../core/labels';
import { AttendanceRow, AttendanceSheet, AttendanceStatus, Group, Session } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <div class="row g-3">
      <div class="col-lg-4 col-xl-3">
        <div class="card-x mb-3">
          <div class="card-x-header"><h3>اختر المجموعة</h3></div>
          <div class="p-2">
            <input class="form-control form-control-sm mb-2" placeholder="بحث..." [(ngModel)]="groupSearch">
            <div class="d-grid gap-2" style="max-height: 420px; overflow:auto">
              @for (g of filteredGroups(); track g.id) {
                <div class="card-x group-tile p-2 px-3" [class.selected]="g.id === groupId()" (click)="selectGroup(g.id)">
                  <div class="d-flex align-items-center">
                    <div class="fw-semibold small flex-grow-1">{{ g.name }}</div>
                    @if (todayIds().has(g.id)) { <span class="badge-soft badge-info">اليوم</span> }
                  </div>
                  <div class="text-muted" style="font-size:.75rem">{{ g.teacherName }} · {{ g.startTime | time12 }}</div>
                </div>
              }
            </div>
          </div>
        </div>

        @if (groupId()) {
          <div class="card-x">
            <div class="card-x-header"><h3>الحصص</h3></div>
            <div class="p-3 border-bottom">
              <div class="d-flex gap-2 mb-2">
                <input type="date" class="form-control form-control-sm" [(ngModel)]="newDate">
              </div>
              <input class="form-control form-control-sm mb-2" placeholder="موضوع الحصة (اختياري)" [(ngModel)]="newTopic">
              <button class="btn btn-sm btn-primary w-100" (click)="createSession()"><i class="bi bi-plus-lg"></i> فتح كشف حضور</button>
            </div>
            <div class="list-group list-group-flush" style="max-height: 320px; overflow:auto">
              @for (s of sessions(); track s.id) {
                <button class="list-group-item list-group-item-action d-flex align-items-center" [class.active]="s.id === sheet()?.session?.id" (click)="openSession(s.id)">
                  <div class="flex-grow-1 text-start">
                    <div class="fw-semibold small">{{ s.date | arDate }}</div>
                    <div class="small opacity-75">{{ s.topic || '—' }}</div>
                  </div>
                  <span class="small">{{ s.presentCount }}/{{ s.totalStudents }}</span>
                </button>
              } @empty { <app-empty text="لا توجد حصص" icon="bi-calendar" /> }
            </div>
          </div>
        }
      </div>

      <div class="col-lg-8 col-xl-9">
        @if (sheet(); as sh) {
          <div class="card-x">
            <div class="card-x-header">
              <div>
                <h3>{{ sh.session.groupName }}</h3>
                <div class="small text-muted">{{ sh.session.date | arDate }} @if (sh.session.topic) { · {{ sh.session.topic }} }</div>
              </div>
              <div class="ms-auto d-flex gap-2 flex-wrap">
                <span class="badge-soft badge-success">حاضر {{ count('Present') + count('Late') }}</span>
                <span class="badge-soft badge-danger">غائب {{ count('Absent') }}</span>
                <span class="badge-soft badge-muted">غير مسجل {{ unmarked() }}</span>
              </div>
            </div>
            <div class="p-3 border-bottom d-flex gap-2 flex-wrap align-items-center no-print">
              <form class="d-flex gap-2" (ngSubmit)="quick()">
                <input class="form-control" style="max-width:220px" placeholder="كود الطالب (باركود)" name="code" [(ngModel)]="quickCode" autocomplete="off">
                <button class="btn btn-outline-primary text-nowrap"><i class="bi bi-upc-scan"></i> تسجيل حضور</button>
              </form>
              <div class="ms-auto d-flex gap-2">
                <button class="btn btn-light" (click)="markAll('Present')"><i class="bi bi-check-all"></i> الكل حاضر</button>
                <button class="btn btn-light" (click)="markRest('Absent')">الباقي غائب</button>
                <button class="btn btn-primary" [disabled]="!dirty() || saving()" (click)="save()"><i class="bi bi-save"></i> حفظ الكشف</button>
                @if (auth.isAdmin()) {
                  <button class="btn btn-light text-danger" title="حذف الحصة" (click)="deleteSession()"><i class="bi bi-trash"></i></button>
                }
              </div>
            </div>
            @if (rows().length) {
              <div class="table-responsive">
                <table class="table table-x">
                  <thead><tr><th>#</th><th>الطالب</th><th>هاتف ولي الأمر</th><th>الحالة</th><th>ملاحظات</th></tr></thead>
                  <tbody>
                    @for (r of rows(); track r.studentId; let i = $index) {
                      <tr>
                        <td class="text-muted">{{ i + 1 }}</td>
                        <td>
                          <div class="fw-semibold">{{ r.fullName }}</div>
                          <span class="code-chip">{{ r.code }}</span>
                        </td>
                        <td class="phone small">{{ r.parentPhone || '—' }}</td>
                        <td>
                          <div class="btn-group btn-group-sm att-btns">
                            @for (st of statuses; track st.value) {
                              <button class="btn btn-outline-secondary" [class]="r.status === st.value ? 'active-' + st.value : ''" (click)="set(r, st.value)">{{ st.label }}</button>
                            }
                          </div>
                        </td>
                        <td><input class="form-control form-control-sm" [(ngModel)]="r.notes" (ngModelChange)="dirty.set(true)" style="min-width:140px"></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else { <app-empty text="لا يوجد طلاب في هذه المجموعة" icon="bi-people" /> }
          </div>
        } @else {
          <div class="card-x"><app-empty [text]="groupId() ? 'اختر حصة أو افتح كشف حضور جديد' : 'اختر مجموعة لعرض الحصص'" icon="bi-calendar-check" /></div>
        }
      </div>
    </div>
  `
})
export class AttendanceComponent implements OnInit {
  @Input('groupId') set groupIdInput(v: string | undefined) { if (v) this.groupId.set(+v); }
  @Input() sessionId?: string;

  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  auth = inject(AuthService);

  statuses = (Object.keys(ATTENDANCE_LABELS) as AttendanceStatus[]).map(value => ({ value, label: ATTENDANCE_LABELS[value] }));
  groups = signal<Group[]>([]);
  todayIds = signal<Set<number>>(new Set());
  groupId = signal<number | null>(null);
  sessions = signal<Session[]>([]);
  sheet = signal<AttendanceSheet | null>(null);
  rows = signal<AttendanceRow[]>([]);
  dirty = signal(false);
  saving = signal(false);

  groupSearch = '';
  newDate = todayIso();
  newTopic = '';
  quickCode = '';

  filteredGroups() {
    const today = this.todayIds();
    return [...this.groups()].sort((a, b) => Number(today.has(b.id)) - Number(today.has(a.id)))
      .filter(g => !this.groupSearch || g.name.includes(this.groupSearch) || g.teacherName.includes(this.groupSearch));
  }

  ngOnInit() {
    this.api.groups({ active: true }).subscribe(g => this.groups.set(g));
    this.api.todayGroups().subscribe(g => this.todayIds.set(new Set(g.map(x => x.id))));
    if (this.groupId()) {
      this.loadSessions();
      if (this.sessionId) this.openSession(+this.sessionId);
    }
  }

  async selectGroup(id: number) {
    if (this.dirty() && !(await this.confirm.ask('توجد تغييرات غير محفوظة في الكشف الحالي، هل تريد تجاهلها؟', { confirmText: 'تجاهل' }))) return;
    this.groupId.set(id);
    this.sheet.set(null);
    this.dirty.set(false);
    this.router.navigate([], { queryParams: { groupId: id }, replaceUrl: true });
    this.loadSessions();
  }

  loadSessions() {
    const id = this.groupId();
    if (id) this.api.sessions({ groupId: id }).subscribe(s => this.sessions.set(s));
  }

  createSession() {
    const id = this.groupId();
    if (!id || !this.newDate) return;
    this.api.createSession(id, this.newDate, this.newTopic || undefined).subscribe(s => {
      this.newTopic = '';
      this.loadSessions();
      this.openSession(s.id);
    });
  }

  openSession(id: number) {
    this.api.attendanceSheet(id).subscribe(sh => this.setSheet(sh));
    this.router.navigate([], { queryParams: { groupId: this.groupId(), sessionId: id }, replaceUrl: true });
  }

  private setSheet(sh: AttendanceSheet) {
    this.sheet.set(sh);
    this.rows.set(sh.rows.map(r => ({ ...r })));
    this.dirty.set(false);
  }

  count(s: AttendanceStatus) { return this.rows().filter(r => r.status === s).length; }
  unmarked() { return this.rows().filter(r => !r.status).length; }

  set(r: AttendanceRow, s: AttendanceStatus) {
    r.status = s;
    this.rows.set([...this.rows()]);
    this.dirty.set(true);
  }

  markAll(s: AttendanceStatus) { this.rows().forEach(r => (r.status = s)); this.rows.set([...this.rows()]); this.dirty.set(true); }
  markRest(s: AttendanceStatus) { this.rows().forEach(r => (r.status ??= s)); this.rows.set([...this.rows()]); this.dirty.set(true); }

  save() {
    const sh = this.sheet();
    if (!sh) return;
    const items = this.rows().filter(r => r.status).map(r => ({ studentId: r.studentId, status: r.status!, notes: r.notes || null }));
    if (!items.length) { this.toast.info('سجّل حالة طالب واحد على الأقل'); return; }
    this.saving.set(true);
    this.api.saveAttendance(sh.session.id, items).subscribe({
      next: res => { this.saving.set(false); this.setSheet(res); this.toast.success('تم حفظ كشف الحضور'); this.loadSessions(); },
      error: () => this.saving.set(false)
    });
  }

  quick() {
    const sh = this.sheet();
    const code = this.quickCode.trim();
    if (!sh || !code) return;
    if (this.dirty()) {
      // Apply locally so unsaved changes are kept; it will be saved with the sheet.
      const row = this.rows().find(r => r.code.toUpperCase() === code.toUpperCase());
      if (!row) { this.toast.error('الطالب غير موجود في هذه المجموعة'); return; }
      this.set(row, 'Present');
      this.toast.success(`حضور: ${row.fullName}`);
      this.quickCode = '';
      return;
    }
    this.api.quickAttendance(sh.session.id, code).subscribe(r => {
      this.toast.success(`حضور: ${r.fullName}`);
      this.quickCode = '';
      const row = this.rows().find(x => x.studentId === r.studentId);
      if (row) { row.status = 'Present'; this.rows.set([...this.rows()]); }
      this.loadSessions();
    });
  }

  async deleteSession() {
    const sh = this.sheet();
    if (!sh || !(await this.confirm.ask('حذف هذه الحصة وكل سجلات الحضور الخاصة بها؟', { confirmText: 'حذف' }))) return;
    this.api.deleteSession(sh.session.id).subscribe(() => {
      this.toast.success('تم حذف الحصة');
      this.sheet.set(null);
      this.loadSessions();
    });
  }
}
