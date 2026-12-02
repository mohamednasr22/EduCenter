import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { MONTHS } from '../core/labels';
import { Dashboard } from '../core/models';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, ...SHARED],
  template: `
    @if (data(); as d) {
      <div class="row g-3 mb-3">
        <div class="col-6 col-xl-3">
          <a routerLink="/students" class="card-x stat text-decoration-none text-body">
            <div class="stat-icon tone-brand"><i class="bi bi-people-fill"></i></div>
            <div><div class="stat-value">{{ d.studentsCount }}</div><div class="stat-label">طالب نشط</div></div>
          </a>
        </div>
        <div class="col-6 col-xl-3">
          <a routerLink="/teachers" class="card-x stat text-decoration-none text-body">
            <div class="stat-icon tone-violet"><i class="bi bi-person-badge-fill"></i></div>
            <div><div class="stat-value">{{ d.teachersCount }}</div><div class="stat-label">مدرس</div></div>
          </a>
        </div>
        <div class="col-6 col-xl-3">
          <a routerLink="/groups" class="card-x stat text-decoration-none text-body">
            <div class="stat-icon tone-blue"><i class="bi bi-collection-fill"></i></div>
            <div><div class="stat-value">{{ d.groupsCount }}</div><div class="stat-label">مجموعة</div></div>
          </a>
        </div>
        <div class="col-6 col-xl-3">
          <a routerLink="/payments" [queryParams]="{ tab: 'unpaid' }" class="card-x stat text-decoration-none text-body">
            <div class="stat-icon tone-amber"><i class="bi bi-hourglass-split"></i></div>
            <div><div class="stat-value">{{ d.unpaidThisMonth }}</div><div class="stat-label">اشتراك متأخر هذا الشهر</div></div>
          </a>
        </div>
      </div>

      @if (auth.isAdmin()) {
        <div class="row g-3 mb-3">
          <div class="col-md-4">
            <div class="card-x stat">
              <div class="stat-icon tone-green"><i class="bi bi-arrow-down-circle-fill"></i></div>
              <div><div class="stat-value">{{ d.incomeThisMonth | money }}</div><div class="stat-label">إيرادات الشهر</div></div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="card-x stat">
              <div class="stat-icon tone-red"><i class="bi bi-arrow-up-circle-fill"></i></div>
              <div><div class="stat-value">{{ d.expensesThisMonth | money }}</div><div class="stat-label">مصروفات الشهر</div></div>
            </div>
          </div>
          <div class="col-md-4">
            <div class="card-x stat">
              <div class="stat-icon" [class.tone-green]="(d.netThisMonth ?? 0) >= 0" [class.tone-red]="(d.netThisMonth ?? 0) < 0">
                <i class="bi bi-wallet-fill"></i>
              </div>
              <div><div class="stat-value">{{ d.netThisMonth | money }}</div><div class="stat-label">صافي الشهر</div></div>
            </div>
          </div>
        </div>
      }

      <div class="row g-3">
        <div class="col-lg-7">
          <div class="card-x h-100">
            <div class="card-x-header">
              <h2><i class="bi bi-calendar-day text-primary"></i> مجموعات اليوم</h2>
              <span class="badge-soft badge-info ms-auto">{{ d.todaySessions }} حصة مسجلة · {{ d.todayAttendance }} حضور</span>
            </div>
            @if (d.todayGroups.length) {
              <div class="table-responsive">
                <table class="table table-x">
                  <thead><tr><th>المجموعة</th><th>المدرس</th><th>الموعد</th><th>القاعة</th><th>الطلاب</th><th></th></tr></thead>
                  <tbody>
                    @for (g of d.todayGroups; track g.id) {
                      <tr>
                        <td class="fw-semibold">{{ g.name }}</td>
                        <td>{{ g.teacherName }}</td>
                        <td class="text-nowrap">{{ g.startTime | time12 }} - {{ g.endTime | time12 }}</td>
                        <td>{{ g.room || '—' }}</td>
                        <td>{{ g.studentsCount }}</td>
                        <td><a class="btn btn-sm btn-outline-primary" routerLink="/attendance" [queryParams]="{ groupId: g.id }">تسجيل الحضور</a></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <app-empty text="لا توجد مجموعات اليوم" icon="bi-calendar-x" />
            }
          </div>
        </div>

        <div class="col-lg-5">
          @if (auth.isAdmin() && d.last6Months?.length) {
            <div class="card-x mb-3">
              <div class="card-x-header">
                <h2><i class="bi bi-bar-chart-fill text-primary"></i> آخر 6 شهور</h2>
                <div class="ms-auto small">
                  <span class="legend-dot bar-income"></span>إيرادات
                  <span class="legend-dot bar-expense ms-2"></span>مصروفات
                </div>
              </div>
              <div class="card-x-body">
                <div class="bars">
                  @for (m of d.last6Months; track m.month) {
                    <div class="bar-group" [title]="monthLabel(m.month) + ': ' + (m.income | money) + ' / ' + (m.expenses | money)">
                      <div class="bar-pair">
                        <div class="bar bar-income" [style.height.%]="pct(m.income)"></div>
                        <div class="bar bar-expense" [style.height.%]="pct(m.expenses)"></div>
                      </div>
                      <div class="bar-label">{{ monthLabel(m.month) }}</div>
                    </div>
                  }
                </div>
              </div>
            </div>
          }

          <div class="card-x">
            <div class="card-x-header">
              <h2><i class="bi bi-receipt text-primary"></i> آخر المدفوعات</h2>
              <a routerLink="/payments" class="ms-auto small">عرض الكل</a>
            </div>
            @if (d.recentPayments.length) {
              <ul class="list-group list-group-flush">
                @for (p of d.recentPayments; track p.id) {
                  <li class="list-group-item d-flex align-items-center gap-2 py-2">
                    <div class="flex-grow-1">
                      <div class="fw-semibold">{{ p.studentName }}</div>
                      <div class="small text-muted">{{ p.groupName }} · {{ p.month | monthName: p.year }}</div>
                    </div>
                    <div class="fw-bold text-success text-nowrap">{{ p.amount | money }}</div>
                  </li>
                }
              </ul>
            } @else {
              <app-empty text="لا توجد مدفوعات بعد" icon="bi-receipt" />
            }
          </div>
        </div>
      </div>
    } @else {
      <div class="loading-bar"></div>
    }
  `
})
export class DashboardComponent {
  private api = inject(ApiService);
  auth = inject(AuthService);
  data = signal<Dashboard | null>(null);

  private max = computed(() => {
    const months = this.data()?.last6Months ?? [];
    return Math.max(1, ...months.flatMap(m => [m.income, m.expenses]));
  });

  constructor() {
    this.api.dashboard().subscribe(d => this.data.set(d));
  }

  pct(v: number) { return Math.round((v / this.max()) * 100); }
  monthLabel(m: number) { return MONTHS[m - 1]; }
}
