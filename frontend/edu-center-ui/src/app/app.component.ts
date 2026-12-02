import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmService, ToastService } from './core/ui.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <router-outlet />

    <div class="toast-stack">
      @for (t of toast.toasts(); track t.id) {
        <div class="app-toast" [class]="'app-toast-' + t.type" (click)="toast.dismiss(t.id)">
          <i class="bi" [class.bi-check-circle-fill]="t.type === 'success'"
             [class.bi-exclamation-octagon-fill]="t.type === 'error'"
             [class.bi-info-circle-fill]="t.type === 'info'"></i>
          <span>{{ t.text }}</span>
        </div>
      }
    </div>

    @if (confirm.current(); as c) {
      <div class="app-modal-backdrop" (click)="confirm.close(false)"></div>
      <div class="app-modal app-modal-sm" role="alertdialog">
        <div class="app-modal-header"><h5 class="m-0">{{ c.title }}</h5></div>
        <div class="app-modal-body"><p class="m-0">{{ c.message }}</p></div>
        <div class="app-modal-footer">
          <button class="btn btn-light" (click)="confirm.close(false)">إلغاء</button>
          <button class="btn" [class.btn-danger]="c.danger" [class.btn-primary]="!c.danger" (click)="confirm.close(true)">
            {{ c.confirmText }}
          </button>
        </div>
      </div>
    }
  `
})
export class AppComponent {
  toast = inject(ToastService);
  confirm = inject(ConfirmService);
}
