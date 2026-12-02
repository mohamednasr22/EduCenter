import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { todayIso } from '../core/labels';
import { FinancialReport } from '../core/models';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [FormsModule, ...SHARED],
  template: `
    <div class="toolbar">
      <label class="small fw-semibold">من</label>
      <input type="date" class="form-control w-auto" [(ngModel)]="from">
      <label class="small fw-semibold">إلى</label>
      <input type="date" class="form-control w-auto" [(ngModel)]="to">
      <button class="btn btn-primary" (click)="load()"><i class="bi bi-arrow-repeat"></i> عرض التقرير</button>
      <div class="btn-group ms-2">
        <button class="btn btn-light" (click)="preset('month')">هذا الشهر</button>
        <button class="btn btn-light" (click)="preset('last')">الشهر السابق</button>
        <button class="btn btn-light" (click)="preset('year')">هذه السنة</button>
      </div>
      <button class="btn btn-outline-secondary ms-auto" (click)="print()"><i class="bi bi-printer"></i> طباعة</button>
    </div>

    @if (report(); as r) {
      <div class="row g-3 mb-3">
        <div class="col-md-4"><div class="card-x stat"><div class="stat-icon tone-green"><i class="bi bi-arrow-down-circle-fill"></i></div>
          <div><div class="stat-value">{{ r.totalIncome | money }}</div><div class="stat-label">إجمالي الإيرادات</div></div></div></div>
        <div class="col-md-4"><div class="card-x stat"><div class="stat-icon tone-red"><i class="bi bi-arrow-up-circle-fill"></i></div>
          <div><div class="stat-value">{{ r.totalExpenses | money }}</div><div class="stat-label">إجمالي المصروفات</div></div></div></div>
        <div class="col-md-4"><div class="card-x stat">
          <div class="stat-icon" [class.tone-green]="r.net >= 0" [class.tone-red]="r.net < 0"><i class="bi bi-wallet-fill"></i></div>
          <div><div class="stat-value">{{ r.net | money }}</div><div class="stat-label">صافي الربح</div></div></div></div>
      </div>

      <div class="row g-3">
        <div class="col-lg-7">
          <div class="card-x mb-3">
            <div class="card-x-header"><h3>الإيرادات حسب المجموعة</h3></div>
            @if (r.incomeByGroup.length) {
              <table class="table table-x">
                <thead><tr><th>المجموعة</th><th>المدرس</th><th>عدد الإيصالات</th><th>الإيراد</th></tr></thead>
                <tbody>
                  @for (g of r.incomeByGroup; track g.groupId) {
                    <tr><td class="fw-semibold">{{ g.groupName }}</td><td>{{ g.teacherName }}</td><td>{{ g.paymentsCount }}</td><td>{{ g.income | money }}</td></tr>
                  }
                </tbody>
              </table>
            } @else { <app-empty text="لا توجد إيرادات في الفترة" /> }
          </div>

          <div class="card-x">
            <div class="card-x-header"><h3>مستحقات المدرسين</h3></div>
            @if (r.teacherShares.length) {
              <div class="table-responsive">
                <table class="table table-x">
                  <thead><tr><th>المدرس</th><th>النسبة</th><th>إيراد مجموعاته</th><th>المستحق</th><th>تم صرفه</th><th>المتبقي</th></tr></thead>
                  <tbody>
                    @for (t of r.teacherShares; track t.teacherId) {
                      <tr>
                        <td class="fw-semibold">{{ t.teacherName }}</td><td>{{ t.sharePercentage }}%</td><td>{{ t.income | money }}</td>
                        <td>{{ t.share | money }}</td><td>{{ t.paidToTeacher | money }}</td>
                        <td><span class="badge-soft" [class.badge-warning]="t.remaining > 0" [class.badge-success]="t.remaining <= 0">{{ t.remaining | money }}</span></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="small text-muted p-3 pt-0">يتم احتساب المصروفات من بند "مستحقات مدرسين" كمبالغ مصروفة للمدرس.</div>
            } @else { <app-empty text="لا توجد بيانات" /> }
          </div>
        </div>

        <div class="col-lg-5">
          <div class="card-x">
            <div class="card-x-header"><h3>المصروفات حسب البند</h3></div>
            @if (r.expensesByCategory.length) {
              <div class="card-x-body d-grid gap-3">
                @for (c of r.expensesByCategory; track c.category) {
                  <div>
                    <div class="d-flex justify-content-between small mb-1">
                      <span class="fw-semibold">{{ c.category | label: 'expense' }}</span><span>{{ c.total | money }}</span>
                    </div>
                    <div class="progress" style="height:8px"><div class="progress-bar bg-danger" [style.width.%]="c.total * 100 / r.totalExpenses"></div></div>
                  </div>
                }
              </div>
            } @else { <app-empty text="لا توجد مصروفات في الفترة" /> }
          </div>
        </div>
      </div>
    } @else { <div class="loading-bar"></div> }
  `
})
export class ReportsComponent {
  private api = inject(ApiService);
  report = signal<FinancialReport | null>(null);
  from = '';
  to = '';

  constructor() { this.preset('month'); }

  preset(kind: 'month' | 'last' | 'year') {
    const now = new Date();
    if (kind === 'month') {
      this.from = todayIso(new Date(now.getFullYear(), now.getMonth(), 1));
      this.to = todayIso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    } else if (kind === 'last') {
      this.from = todayIso(new Date(now.getFullYear(), now.getMonth() - 1, 1));
      this.to = todayIso(new Date(now.getFullYear(), now.getMonth(), 0));
    } else {
      this.from = todayIso(new Date(now.getFullYear(), 0, 1));
      this.to = todayIso(new Date(now.getFullYear(), 11, 31));
    }
    this.load();
  }

  load() { this.api.financialReport(this.from, this.to).subscribe(r => this.report.set(r)); }
  print() { window.print(); }
}
