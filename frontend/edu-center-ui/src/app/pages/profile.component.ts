import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth.service';
import { ToastService } from '../core/ui.service';
import { SHARED } from '../shared/shared';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, ...SHARED],
  template: `
    <div class="row g-3">
      <div class="col-lg-5">
        <div class="card-x">
          <div class="card-x-body text-center">
            <div class="avatar mx-auto mb-3" style="width:72px;height:72px;font-size:1.5rem">{{ auth.user()?.fullName?.[0] }}</div>
            <h2 class="fs-5 fw-800 mb-1">{{ auth.user()?.fullName }}</h2>
            <div class="text-muted ltr">{{ auth.user()?.userName }}</div>
            <span class="badge-soft badge-info d-inline-block mt-2">{{ auth.user()?.role | label: 'role' }}</span>
          </div>
        </div>
      </div>
      <div class="col-lg-7">
        <div class="card-x">
          <div class="card-x-header"><h3>تغيير كلمة المرور</h3></div>
          <form class="card-x-body" (ngSubmit)="save()">
            <div class="mb-3">
              <label class="form-label">كلمة المرور الحالية</label>
              <input type="password" class="form-control" name="current" [(ngModel)]="current" required autocomplete="current-password">
            </div>
            <div class="mb-3">
              <label class="form-label">كلمة المرور الجديدة (6 أحرف على الأقل)</label>
              <input type="password" class="form-control" name="next" [(ngModel)]="next" required minlength="6" autocomplete="new-password">
            </div>
            <div class="mb-3">
              <label class="form-label">تأكيد كلمة المرور الجديدة</label>
              <input type="password" class="form-control" name="confirm" [(ngModel)]="confirm" required autocomplete="new-password">
            </div>
            <button class="btn btn-primary" [disabled]="saving()"><i class="bi bi-shield-check"></i> حفظ</button>
          </form>
        </div>
      </div>
    </div>
  `
})
export class ProfileComponent {
  auth = inject(AuthService);
  private toast = inject(ToastService);
  saving = signal(false);
  current = '';
  next = '';
  confirm = '';

  save() {
    if (this.next.length < 6) { this.toast.error('كلمة المرور الجديدة قصيرة'); return; }
    if (this.next !== this.confirm) { this.toast.error('كلمتا المرور غير متطابقتين'); return; }
    this.saving.set(true);
    this.auth.changePassword(this.current, this.next).subscribe({
      next: () => { this.saving.set(false); this.current = this.next = this.confirm = ''; this.toast.success('تم تغيير كلمة المرور'); },
      error: () => this.saving.set(false)
    });
  }
}
