import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <a routerLink="/dashboard" class="brand" aria-label="InmoGestión 360, ir al inicio">
      <svg class="brand__mark" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id="brand-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#8fb0d2" />
            <stop offset="0.55" stop-color="#6b8cae" />
            <stop offset="1" stop-color="#a9a3c9" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#brand-g)" />
        <path d="M8.5 15.2 16 9l7.5 6.2V23a1 1 0 0 1-1 1h-4.2v-5h-4.6v5H9.5a1 1 0 0 1-1-1z" fill="#fff" fill-opacity=".95" />
      </svg>
      <span class="brand__name">InmoGestión <b>360</b></span>
    </a>
  `,
  styles: `
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--c-text);
      font-weight: 650;
      letter-spacing: -0.02em;
      white-space: nowrap;
      border-radius: var(--r-pill);
      padding-right: 4px;
    }
    .brand__mark {
      width: 30px;
      height: 30px;
      filter: drop-shadow(0 2px 6px rgba(107, 140, 174, 0.35));
    }
    .brand__name b {
      font-weight: 700;
      color: var(--c-accent-strong);
    }
  `,
})
export class Brand {}
