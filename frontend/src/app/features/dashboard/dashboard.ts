import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AgendaService } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { EnConstruccion } from '../../shared/ui/en-construccion/en-construccion';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';

interface Kpi {
  etiqueta: string;
  valor: number;
  detalle: string;
  icono: NombreIcono;
}

/**
 * Vista previa del dashboard (Fase 2): KPI calculados con computed() desde los stores.
 * Los gráficos e indicadores por oficina llegan en la Fase 7.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion, Icon, DecimalPipe],
  template: `
    <div class="page">
      <app-page-header eyebrow="Resumen" titulo="Dashboard" subtitulo="Estado de la cartera de inmuebles y la agenda de visitas, en tiempo real." />

      <section class="kpis" aria-label="Indicadores principales">
        @for (k of kpis(); track k.etiqueta) {
          <article class="kpi glass">
            <div class="kpi__icon"><app-icon [name]="k.icono" /></div>
            <p class="kpi__label">{{ k.etiqueta }}</p>
            @if (datos.listo()) {
              <p class="kpi__value num">{{ k.valor | number }}</p>
            } @else {
              <div class="skeleton kpi__skeleton"></div>
            }
            <p class="kpi__detail">{{ k.detalle }}</p>
          </article>
        }
      </section>

      <app-en-construccion
        [fase]="7"
        titulo="Dashboard completo"
        [items]="['Gráfico de inmuebles por ciudad (barras)', 'Inmuebles por tipo (dona)', 'Visitas por estado', 'Indicadores por oficina', 'Actualización instantánea tras altas, ediciones y bajas']"
      />
    </div>
  `,
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly datos = inject(DatosService);
  private readonly agenda = inject(AgendaService);

  /** Definiciones inequívocas acordadas (ver INFORME_TECNICO §2.6). */
  protected readonly kpis = computed<Kpi[]>(() => {
    const inm = this.datos.inmuebles.items();
    const disponibles = inm.filter((i) => i.estado === 'disponible');
    const enVenta = inm.filter((i) => i.modalidad !== 'alquiler');
    const enAlquiler = inm.filter((i) => i.modalidad !== 'venta');
    const dispVenta = disponibles.filter((i) => i.modalidad !== 'alquiler').length;
    const dispAlquiler = disponibles.filter((i) => i.modalidad !== 'venta').length;
    // Visitas: mismo computed que la cabecera de /visitas → cambia al instante al programar, reprogramar, cancelar o cerrar.
    const v = this.agenda.resumen();
    return [
      { etiqueta: 'Total inmuebles', valor: inm.length, detalle: `${this.datos.oficinas.total()} oficinas`, icono: 'building' },
      { etiqueta: 'Disponibles', valor: disponibles.length, detalle: `${inm.length - disponibles.length} no disponibles`, icono: 'check-circle' },
      { etiqueta: 'Disponibles en venta', valor: dispVenta, detalle: `de ${enVenta.length} en venta (incl. ambas)`, icono: 'key' },
      { etiqueta: 'Disponibles en alquiler', valor: dispAlquiler, detalle: `de ${enAlquiler.length} en alquiler (incl. ambas)`, icono: 'calendar' },
      {
        etiqueta: 'Visitas próximas',
        valor: v.proximas,
        detalle: `${v.porEstado.programada + v.porEstado.reprogramada} activas${v.porCerrar ? ` · ${v.porCerrar} por cerrar` : ''}`,
        icono: 'calendar-clock',
      },
      {
        etiqueta: 'Visitas registradas',
        valor: v.total,
        detalle: `${v.porEstado.realizada} realizadas · ${v.porEstado.cancelada} canceladas`,
        icono: 'calendar-check',
      },
    ];
  });
}
