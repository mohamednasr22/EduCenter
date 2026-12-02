import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  styles: [`
    .login-wrap { min-height: 100vh; display: grid; grid-template-columns: 1.1fr 1fr; }
    .hero { background: linear-gradient(150deg, #23267a, #3b3fb6 60%, #0fa58a); color: #fff; padding: 3rem; display: flex; flex-direction: column; justify-content: center; position: relative; overflow: hidden; }
    .hero::after { content: ''; position: absolute; width: 420px; height: 420px; border-radius: 50%; background: rgba(255,255,255,.06); bottom: -140px; left: -120px; }
    .hero h1 { font-weight: 800; font-size: 2.2rem; }
    .feature { display: flex; gap: .75rem; align-items: center; margin-top: 1rem; font-weight: 600; }
    .feature i { width: 38px; height: 38px; border-radius: 10px; background: rgba(255,255,255,.14); display: grid; place-items: center; }
    .form-side { display: flex; align-items: center; justify-content: center; padding: 2rem; }
    .login-card { width: 100%; max-width: 400px; }
    @media (max-width: 900px) { .login-wrap { grid-template-columns: 1fr; } .hero { display: none; } }
  `],
  template: `
    <div class="login-wrap">
      <div class="hero">
        <div class="fs-1 mb-3"><i class="bi bi-mortarboard-fill"></i></div>
        <h1>{{ appName }}</h1>
        <p class="opacity-75 fs-5">كل ما تحتاجه لإدارة السنتر في مكان واحد</p>
        <div class="feature"><i class="bi bi-people"></i> تسجيل الطلاب والمدرسين</div>
        <div class="feature"><i class="bi bi-calendar-check"></i> متابعة الحضور والغياب</div>
        <div class="feature"><i class="bi bi-cash-coin"></i> الاشتراكات والمصروفات</div>
        <div class="feature"><i class="bi bi-journal-text"></i> المجموعات والامتحانات</div>
      </div>

      <div class="form-side">
        <form class="login-card" (ngSubmit)="submit()" #f="ngForm">
          <h2 class="fw-800 mb-1">تسجيل الدخول</h2>
          <p class="text-muted mb-4">أدخل بيانات حسابك للمتابعة</p>

          <div class="mb-3">
            <label class="form-label" for="u">اسم المستخدم</label>
            <input id="u" name="userName" class="form-control form-control-lg" [(ngModel)]="userName" required autocomplete="username" autofocus>
          </div>
          <div class="mb-3">
            <label class="form-label" for="p">كلمة المرور</label>
            <div class="input-group">
              <input id="p" name="password" class="form-control form-control-lg" [type]="show() ? 'text' : 'password'"
                     [(ngModel)]="password" required autocomplete="current-password">
              <button type="button" class="btn btn-outline-secondary" (click)="show.set(!show())" aria-label="إظهار كلمة المرور">
                <i class="bi" [class.bi-eye]="!show()" [class.bi-eye-slash]="show()"></i>
              </button>
            </div>
          </div>

          @if (error()) { <div class="alert alert-danger py-2">{{ error() }}</div> }

          <button class="btn btn-primary btn-lg w-100" [disabled]="loading() || f.invalid">
            @if (loading()) { <span class="spinner-border spinner-border-sm"></span> } @else { دخول }
          </button>

          <div class="card-x p-3 mt-4 small text-muted">
            <div class="fw-semibold mb-1 text-body">حسابات تجريبية</div>
            <div>مدير: <span class="ltr">admin / Admin&#64;123</span></div>
            <div>موظف: <span class="ltr">employee / Employee&#64;123</span></div>
          </div>
        </form>
      </div>
    </div>
  `
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  appName = environment.appName;
  userName = '';
  password = '';
  loading = signal(false);
  error = signal('');
  show = signal(false);

  submit() {
    this.loading.set(true);
    this.error.set('');
    this.auth.login(this.userName, this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: err => {
        this.loading.set(false);
        this.error.set(err?.error?.detail ?? err?.error?.title ?? 'تعذر تسجيل الدخول');
      }
    });
  }
}
