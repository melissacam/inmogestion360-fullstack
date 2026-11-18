import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AgendaService } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { VisitasDialogos } from './visitas-dialogos';
import { VisitasUi } from './visitas-ui.service';

/**
 * Contenedor de Visitas: cabecera con el resumen de la agenda (mismos computed que el
 * dashboard → cambia al instante), pestañas Agenda / Historiales y los diálogos.
 */
@Component({
  selector: 'app-visitas-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PageHeader, Icon, VisitasDialogos],
  template: `
    <div class="page">
      <app-page-header eyebrow="Agenda" titulo="Visitas" subtitulo="Programa, reprograma y cierra visitas; consulta el historial de cada inmueble y cliente.">
        <button type="button" class="btn btn--primary" (click)="ui.programar()" [disabled]="datos.soloLectura()"><app-icon name="calendar-plus" /> Programar visita</button>
      </app-page-header>

      <section class="vs-resumen" aria-label="Resumen de la agenda" aria-live="polite">
        @for (k of indicadores(); track k.etiqueta) {
          <div class="vs-kpi glass" [class]="'vs-kpi--' + k.tono">
            <app-icon [name]="k.icono" />
            <div>
              @if (datos.visitas.cargado()) {
                <strong class="num">{{ k.valor }}</strong>
              } @else {
                <span class="skeleton vs-kpi__skel"></span>
              }
              <span>{{ k.etiqueta }}</span>
            </div>
          </div>
        }
      </section>

      <nav class="segmented glass" aria-label="Secciones de visitas">
        @for (s of secciones; track s.ruta) {
          <a class="segmented__item" [routerLink]="s.ruta" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: s.exacta }" ariaCurrentWhenActive="page">
            <app-icon [name]="s.icono" />
            <span>{{ s.etiqueta }}</span>
          </a>
        }
      </nav>

      <router-outlet />
      <app-visitas-dialogos />
    </div>
  `,
  styles: `
    @use 'mixins' as *;
    .vs-resumen {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: var(--s-3);
      margin-bottom: var(--s-6);
      @include mobile {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .vs-kpi {
      display: flex;
      align-items: center;
      gap: var(--s-3);
      padding: var(--s-3) var(--s-4);
      border-radius: var(--r-md);
      > app-icon {
        flex: none;
        width: 36px;
        height: 36px;
        padding: 9px;
        border-radius: var(--r-sm);
        background: var(--tono-bg);
        color: var(--tono-fg);
      }
      div {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      strong {
        font-size: var(--fs-xl);
        font-weight: 700;
        line-height: 1.1;
        letter-spacing: -0.02em;
      }
      span {
        font-size: var(--fs-xs);
        color: var(--c-text-2);
      }
      &--info {
        --tono-bg: var(--c-info-bg);
        --tono-fg: var(--c-info-text);
      }
      &--warning {
        --tono-bg: var(--c-warning-bg);
        --tono-fg: var(--c-warning-text);
      }
      &--success {
        --tono-bg: var(--c-success-bg);
        --tono-fg: var(--c-success-text);
      }
      &--accent {
        --tono-bg: var(--c-accent-soft);
        --tono-fg: var(--c-accent-strong);
      }
    }
    .vs-kpi__skel {
      display: block;
      width: 36px;
      height: 24px;
    }
  `,
})
export class VisitasShell {
  protected readonly datos = inject(DatosService);
  protected readonly ui = inject(VisitasUi);
  private readonly agenda = inject(AgendaService);

  protected readonly secciones: { ruta: string; etiqueta: string; icono: NombreIcono; exacta: boolean }[] = [
    { ruta: '/visitas', etiqueta: 'Agenda', icono: 'calendar', exacta: true },
    { ruta: '/visitas/historial/inmueble', etiqueta: 'Historial por inmueble', icono: 'home', exacta: false },
    { ruta: '/visitas/historial/cliente', etiqueta: 'Historial por cliente', icono: 'users', exacta: false },
  ];

  protected readonly indicadores = computed<{ etiqueta: string; valor: number; icono: NombreIcono; tono: string }[]>(() => {
    const r = this.agenda.resumen();
    return [
      { etiqueta: 'Próximas', valor: r.proximas, icono: 'calendar-clock', tono: 'info' },
      { etiqueta: 'Por cerrar', valor: r.porCerrar, icono: 'alert-circle', tono: 'warning' },
      { etiqueta: 'Realizadas', valor: r.porEstado.realizada, icono: 'calendar-check', tono: 'success' },
      { etiqueta: 'Total registradas', valor: r.total, icono: 'list', tono: 'accent' },
    ];
  });
}
