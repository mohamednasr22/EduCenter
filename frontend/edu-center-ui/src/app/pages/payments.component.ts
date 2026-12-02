import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MONTHS, PAYMENT_METHOD_LABELS, entries } from '../core/labels';
import { Group, Payment, PaymentMethod, Student, StudentGroup, UnpaidStudent } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';
import { environment } from '../../environments/environment';

type Tab = 'collect' | 'history' | 'unpaid';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [FormsModule, RouterLink, ...SHARED],
  template: `
    <ul class="nav nav-pills mb-3 gap-2 no-print">
      <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'collect'" (click)="setTab('collect')"><i class="bi bi-cash-coin"></i> تحصيل اشتراك</button></li>
      <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'history'" (click)="setTab('history')"><i class="bi bi-receipt"></i> سجل المدفوعات</button></li>
      <li class="nav-item"><button class="nav-link" [class.active]="tab() === 'unpaid'" (click)="setTab('unpaid')"><i class="bi bi-hourglass-split"></i> المتأخرين في الدفع</button></li>
    </ul>

    @switch (tab()) {
      @case ('collect') {
        <div class="row g-3">
          <div class="col-lg-7">
            <div class="card-x">
              <div class="card-x-header"><h3>بيانات الاشتراك</h3></div>
              <div class="card-x-body">
                <label class="form-label">الطالب</label>
                @if (student(); as s) {
                  <div class="d-flex align-items-center gap-2 p-2 border rounded-3 mb-3">
                    <span class="code-chip">{{ s.code }}</span>
                    <span class="fw-semibold flex-grow-1">{{ s.fullName }}</span>
                    <button class="btn btn-sm btn-light" (click)="clearStudent()"><i class="bi bi-x-lg"></i></button>
                  </div>
                } @else {
                  <div class="position-relative mb-3">
                    <input class="form-control" placeholder="ابحث بالاسم أو الكود أو الهاتف..." [(ngModel)]="studentQuery" (ngModelChange)="studentQ$.next($event)" autofocus>
                    @if (studentResults().length) {
                      <div class="list-group position-absolute w-100 shadow" style="z-index:10">
                        @for (s of studentResults(); track s.id) {
                          <button class="list-group-item list-group-item-action" (click)="pickStudent(s)">
                            <span class="code-chip">{{ s.code }}</span> {{ s.fullName }} <small class="text-muted">· {{ s.gradeLevel }}</small>
                          </button>
                        }
                      </div>
                    }
                  </div>
                }

                @if (student()) {
                  <form (ngSubmit)="collect()">
                    <div class="row g-3">
                      <div class="col-12">
                        <label class="form-label">المجموعة *</label>
                        <select class="form-select" name="group" [(ngModel)]="groupId" (ngModelChange)="onGroup()">
                          <option [ngValue]="null" disabled>اختر المجموعة</option>
                          @for (g of studentGroups(); track g.groupId) { <option [ngValue]="g.groupId">{{ g.groupName }} ({{ g.monthlyFee | money }})</option> }
                        </select>
                        @if (!studentGroups().length) { <div class="form-text text-danger">الطالب غير مسجل في أي مجموعة نشطة</div> }
                      </div>
                      <div class="col-6">
                        <label class="form-label">الشهر *</label>
                        <select class="form-select" name="month" [(ngModel)]="month">
                          @for (m of months; track $index) { <option [ngValue]="$index + 1">{{ m }}</option> }
                        </select>
                      </div>
                      <div class="col-6">
                        <label class="form-label">السنة *</label>
                        <input type="number" class="form-control" name="year" [(ngModel)]="year">
                      </div>
                      <div class="col-md-4">
                        <label class="form-label">المبلغ المدفوع *</label>
                        <input type="number" min="0" class="form-control" name="amount" [(ngModel)]="amount">
                      </div>
                      <div class="col-md-4">
                        <label class="form-label">خصم</label>
                        <input type="number" min="0" class="form-control" name="discount" [(ngModel)]="discount" (ngModelChange)="applyDiscount()">
                      </div>
                      <div class="col-md-4">
                        <label class="form-label">طريقة الدفع</label>
                        <select class="form-select" name="method" [(ngModel)]="method">
                          @for (m of methods; track m.value) { <option [value]="m.value">{{ m.label }}</option> }
                        </select>
                      </div>
                      <div class="col-12">
                        <label class="form-label">ملاحظات</label>
                        <input class="form-control" name="notes" [(ngModel)]="notes">
                      </div>
                      <div class="col-12">
                        <button class="btn btn-primary btn-lg w-100" [disabled]="!groupId || saving()"><i class="bi bi-check2-circle"></i> تأكيد التحصيل وطباعة الإيصال</button>
                      </div>
                    </div>
                  </form>
                }
              </div>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="card-x">
              <div class="card-x-header"><h3>آخر مدفوعات الطالب</h3></div>
              @if (studentPayments().length) {
                <ul class="list-group list-group-flush">
                  @for (p of studentPayments(); track p.id) {
                    <li class="list-group-item d-flex">
                      <div class="flex-grow-1"><div class="fw-semibold small">{{ p.groupName }}</div><div class="small text-muted">{{ p.month | monthName: p.year }}</div></div>
                      <div class="fw-bold">{{ p.amount | money }}</div>
                    </li>
                  }
                </ul>
              } @else { <app-empty text="اختر طالباً لعرض مدفوعاته" icon="bi-receipt" /> }
            </div>
          </div>
        </div>
      }

      @case ('history') {
        <div class="card-x">
          <div class="card-x-header">
            <div class="search-box"><i class="bi bi-search"></i>
              <input class="form-control" placeholder="رقم الإيصال أو اسم/كود الطالب" [(ngModel)]="hSearch" (keyup.enter)="loadHistory(1)">
            </div>
            <select class="form-select w-auto" [(ngModel)]="hGroup" (ngModelChange)="loadHistory(1)">
              <option [ngValue]="null">كل المجموعات</option>
              @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
            </select>
            <input type="date" class="form-control w-auto" [(ngModel)]="hFrom" (change)="loadHistory(1)" title="من">
            <input type="date" class="form-control w-auto" [(ngModel)]="hTo" (change)="loadHistory(1)" title="إلى">
            <span class="ms-auto fw-semibold">الإجمالي في الصفحة: {{ pageTotal() | money }}</span>
          </div>
          @if (history().length) {
            <div class="table-responsive">
              <table class="table table-x">
                <thead><tr><th>الإيصال</th><th>الطالب</th><th>المجموعة</th><th>عن شهر</th><th>المبلغ</th><th>خصم</th><th>الطريقة</th><th>التاريخ</th><th>المستلم</th><th></th></tr></thead>
                <tbody>
                  @for (p of history(); track p.id) {
                    <tr>
                      <td><span class="code-chip">{{ p.receiptNo }}</span></td>
                      <td><a [routerLink]="['/students', p.studentId]">{{ p.studentName }}</a></td>
                      <td>{{ p.groupName }}</td>
                      <td>{{ p.month | monthName: p.year }}</td>
                      <td class="fw-semibold">{{ p.amount | money }}</td>
                      <td>{{ p.discount ? (p.discount | money) : '—' }}</td>
                      <td>{{ p.method | label: 'method' }}</td>
                      <td class="small">{{ p.paidAt | arDate: true }}</td>
                      <td class="small">{{ p.receivedBy || '—' }}</td>
                      <td class="text-nowrap text-end">
                        <button class="btn btn-light icon-btn" title="طباعة" (click)="receipt.set(p)"><i class="bi bi-printer"></i></button>
                        @if (auth.isAdmin()) {
                          <button class="btn btn-light icon-btn ms-1 text-danger" title="حذف" (click)="remove(p)"><i class="bi bi-trash"></i></button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else { <app-empty text="لا توجد مدفوعات" icon="bi-receipt" /> }
          <div class="px-3 pb-3"><app-pager [page]="hPage" [pageSize]="20" [total]="hTotal()" (change)="loadHistory($event)" /></div>
        </div>
      }

      @case ('unpaid') {
        <div class="card-x">
          <div class="card-x-header">
            <select class="form-select w-auto" [(ngModel)]="uGroup" (ngModelChange)="loadUnpaid()">
              <option [ngValue]="null">كل المجموعات</option>
              @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}</option> }
            </select>
            <select class="form-select w-auto" [(ngModel)]="uMonth" (ngModelChange)="loadUnpaid()">
              @for (m of months; track $index) { <option [ngValue]="$index + 1">{{ m }}</option> }
            </select>
            <input type="number" class="form-control" style="width:110px" [(ngModel)]="uYear" (change)="loadUnpaid()">
            <span class="ms-auto badge-soft badge-warning">{{ unpaid().length }} طالب · {{ unpaidTotal() | money }}</span>
          </div>
          @if (unpaid().length) {
            <div class="table-responsive">
              <table class="table table-x">
                <thead><tr><th>الكود</th><th>الطالب</th><th>الهاتف</th><th>ولي الأمر</th><th>المجموعة</th><th>الاشتراك</th><th></th></tr></thead>
                <tbody>
                  @for (u of unpaid(); track u.studentId + '-' + u.groupId) {
                    <tr>
                      <td><span class="code-chip">{{ u.code }}</span></td>
                      <td><a [routerLink]="['/students', u.studentId]" class="fw-semibold">{{ u.fullName }}</a></td>
                      <td class="phone">{{ u.phone }}</td>
                      <td class="phone">{{ u.parentPhone || '—' }}</td>
                      <td>{{ u.groupName }}</td>
                      <td>{{ u.monthlyFee | money }}</td>
                      <td class="text-end text-nowrap">
                        @if (u.parentPhone || u.phone) {
                          <a class="btn btn-sm btn-light" target="_blank" [href]="whatsapp(u)" title="تذكير واتساب"><i class="bi bi-whatsapp text-success"></i></a>
                        }
                        <button class="btn btn-sm btn-primary ms-1" (click)="collectFor(u)">تحصيل</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else { <app-empty text="كل الطلاب دفعوا اشتراك هذا الشهر 🎉" icon="bi-check2-circle" /> }
        </div>
      }
    }

    <app-modal [open]="!!receipt()" title="إيصال استلام" (closed)="receipt.set(null)">
      @if (receipt(); as r) {
        <div id="receipt" class="text-center">
          <div class="fw-800 fs-5">{{ appName }}</div>
          <div class="small text-muted mb-3">إيصال استلام اشتراك</div>
          <table class="table table-sm text-start">
            <tbody>
              <tr><th>رقم الإيصال</th><td class="ltr">{{ r.receiptNo }}</td></tr>
              <tr><th>الطالب</th><td>{{ r.studentName }} ({{ r.studentCode }})</td></tr>
              <tr><th>المجموعة</th><td>{{ r.groupName }}</td></tr>
              <tr><th>عن شهر</th><td>{{ r.month | monthName: r.year }}</td></tr>
              <tr><th>المبلغ</th><td class="fw-bold">{{ r.amount | money }}</td></tr>
              @if (r.discount) { <tr><th>خصم</th><td>{{ r.discount | money }}</td></tr> }
              <tr><th>طريقة الدفع</th><td>{{ r.method | label: 'method' }}</td></tr>
              <tr><th>التاريخ</th><td>{{ r.paidAt | arDate: true }}</td></tr>
              <tr><th>المستلم</th><td>{{ r.receivedBy || '—' }}</td></tr>
            </tbody>
          </table>
        </div>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="receipt.set(null)">إغلاق</button>
        <button class="btn btn-primary" (click)="printReceipt()"><i class="bi bi-printer"></i> طباعة</button>
      </ng-container>
    </app-modal>
  `
})
export class PaymentsComponent implements OnInit {
  @Input('tab') set tabInput(v: string | undefined) { if (v === 'history' || v === 'unpaid' || v === 'collect') this.tab.set(v); }
  @Input() studentId?: string;
  @Input('groupId') groupIdParam?: string;

  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  auth = inject(AuthService);

  appName = environment.appName;
  months = MONTHS;
  methods = entries(PAYMENT_METHOD_LABELS);
  tab = signal<Tab>('collect');
  groups = signal<Group[]>([]);
  saving = signal(false);
  receipt = signal<Payment | null>(null);

  // collect
  studentQuery = '';
  studentQ$ = new Subject<string>();
  studentResults = signal<Student[]>([]);
  student = signal<Student | null>(null);
  studentGroups = signal<StudentGroup[]>([]);
  studentPayments = signal<Payment[]>([]);
  groupId: number | null = null;
  year = new Date().getFullYear();
  month = new Date().getMonth() + 1;
  amount = 0;
  discount = 0;
  method: PaymentMethod = 'Cash';
  notes = '';

  // history
  history = signal<Payment[]>([]);
  hTotal = signal(0);
  hPage = 1;
  hSearch = '';
  hGroup: number | null = null;
  hFrom = '';
  hTo = '';

  // unpaid
  unpaid = signal<UnpaidStudent[]>([]);
  uGroup: number | null = null;
  uYear = new Date().getFullYear();
  uMonth = new Date().getMonth() + 1;

  constructor() {
    this.studentQ$.pipe(
      debounceTime(250),
      switchMap(q => this.api.students({ search: q, active: true, pageSize: 8 }))
    ).subscribe(r => this.studentResults.set(this.studentQuery.trim() ? r.items : []));
  }

  ngOnInit() {
    this.api.groups().subscribe(g => this.groups.set(g));
    if (this.studentId) {
      this.tab.set('collect');
      this.api.student(+this.studentId).subscribe(s => this.pickStudent(s, this.groupIdParam ? +this.groupIdParam : null));
    }
    this.loadTab();
  }

  setTab(t: Tab) { this.tab.set(t); this.loadTab(); }

  private loadTab() {
    if (this.tab() === 'history') this.loadHistory(1);
    if (this.tab() === 'unpaid') this.loadUnpaid();
  }

  pickStudent(s: Student, preselectGroup: number | null = null) {
    this.student.set(s);
    this.studentQuery = '';
    this.studentResults.set([]);
    this.api.studentDetails(s.id).subscribe(d => {
      const active = d.groups.filter(g => g.isActive);
      this.studentGroups.set(active);
      this.studentPayments.set(d.payments.slice(0, 8));
      this.groupId = preselectGroup ?? (active.length === 1 ? active[0].groupId : null);
      this.onGroup();
    });
  }

  clearStudent() {
    this.student.set(null);
    this.studentGroups.set([]);
    this.studentPayments.set([]);
    this.groupId = null;
  }

  onGroup() {
    const g = this.studentGroups().find(x => x.groupId === this.groupId);
    this.discount = 0;
    this.amount = g?.monthlyFee ?? 0;
  }

  applyDiscount() {
    const g = this.studentGroups().find(x => x.groupId === this.groupId);
    if (g) this.amount = Math.max(0, g.monthlyFee - (this.discount || 0));
  }

  collect() {
    const s = this.student();
    if (!s || !this.groupId) return;
    this.saving.set(true);
    this.api.createPayment({
      studentId: s.id, groupId: this.groupId, year: this.year, month: this.month,
      amount: this.amount || 0, discount: this.discount || 0, method: this.method, notes: this.notes || null
    }).subscribe({
      next: p => {
        this.saving.set(false);
        this.toast.success(`تم التحصيل - إيصال ${p.receiptNo}`);
        this.receipt.set(p);
        this.notes = '';
        this.pickStudent(s);
      },
      error: () => this.saving.set(false)
    });
  }

  collectFor(u: UnpaidStudent) {
    this.tab.set('collect');
    this.year = this.uYear;
    this.month = this.uMonth;
    this.api.student(u.studentId).subscribe(s => this.pickStudent(s, u.groupId));
  }

  loadHistory(page: number) {
    this.hPage = page;
    this.api.payments({ search: this.hSearch, groupId: this.hGroup, from: this.hFrom, to: this.hTo, page, pageSize: 20 })
      .subscribe(r => { this.history.set(r.items); this.hTotal.set(r.total); });
  }

  pageTotal() { return this.history().reduce((s, p) => s + p.amount, 0); }

  loadUnpaid() {
    this.api.unpaid({ groupId: this.uGroup, year: this.uYear, month: this.uMonth }).subscribe(u => this.unpaid.set(u));
  }

  unpaidTotal() { return this.unpaid().reduce((s, u) => s + u.monthlyFee, 0); }

  whatsapp(u: UnpaidStudent) {
    let phone = (u.parentPhone || u.phone).replace(/\D/g, '');
    if (phone.startsWith('0')) phone = '2' + phone; // Egypt country code
    const text = `السلام عليكم، نذكركم بموعد سداد اشتراك شهر ${MONTHS[this.uMonth - 1]} لمجموعة ${u.groupName} للطالب/ة ${u.fullName}. شكراً لكم - ${this.appName}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  }

  async remove(p: Payment) {
    if (!(await this.confirm.ask(`حذف الإيصال ${p.receiptNo} بمبلغ ${p.amount}؟`, { confirmText: 'حذف' }))) return;
    this.api.deletePayment(p.id).subscribe(() => { this.toast.success('تم حذف الإيصال'); this.loadHistory(this.hPage); });
  }

  printReceipt() {
    const html = document.getElementById('receipt')?.innerHTML;
    if (!html) return;
    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) { window.print(); return; }
    w.document.write(`<html dir="rtl"><head><title>إيصال</title>
      <style>body{font-family:Cairo,Tahoma,sans-serif;padding:16px}table{width:100%;border-collapse:collapse}
      th,td{padding:6px;border-bottom:1px solid #ddd;text-align:right}.text-center{text-align:center}.fw-800{font-weight:800;font-size:18px}</style>
      </head><body class="text-center">${html}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }
}
