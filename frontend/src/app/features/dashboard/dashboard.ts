import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, ETIQUETA_ESTADO_VISITA, TONO_ESTADO_VISITA, type TonoBadge } from '../../core/models';
import { ColoresService, type Paleta } from '../../core/services/colores.service';
import { DashboardService, type FilaComparacion, type Kpi } from '../../core/state/dashboard.service';
import { DatosService } from '../../core/state/datos.service';
import { fechaLocal } from '../../core/utils/agenda';
import { ChartComponent, type CentroDona, type DatosGrafico } from '../../shared/ui/chart/chart';
import { Icon, type NombreIcono } from '../../shared/ui/icon/icon';
import { NumeroAnimado } from '../../shared/ui/numero-animado/numero-animado';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { TarjetaGrafico, type TablaGrafico } from './tarjeta-grafico';

const ICONO_KPI: Record<Kpi['id'], NombreIcono> = {
  total: 'building',
  disponibles: 'check-circle',
  venta: 'tag',
  alquiler: 'banknote',
  visitas: 'calendar-check',
  proximas: 'calendar-clock',
};

/** Color de cada tono de estado (los mismos tokens que los chips de estado de visitas). */
const colorTono = (p: Paleta, t: TonoBadge) => ({ info: p.info, warning: p.aviso, success: p.exito, danger: p.error, accent: p.acento, neutral: p.texto3 })[t];

type Estado = 'cargando' | 'vacio' | 'ok';

/**
 * Dashboard (RF-08). Vista pura: KPI y series vienen de DashboardService (computed()
 * sobre los stores) y los colores de la paleta (ColoresService, claro/oscuro).
 * Al cambiar los datos, cada <app-chart> actualiza su gráfico con chart.update().
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, PageHeader, Icon, NumeroAnimado, ChartComponent, TarjetaGrafico],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  protected readonly datos = inject(DatosService);
  protected readonly dash = inject(DashboardService);
  private readonly colores = inject(ColoresService);

  protected readonly iconoKpi = ICONO_KPI;
  protected readonly etiquetaEstadoVisita = ETIQUETA_ESTADO_VISITA;
  protected readonly tonoEstadoVisita = TONO_ESTADO_VISITA;
  protected readonly fechaLocal = fechaLocal;

  private estado(total: number): Estado {
    return !this.dash.listo() ? 'cargando' : total ? 'ok' : 'vacio';
  }

  // ── 1. Por ciudad ──
  protected readonly ciudad = computed(() => {
    const filas = this.dash.porCiudad();
    const p = this.colores.paleta();
    const datos: DatosGrafico = {
      etiquetas: filas.map((f) => f.ciudad),
      series: [
        { etiqueta: 'Total', datos: filas.map((f) => f.total), colores: p.acento },
        { etiqueta: 'Disponibles', datos: filas.map((f) => f.disponibles), colores: p.salvia },
      ],
    };
    const tabla: TablaGrafico = {
      columnas: ['Ciudad', 'Total', 'Disponibles'],
      filas: filas.map((f) => [f.ciudad, f.total, f.disponibles]),
      total: ['Total', filas.reduce((a, f) => a + f.total, 0), filas.reduce((a, f) => a + f.disponibles, 0)],
    };
    const aria = `Gráfico de barras de inmuebles por ciudad: ${filas.map((f) => `${f.ciudad}, ${f.total} en total y ${f.disponibles} disponibles`).join('; ')}.`;
    return { datos, tabla, aria, estado: this.estado(filas.length) };
  });

  // ── 2. Por tipo (dona con total al centro) ──
  protected readonly tipo = computed(() => {
    const filas = this.dash.porTipo();
    const p = this.colores.paleta();
    const total = filas.reduce((a, f) => a + f.total, 0);
    const datos: DatosGrafico = {
      etiquetas: filas.map((f) => f.etiqueta),
      series: [{ etiqueta: 'Inmuebles', datos: filas.map((f) => f.total), colores: [p.acento, p.salvia, p.arena, p.lavanda, p.info] }],
    };
    const pct = (n: number) => (total ? `${Math.round((n / total) * 100)} %` : '0 %');
    const tabla: TablaGrafico = { columnas: ['Tipo', 'Inmuebles', '%'], filas: filas.map((f) => [f.etiqueta, f.total, pct(f.total)]), total: ['Total', total, total ? '100 %' : '0 %'] };
    const centro: CentroDona = { valor: String(total), texto: total === 1 ? 'inmueble' : 'inmuebles' };
    const aria = `Gráfico de dona de inmuebles por tipo, ${total} en total: ${filas.map((f) => `${f.etiqueta} ${f.total}`).join(', ')}.`;
    return { datos, tabla, centro, aria, estado: this.estado(total) };
  });

  // ── 3. Visitas por estado (colores de los chips de estado) ──
  protected readonly visitas = computed(() => {
    const filas = this.dash.visitasPorEstado();
    const p = this.colores.paleta();
    const total = filas.reduce((a, f) => a + f.total, 0);
    const datos: DatosGrafico = {
      etiquetas: filas.map((f) => f.etiqueta),
      series: [{ etiqueta: 'Visitas', datos: filas.map((f) => f.total), colores: filas.map((f) => colorTono(p, TONO_ESTADO_VISITA[f.estado])) }],
    };
    const tabla: TablaGrafico = { columnas: ['Estado', 'Visitas'], filas: filas.map((f) => [f.etiqueta, f.total]), total: ['Total', total] };
    const aria = `Gráfico de barras horizontales de visitas por estado, ${total} en total: ${filas.map((f) => `${f.etiqueta} ${f.total}`).join(', ')}.`;
    return { datos, tabla, aria, estado: this.estado(total) };
  });

  // ── 4. Indicadores por oficina ──
  protected readonly oficinas = computed(() => {
    const filas = this.dash.porOficina();
    const p = this.colores.paleta();
    const datos: DatosGrafico = {
      etiquetas: filas.map((f) => `${f.codigo} · ${f.ciudad}`),
      series: [
        { etiqueta: 'Inmuebles responsables', datos: filas.map((f) => f.inmuebles), colores: p.acento },
        { etiqueta: 'Llaves custodiadas', datos: filas.map((f) => f.llaves), colores: p.arena },
        { etiqueta: 'Visitas', datos: filas.map((f) => f.visitas), colores: p.lavanda },
      ],
    };
    const tabla: TablaGrafico = {
      columnas: ['Oficina', 'Inmuebles responsables', 'Disponibles', 'Llaves custodiadas', 'Visitas', 'Visitas activas'],
      filas: filas.map((f) => [`${f.codigo} · ${f.nombre}`, f.inmuebles, f.disponibles, f.llaves, f.visitas, f.visitasActivas]),
    };
    const aria = `Gráfico de barras agrupadas por oficina: ${filas.map((f) => `${f.codigo}, ${f.inmuebles} inmuebles responsables, ${f.llaves} llaves custodiadas y ${f.visitas} visitas`).join('; ')}.`;
    return { datos, tabla, aria, estado: this.estado(filas.length) };
  });

  // ── Validación con GET /api/estadisticas ──
  protected readonly comparacion = signal<{ filas: FilaComparacion[]; en: Date } | null>(null);
  protected readonly comparando = signal(false);
  protected readonly errorComparacion = signal<string | null>(null);
  protected readonly diferencias = computed(() => this.comparacion()?.filas.filter((f) => f.dashboard !== f.servidor) ?? []);

  protected async comparar(): Promise<void> {
    this.comparando.set(true);
    this.errorComparacion.set(null);
    try {
      this.comparacion.set({ filas: await this.dash.compararConServidor(), en: new Date() });
    } catch (e) {
      this.errorComparacion.set(e instanceof ApiError ? e.message : 'No se pudo consultar el servidor.');
    } finally {
      this.comparando.set(false);
    }
  }

  /** Vuelve a pedir todas las colecciones: si otro usuario cambió algo, los gráficos se actualizan en sitio. */
  protected actualizar(): void {
    void this.datos.cargarTodo(true);
  }
}
