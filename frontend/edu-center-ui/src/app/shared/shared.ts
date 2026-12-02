import { Component, EventEmitter, Input, Output, Pipe, PipeTransform } from '@angular/core';
import { ATTENDANCE_LABELS, EXPENSE_CATEGORY_LABELS, MONTHS, PAYMENT_METHOD_LABELS, ROLE_LABELS, formatTime } from '../core/labels';

/** Simple modal dialog: <app-modal [open]="x" title=".." (closed)="x=false"> ... </app-modal> */
@Component({
  selector: 'app-modal',
  standalone: true,
  template: `
    @if (open) {
      <div class="app-modal-backdrop" (click)="closed.emit()"></div>
      <div class="app-modal" role="dialog" [class.app-modal-lg]="size === 'lg'">
        <div class="app-modal-header">
          <h5 class="m-0">{{ title }}</h5>
          <button type="button" class="btn-close" aria-label="إغلاق" (click)="closed.emit()"></button>
        </div>
        <div class="app-modal-body"><ng-content /></div>
        <div class="app-modal-footer"><ng-content select="[footer]" /></div>
      </div>
    }
  `
})
export class ModalComponent {
  @Input() open = false;
  @Input() title = '';
  @Input() size: 'md' | 'lg' = 'md';
  @Output() closed = new EventEmitter<void>();
}

@Component({
  selector: 'app-pager',
  standalone: true,
  template: `
    @if (total > pageSize) {
      <div class="d-flex align-items-center justify-content-between mt-3 small text-muted">
        <span>عرض {{ (page - 1) * pageSize + 1 }} - {{ min(page * pageSize, total) }} من {{ total }}</span>
        <div class="btn-group btn-group-sm">
          <button class="btn btn-outline-secondary" [disabled]="page <= 1" (click)="change.emit(page - 1)">
            <i class="bi bi-chevron-right"></i> السابق
          </button>
          <button class="btn btn-outline-secondary" [disabled]="page * pageSize >= total" (click)="change.emit(page + 1)">
            التالي <i class="bi bi-chevron-left"></i>
          </button>
        </div>
      </div>
    }
  `
})
export class PagerComponent {
  @Input() page = 1;
  @Input() pageSize = 20;
  @Input() total = 0;
  @Output() change = new EventEmitter<number>();
  min = Math.min;
}

@Component({
  selector: 'app-empty',
  standalone: true,
  template: `<div class="empty-state"><i class="bi" [class]="icon"></i><p>{{ text }}</p></div>`
})
export class EmptyStateComponent {
  @Input() text = 'لا توجد بيانات';
  @Input() icon = 'bi-inbox';
}

@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  private fmt = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
  transform(v: number | null | undefined): string {
    return v === null || v === undefined ? '—' : `${this.fmt.format(v)} ج.م`;
  }
}

@Pipe({ name: 'label', standalone: true })
export class LabelPipe implements PipeTransform {
  transform(v: string | null | undefined, kind: 'attendance' | 'method' | 'expense' | 'role'): string {
    if (!v) return '—';
    const map: Record<string, Record<string, string>> = {
      attendance: ATTENDANCE_LABELS, method: PAYMENT_METHOD_LABELS, expense: EXPENSE_CATEGORY_LABELS, role: ROLE_LABELS
    };
    return map[kind][v] ?? v;
  }
}

@Pipe({ name: 'monthName', standalone: true })
export class MonthNamePipe implements PipeTransform {
  transform(month: number, year?: number): string {
    return `${MONTHS[month - 1] ?? month}${year ? ' ' + year : ''}`;
  }
}

@Pipe({ name: 'time12', standalone: true })
export class Time12Pipe implements PipeTransform {
  transform(v: string | null | undefined): string { return formatTime(v); }
}

@Pipe({ name: 'arDate', standalone: true })
export class ArDatePipe implements PipeTransform {
  private dateFmt = new Intl.DateTimeFormat('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
  private dateTimeFmt = new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  });
  transform(v: string | null | undefined, withTime = false): string {
    if (!v) return '—';
    // Date-only strings (yyyy-MM-dd) are parsed as local dates.
    const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : new Date(v);
    return (withTime ? this.dateTimeFmt : this.dateFmt).format(d);
  }
}

export const SHARED = [ModalComponent, PagerComponent, EmptyStateComponent, MoneyPipe, LabelPipe, MonthNamePipe, Time12Pipe, ArDatePipe];
