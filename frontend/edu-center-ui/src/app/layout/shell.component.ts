import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { ROLE_LABELS } from '../core/labels';
import { environment } from '../../environments/environment';

interface NavItem { path: string; label: string; icon: string; adminOnly?: boolean; }

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell" [class.sidebar-open]="menuOpen()">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-logo"><i class="bi bi-mortarboard-fill"></i></div>
          <div>
            <div class="brand-name">{{ appName }}</div>
            <div class="brand-sub">نظام إدارة متكامل</div>
          </div>
        </div>

        <nav class="nav-list">
          @for (item of nav(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="active" class="nav-item" (click)="menuOpen.set(false)">
              <i class="bi" [class]="item.icon"></i>
              <span>{{ item.label }}</span>
              @if (item.adminOnly) { <span class="nav-badge">مدير</span> }
            </a>
          }
        </nav>

        <div class="sidebar-footer">
          <a routerLink="/profile" class="user-chip" (click)="menuOpen.set(false)">
            <div class="avatar">{{ initials() }}</div>
            <div class="flex-grow-1 overflow-hidden">
              <div class="fw-semibold text-truncate">{{ auth.user()?.fullName }}</div>
              <div class="small opacity-75">{{ roleLabel() }}</div>
            </div>
          </a>
          <button class="btn btn-sm btn-logout w-100 mt-2" (click)="auth.logout()">
            <i class="bi bi-box-arrow-left"></i> تسجيل الخروج
          </button>
        </div>
      </aside>

      <div class="sidebar-overlay" (click)="menuOpen.set(false)"></div>

      <main class="main">
        <header class="topbar">
          <button class="btn btn-light d-lg-none" (click)="menuOpen.set(true)" aria-label="القائمة">
            <i class="bi bi-list fs-5"></i>
          </button>
          <h1 class="page-title">{{ title() }}</h1>
          <div class="ms-auto small text-muted d-none d-md-block">{{ today }}</div>
        </header>
        <section class="content">
          <router-outlet />
        </section>
      </main>
    </div>
  `
})
export class ShellComponent {
  auth = inject(AuthService);
  private router = inject(Router);

  appName = environment.appName;
  menuOpen = signal(false);
  title = signal('');
  today = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());

  private items: NavItem[] = [
    { path: '/dashboard', label: 'الرئيسية', icon: 'bi-speedometer2' },
    { path: '/students', label: 'الطلاب', icon: 'bi-people' },
    { path: '/teachers', label: 'المدرسين', icon: 'bi-person-badge' },
    { path: '/groups', label: 'المجموعات', icon: 'bi-collection' },
    { path: '/attendance', label: 'الحضور والغياب', icon: 'bi-calendar-check' },
    { path: '/payments', label: 'الاشتراكات', icon: 'bi-cash-coin' },
    { path: '/exams', label: 'الامتحانات', icon: 'bi-journal-text' },
    { path: '/expenses', label: 'المصروفات', icon: 'bi-wallet2', adminOnly: true },
    { path: '/reports', label: 'التقارير المالية', icon: 'bi-graph-up-arrow', adminOnly: true },
    { path: '/users', label: 'المستخدمين', icon: 'bi-shield-lock', adminOnly: true }
  ];

  nav = computed(() => this.items.filter(i => !i.adminOnly || this.auth.isAdmin()));
  roleLabel = computed(() => ROLE_LABELS[this.auth.user()?.role ?? 'Employee']);
  initials = computed(() => (this.auth.user()?.fullName ?? '؟').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join(' '));

  constructor() {
    this.updateTitle();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.updateTitle());
  }

  private updateTitle() {
    let r = this.router.routerState.snapshot.root;
    while (r.firstChild) r = r.firstChild;
    this.title.set(r.title ?? '');
  }
}
