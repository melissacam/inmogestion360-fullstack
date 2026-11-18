import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon/icon';

/** Página 404 amigable (ruta `**`). */
@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <div class="page nf">
      <section class="nf__card glass">
        <svg class="nf__art" viewBox="0 0 220 150" aria-hidden="true">
          <defs>
            <linearGradient id="nf-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="var(--c-accent)" stop-opacity=".9" />
              <stop offset="1" stop-color="var(--c-lavender)" stop-opacity=".9" />
            </linearGradient>
          </defs>
          <ellipse cx="110" cy="134" rx="78" ry="9" fill="var(--c-accent)" opacity=".12" />
          <path d="M52 70 110 26l58 44v58a6 6 0 0 1-6 6H58a6 6 0 0 1-6-6z" fill="url(#nf-g)" opacity=".18" />
          <path d="M52 70 110 26l58 44" fill="none" stroke="var(--c-accent)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          <rect x="92" y="88" width="36" height="46" rx="5" fill="var(--c-surface)" stroke="var(--c-accent)" stroke-width="3" />
          <circle cx="120" cy="112" r="2.6" fill="var(--c-accent)" />
          <text x="110" y="74" text-anchor="middle" font-size="26" font-weight="700" fill="var(--c-accent-strong)" font-family="inherit">404</text>
          <circle cx="178" cy="40" r="5" fill="var(--c-sage)" opacity=".7" />
          <circle cx="40" cy="48" r="3.5" fill="var(--c-lavender)" opacity=".8" />
        </svg>
        <h1>Esta página no existe</h1>
        <p class="muted">La dirección que buscas no está en InmoGestión 360. Puede que el enlace sea antiguo o tenga un error.</p>
        <div class="nf__actions">
          <a routerLink="/dashboard" class="btn btn--primary"><app-icon name="home" /> Ir al inicio</a>
          <button type="button" class="btn" (click)="volver()"><app-icon name="arrow-left" /> Volver atrás</button>
        </div>
      </section>
    </div>
  `,
  styles: `
    .nf {
      display: grid;
      place-items: center;
      min-height: calc(100dvh - 140px);
    }
    .nf__card {
      max-width: 520px;
      padding: var(--s-10) var(--s-8);
      text-align: center;
    }
    .nf__art {
      width: 220px;
      margin: 0 auto var(--s-4);
    }
    h1 {
      font-size: var(--fs-2xl);
    }
    p {
      margin-top: var(--s-3);
    }
    .nf__actions {
      display: flex;
      justify-content: center;
      gap: var(--s-3);
      flex-wrap: wrap;
      margin-top: var(--s-6);
    }
  `,
})
export class NotFound {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  protected volver(): void {
    if (history.length > 1) this.location.back();
    else void this.router.navigateByUrl('/dashboard');
  }
}
