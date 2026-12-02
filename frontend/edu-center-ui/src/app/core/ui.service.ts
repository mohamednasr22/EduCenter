import { Injectable, signal } from '@angular/core';

export interface Toast { id: number; type: 'success' | 'error' | 'info'; text: string; }

@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  success(text: string) { this.push('success', text); }
  error(text: string) { this.push('error', text); }
  info(text: string) { this.push('info', text); }

  dismiss(id: number) { this.toasts.update(list => list.filter(t => t.id !== id)); }

  private push(type: Toast['type'], text: string) {
    const id = ++this.seq;
    this.toasts.update(list => [...list.slice(-3), { id, type, text }]);
    setTimeout(() => this.dismiss(id), type === 'error' ? 6000 : 3500);
  }
}

export interface ConfirmRequest {
  title: string; message: string; confirmText: string; danger: boolean; resolve: (ok: boolean) => void;
}

/** In-app confirmation dialog (no blocking browser confirm()). */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmRequest | null>(null);

  ask(message: string, opts: { title?: string; confirmText?: string; danger?: boolean } = {}): Promise<boolean> {
    return new Promise(resolve => {
      this.current.set({
        title: opts.title ?? 'تأكيد',
        message,
        confirmText: opts.confirmText ?? 'تأكيد',
        danger: opts.danger ?? true,
        resolve
      });
    });
  }

  close(ok: boolean) {
    const c = this.current();
    this.current.set(null);
    c?.resolve(ok);
  }
}
