import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { EXPENSE_CATEGORY_LABELS, entries, todayIso } from '../core/labels';
import { Expense, ExpenseCategory, Teacher } from '../core/models';
import { ConfirmService, ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

interface ExpenseForm { id?: number; category: ExpenseCategory; description: string; amount: number; date: string; teacherId: number | null; }

@Component({
  selector: 'app-expenses',
  standalone: true,
  imports: [FormsModule, ...SHARED],
  template: `
    <div class="card-x">
      <div class="card-x-header">
        <input type="date" class="form-control w-auto" [(ngModel)]="from" (change)="load()" title="من">
        <input type="date" class="form-control w-auto" [(ngModel)]="to" (change)="load()" title="إلى">
        <select class="form-select w-auto" [(ngModel)]="category" (ngModelChange)="load()">
          <option [ngValue]="null">كل البنود</option>
          @for (c of categories; track c.value) { <option [ngValue]="c.value">{{ c.label }}</option> }
        </select>
        <span class="badge-soft badge-danger fs-6">الإجمالي: {{ total() | money }}</span>
        <button class="btn btn-primary ms-auto" (click)="openNew()"><i class="bi bi-plus-lg"></i> مصروف جديد</button>
      </div>
      @if (items().length) {
        <div class="table-responsive">
          <table class="table table-x">
            <thead><tr><th>التاريخ</th><th>البند</th><th>الوصف</th><th>المدرس</th><th>المبلغ</th><th>أضيف بواسطة</th><th></th></tr></thead>
            <tbody>
              @for (e of items(); track e.id) {
                <tr>
                  <td class="text-nowrap">{{ e.date | arDate }}</td>
                  <td><span class="badge-soft badge-info">{{ e.category | label: 'expense' }}</span></td>
                  <td>{{ e.description }}</td>
                  <td>{{ e.teacherName || '—' }}</td>
                  <td class="fw-semibold">{{ e.amount | money }}</td>
                  <td class="small text-muted">{{ e.createdBy || '—' }}</td>
                  <td class="text-end text-nowrap">
                    <button class="btn btn-light icon-btn" (click)="openEdit(e)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-light icon-btn ms-1 text-danger" (click)="remove(e)"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else { <app-empty text="لا توجد مصروفات في هذه الفترة" icon="bi-wallet2" /> }
    </div>

    <app-modal [open]="!!form()" [title]="form()?.id ? 'تعديل مصروف' : 'مصروف جديد'" (closed)="form.set(null)">
      @if (form(); as f) {
        <form id="expenseForm" (ngSubmit)="save()">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label">البند *</label>
              <select class="form-select" name="category" [(ngModel)]="f.category">
                @for (c of categories; track c.value) { <option [value]="c.value">{{ c.label }}</option> }
              </select>
            </div>
            <div class="col-md-6"><label class="form-label">التاريخ *</label><input type="date" class="form-control" name="date" [(ngModel)]="f.date" required></div>
            @if (f.category === 'TeacherPayment') {
              <div class="col-12">
                <label class="form-label">المدرس *</label>
                <select class="form-select" name="teacherId" [(ngModel)]="f.teacherId">
                  <option [ngValue]="null" disabled>اختر المدرس</option>
                  @for (t of teachers(); track t.id) { <option [ngValue]="t.id">{{ t.fullName }}</option> }
                </select>
              </div>
            }
            <div class="col-md-8"><label class="form-label">الوصف *</label><input class="form-control" name="description" [(ngModel)]="f.description" required></div>
            <div class="col-md-4"><label class="form-label">المبلغ *</label><input type="number" min="0" class="form-control" name="amount" [(ngModel)]="f.amount" required></div>
          </div>
        </form>
      }
      <ng-container footer>
        <button class="btn btn-light" (click)="form.set(null)">إلغاء</button>
        <button class="btn btn-primary" type="submit" form="expenseForm" [disabled]="saving()"><i class="bi bi-check2"></i> حفظ</button>
      </ng-container>
    </app-modal>
  `
})
export class ExpensesComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  categories = entries(EXPENSE_CATEGORY_LABELS);
  items = signal<Expense[]>([]);
  teachers = signal<Teacher[]>([]);
  form = signal<ExpenseForm | null>(null);
  saving = signal(false);

  from = todayIso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  to = todayIso();
  category: ExpenseCategory | null = null;

  constructor() {
    this.api.teachers().subscribe(t => this.teachers.set(t));
    this.load();
  }

  load() { this.api.expenses({ from: this.from, to: this.to, category: this.category }).subscribe(e => this.items.set(e)); }
  total() { return this.items().reduce((s, e) => s + e.amount, 0); }

  openNew() { this.form.set({ category: 'Other', description: '', amount: 0, date: todayIso(), teacherId: null }); }
  openEdit(e: Expense) { this.form.set({ id: e.id, category: e.category, description: e.description, amount: e.amount, date: e.date, teacherId: e.teacherId ?? null }); }

  save() {
    const f = this.form();
    if (!f) return;
    if (!f.description.trim() || !(f.amount > 0) || !f.date) { this.toast.error('أكمل البيانات المطلوبة'); return; }
    this.saving.set(true);
    const body = { ...f, teacherId: f.category === 'TeacherPayment' ? f.teacherId : null };
    (f.id ? this.api.updateExpense(f.id, body) : this.api.createExpense(body)).subscribe({
      next: () => { this.saving.set(false); this.form.set(null); this.toast.success('تم حفظ المصروف'); this.load(); },
      error: () => this.saving.set(false)
    });
  }

  async remove(e: Expense) {
    if (!(await this.confirm.ask(`حذف المصروف "${e.description}"؟`, { confirmText: 'حذف' }))) return;
    this.api.deleteExpense(e.id).subscribe(() => { this.toast.success('تم الحذف'); this.load(); });
  }
}
