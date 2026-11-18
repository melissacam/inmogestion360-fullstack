import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injectable,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
  type ChartDataset,
  type ChartOptions,
  type ChartType,
  type Plugin,
} from 'chart.js';
import { ColoresService, type Paleta } from '../../../core/services/colores.service';

// Sólo lo que se usa (tree-shaking): barras y dona.
Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Tooltip, Legend);

export type TipoGrafico = 'barras' | 'barras-horizontales' | 'dona';

export interface SerieGrafico {
  readonly etiqueta: string;
  readonly datos: readonly number[];
  /** Un color para toda la serie o uno por categoría. */
  readonly colores: string | readonly string[];
}

export interface DatosGrafico {
  readonly etiquetas: readonly string[];
  readonly series: readonly SerieGrafico[];
}

/** Texto en el centro de la dona (p. ej. el total). */
export interface CentroDona {
  readonly valor: string;
  readonly texto: string;
}

/**
 * Último estado mostrado de cada gráfico con `memoria`. Al volver al dashboard el
 * gráfico arranca desde ahí y anima hasta los datos actuales: el cambio se ve.
 */
@Injectable({ providedIn: 'root' })
export class MemoriaGraficos {
  private readonly ultimo = new Map<string, DatosGrafico>();
  leer(clave: string | undefined) {
    return clave ? this.ultimo.get(clave) : undefined;
  }
  guardar(clave: string | undefined, d: DatosGrafico) {
    if (clave) this.ultimo.set(clave, structuredClone({ etiquetas: [...d.etiquetas], series: d.series.map((s) => ({ ...s, datos: [...s.datos] })) }));
  }
}

const reducirMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Envoltorio propio de Chart.js (sin dependencias de terceros para Angular).
 *
 * - El gráfico se crea UNA vez (afterNextRender). Después, cada cambio en `datos`
 *   (un computed() del dashboard) o en la paleta (tema claro/oscuro) MODIFICA el
 *   chart existente y llama a `chart.update()`: Chart.js interpola de los valores
 *   anteriores a los nuevos (transición suave) en lugar de redibujar desde cero.
 * - `data-chart-id` (id de la instancia) y `data-actualizaciones` quedan en el host
 *   para comprobar en las pruebas que el chart no se destruye y recrea.
 * - Accesibilidad: el <canvas> es `role="img"` con `aria-label` descriptivo; los datos
 *   en tabla los ofrece la tarjeta contenedora («Ver como tabla»).
 */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-chart-id]': 'chartId()',
    '[attr.data-actualizaciones]': 'actualizaciones()',
  },
  template: `<canvas #lienzo role="img" [attr.aria-label]="ariaLabel()"></canvas>`,
  styles: `
    :host {
      position: relative;
      display: block;
      width: 100%;
      height: var(--alto-grafico, 280px);
    }
    canvas {
      display: block;
    }
  `,
})
export class ChartComponent {
  readonly tipo = input.required<TipoGrafico>();
  readonly datos = input.required<DatosGrafico>();
  readonly ariaLabel = input.required<string>();
  readonly centro = input<CentroDona | null>(null);
  readonly leyenda = input(false);
  /** Clave para recordar el último estado mostrado (ver MemoriaGraficos). */
  readonly memoria = input<string>();

  private readonly colores = inject(ColoresService);
  private readonly memorias = inject(MemoriaGraficos);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private chart: Chart | null = null;
  private readonly creado = signal(false);

  protected readonly chartId = signal<string | null>(null);
  protected readonly actualizaciones = signal(0);

  /** Plugin: texto en el centro de la dona (lee el input en cada dibujo). */
  private readonly textoCentro: Plugin = {
    id: 'textoCentro',
    afterDraw: (chart) => {
      const c = this.centro();
      if (!c || this.tipo() !== 'dona') return;
      const p = this.colores.paleta();
      const { ctx, chartArea } = chart;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.texto;
      ctx.font = `700 ${Math.round(Math.min(chartArea.width, chartArea.height) / 6)}px ${p.fuente}`;
      ctx.fillText(c.valor, x, y - 8);
      ctx.fillStyle = p.texto2;
      ctx.font = `500 12px ${p.fuente}`;
      ctx.fillText(c.texto, x, y + Math.min(chartArea.width, chartArea.height) / 9);
      ctx.restore();
    },
  };

  constructor() {
    afterNextRender(() => {
      // Si hay memoria, se arranca desde el último estado visto y luego se anima al actual.
      const inicial = this.memorias.leer(this.memoria()) ?? this.datos();
      this.chart = new Chart(this.lienzo().nativeElement, {
        type: this.tipoChart(),
        data: { labels: [...inicial.etiquetas], datasets: inicial.series.map((s) => this.dataset(s)) },
        options: this.opciones(this.colores.paleta()),
        plugins: [this.textoCentro],
      });
      this.chartId.set(String(this.chart.id));
      this.creado.set(true);
    });

    // Datos o tema cambian → se actualiza el MISMO chart (no se destruye ni se recrea).
    effect(() => {
      const datos = this.datos();
      const paleta = this.colores.paleta();
      this.centro();
      if (!this.creado()) return;
      untracked(() => this.actualizar(datos, paleta));
    });

    inject(DestroyRef).onDestroy(() => {
      this.chart?.destroy();
      this.chart = null;
    });
  }

  private actualizar(d: DatosGrafico, p: Paleta): void {
    const chart = this.chart;
    if (!chart) return;
    chart.data.labels = [...d.etiquetas];
    d.series.forEach((s, n) => {
      const ds = chart.data.datasets[n];
      if (!ds) {
        chart.data.datasets.push(this.dataset(s));
        return;
      }
      // Se modifica el dataset existente: Chart.js anima de los valores viejos a los nuevos.
      ds.label = s.etiqueta;
      ds.data.splice(0, ds.data.length, ...s.datos);
      ds.backgroundColor = this.color(s.colores);
      if (this.tipo() === 'dona') ds.borderColor = p.superficie;
    });
    chart.data.datasets.length = d.series.length;
    chart.options = this.opciones(p);
    chart.update(reducirMovimiento() ? 'none' : undefined);
    this.memorias.guardar(this.memoria(), d);
    this.actualizaciones.update((n) => n + 1);
  }

  private tipoChart(): ChartType {
    return this.tipo() === 'dona' ? 'doughnut' : 'bar';
  }

  private color(c: string | readonly string[]): string | string[] {
    return typeof c === 'string' ? c : [...c];
  }

  private dataset(s: SerieGrafico): ChartDataset {
    const p = this.colores.paleta();
    const base = { label: s.etiqueta, data: [...s.datos], backgroundColor: this.color(s.colores) };
    if (this.tipo() === 'dona') return { ...base, borderColor: p.superficie, borderWidth: 3, hoverOffset: 6 } as ChartDataset;
    return { ...base, borderRadius: 8, borderSkipped: false, maxBarThickness: 44, categoryPercentage: 0.7, barPercentage: 0.9 } as ChartDataset;
  }

  private opciones(p: Paleta): ChartOptions {
    const fuente = { family: p.fuente, size: 12 };
    const tooltip = {
      backgroundColor: p.oscuro ? '#2c2c2e' : 'rgba(29, 29, 31, 0.92)',
      titleColor: '#fff',
      bodyColor: '#fff',
      padding: 10,
      cornerRadius: 10,
      titleFont: { ...fuente, weight: 600 as const },
      bodyFont: fuente,
    };
    const leyenda = {
      display: this.leyenda(),
      position: 'bottom' as const,
      labels: { color: p.texto2, font: fuente, usePointStyle: true, pointStyle: 'circle' as const, padding: 14, boxWidth: 8, boxHeight: 8 },
    };
    const comunes = {
      responsive: true,
      maintainAspectRatio: false,
      animation: reducirMovimiento() ? (false as const) : { duration: 650, easing: 'easeOutQuart' as const },
      color: p.texto2,
    };
    if (this.tipo() === 'dona') {
      return { ...comunes, cutout: '68%', plugins: { legend: leyenda, tooltip } } as ChartOptions<'doughnut'> as ChartOptions;
    }
    const horizontal = this.tipo() === 'barras-horizontales';
    const valores = { beginAtZero: true, ticks: { precision: 0, color: p.texto3, font: fuente }, grid: { color: p.borde }, border: { display: false } };
    const categorias = { ticks: { color: p.texto2, font: fuente }, grid: { display: false }, border: { display: false } };
    return {
      ...comunes,
      indexAxis: horizontal ? 'y' : 'x',
      scales: horizontal ? { x: valores, y: categorias } : { x: categorias, y: valores },
      plugins: { legend: leyenda, tooltip },
    } as ChartOptions<'bar'> as ChartOptions;
  }
}
