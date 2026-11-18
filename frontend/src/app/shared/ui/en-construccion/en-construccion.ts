import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../icon/icon';

/** Marcador temporal de las secciones que se implementan en fases posteriores. */
@Component({
  selector: 'app-en-construccion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <section class="ec glass">
      <div class="ec__icon"><app-icon name="sparkles" /></div>
      <div>
        <span class="eyebrow">Fase {{ fase() }}</span>
        <h2>{{ titulo() }}</h2>
        <ul>
          @for (item of items(); track item) {
            <li><app-icon name="check" /> {{ item }}</li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: `
    .ec {
      display: flex;
      gap: var(--s-5);
      padding: var(--s-8);
    }
    .ec__icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 52px;
      height: 52px;
      border-radius: var(--r-md);
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
    }
    h2 {
      margin: var(--s-1) 0 var(--s-4);
      font-size: var(--fs-lg);
    }
    ul {
      display: grid;
      gap: var(--s-2);
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--c-text-2);
    }
    li {
      display: flex;
      gap: var(--s-2);
      align-items: center;
    }
    li app-icon {
      width: 16px;
      height: 16px;
      color: var(--c-sage);
    }
    @media (max-width: 767.98px) {
      .ec {
        flex-direction: column;
        padding: var(--s-6);
      }
    }
  `,
})
export class EnConstruccion {
  readonly fase = input.required<number>();
  readonly titulo = input.required<string>();
  readonly items = input<string[]>([]);
}
