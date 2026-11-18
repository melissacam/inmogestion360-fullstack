import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Cabecera de página: antetítulo, título, subtítulo y acciones (proyectadas). */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph">
      <div class="ph__text">
        @if (eyebrow()) {
          <span class="eyebrow">{{ eyebrow() }}</span>
        }
        <h1>{{ titulo() }}</h1>
        @if (subtitulo()) {
          <p class="muted">{{ subtitulo() }}</p>
        }
      </div>
      <div class="ph__actions"><ng-content /></div>
    </header>
  `,
  styles: `
    .ph {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--s-4);
      flex-wrap: wrap;
      margin: var(--s-4) 0 var(--s-8);
    }
    .ph__text {
      display: flex;
      flex-direction: column;
      gap: var(--s-2);
      max-width: 60ch;
    }
    .ph__text h1 {
      font-size: clamp(1.75rem, 1.2rem + 2vw, var(--fs-3xl));
    }
    .ph__actions {
      display: flex;
      gap: var(--s-2);
      flex-wrap: wrap;
    }
    .ph__actions:empty {
      display: none;
    }
  `,
})
export class PageHeader {
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>();
  readonly eyebrow = input<string>();
}
