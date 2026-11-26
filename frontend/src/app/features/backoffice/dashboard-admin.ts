import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ColoresService, type Paleta } from '../../core/services/colores.service';
import { ChartComponent as Grafico, type DatosGrafico, type TipoGrafico } from '../../shared/ui/chart/chart';
import { TarjetaGrafico, type TablaGrafico } from '../dashboard/tarjeta-grafico';
import { Avisos, BoApi } from './comun';

interface Punto {
  etiqueta: string;
  valor: number;
}

interface Dashboard {
  kpis: Record<string, number>;
  graficos: Record<'ingresos6Meses' | 'inmueblesPorEstado' | 'contratosPorCiudad' | 'cobradoVsPendiente' | 'alquiladosPorOficina', Punto[]>;
  generadoEn: string;
}

interface DefGrafico {
  clave: keyof Dashboard['graficos'];
  titulo: string;
  subtitulo: string;
  tipo: TipoGrafico;
  serie: string;
  moneda?: boolean;
  colores: (p: Paleta, etiquetas: string[]) => string | string[];
}

const COLOR_ESTADO = (p: Paleta): Record<string, string> => ({
  disponible: p.exito,
  reservado: p.aviso,
  alquilado: p.info,
  vendido: p.lavanda,
  mantenimiento: p.texto3,
});

const GRAFICOS: DefGrafico[] = [
  { clave: 'ingresos6Meses', titulo: 'Ingresos de los últimos 6 meses', subtitulo: 'Abonos cobrados por mes (USD)', tipo: 'barras', serie: 'Ingresos', moneda: true, colores: (p) => p.acento },
  { clave: 'inmueblesPorEstado', titulo: 'Inmuebles por estado', subtitulo: 'Cartera completa', tipo: 'dona', serie: 'Inmuebles', colores: (p, e) => e.map((x) => COLOR_ESTADO(p)[x] ?? p.texto3) },
  { clave: 'contratosPorCiudad', titulo: 'Contratos activos por ciudad', subtitulo: 'Según la ciudad del inmueble', tipo: 'barras-horizontales', serie: 'Contratos', colores: (p) => p.acento },
  { clave: 'cobradoVsPendiente', titulo: 'Cobrado vs pendiente', subtitulo: 'Cuotas exigibles hasta fin de mes (USD)', tipo: 'dona', serie: 'USD', moneda: true, colores: (p) => [p.exito, p.aviso] },
  { clave: 'alquiladosPorOficina', titulo: 'Inmuebles alquilados por oficina', subtitulo: 'Oficina responsable', tipo: 'barras', serie: 'Alquilados', colores: (p) => p.salvia },
];

@Component({
  selector: 'bo-dashboard-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DecimalPipe, MatButtonModule, Grafico, TarjetaGrafico],
  template: `
    <div class="bo-cabecera">
      <h1>Dashboard administrativo</h1>
      <button mat-stroked-button (click)="cargar()">Actualizar</button>
    </div>
    @if (d(); as d) {
      <div class="bo-kpis">
        <div><span>Total inmuebles</span><strong>{{ d.kpis['totalInmuebles'] }}</strong></div>
        <div><span>Disponibles</span><strong>{{ d.kpis['disponibles'] }}</strong></div>
        <div><span>Alquilados</span><strong>{{ d.kpis['alquilados'] }}</strong></div>
        <div><span>% de ocupación</span><strong>{{ d.kpis['ocupacionPct'] | number: '1.0-1' }} %</strong></div>
        <div><span>Contratos activos</span><strong>{{ d.kpis['contratosActivos'] }}</strong></div>
        <div><span>Vencen en 30 días</span><strong>{{ d.kpis['proximosAVencer'] }}</strong></div>
        <div><span>Ingresos del mes</span><strong>{{ d.kpis['ingresosMes'] | currency: 'USD' }}</strong></div>
        <div><span>Pagos pendientes</span><strong>{{ d.kpis['pagosPendientes'] }}</strong><small>{{ d.kpis['montoPendiente'] | currency: 'USD' }}</small></div>
        <div><span>Pagos vencidos</span><strong>{{ d.kpis['pagosVencidos'] }}</strong><small>{{ d.kpis['montoVencido'] | currency: 'USD' }}</small></div>
        <div><span>Garantías por devolver</span><strong>{{ d.kpis['garantiasPorDevolver'] | currency: 'USD' }}</strong></div>
      </div>
      <div class="bo-graficos">
        @for (g of graficos(); track g.def.clave) {
          <app-tarjeta-grafico [titulo]="g.def.titulo" [subtitulo]="g.def.subtitulo" icono="layers" [estado]="g.vacio ? 'vacio' : 'ok'" [tabla]="g.tabla">
            <app-chart [tipo]="g.def.tipo" [datos]="g.datos" [ariaLabel]="g.def.titulo" [leyenda]="g.def.tipo === 'dona'" [memoria]="'bo-' + g.def.clave" />
          </app-tarjeta-grafico>
        }
      </div>
    } @else {
      <p>Cargando indicadores…</p>
    }
  `,
})
export class DashboardAdmin {
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  private readonly colores = inject(ColoresService);
  readonly d = signal<Dashboard | null>(null);

  readonly graficos = computed(() => {
    const d = this.d();
    const p = this.colores.paleta();
    if (!d) return [];
    return GRAFICOS.map((def) => {
      const puntos = d.graficos[def.clave];
      const etiquetas = puntos.map((x) => x.etiqueta);
      const datos: DatosGrafico = { etiquetas, series: [{ etiqueta: def.serie, datos: puntos.map((x) => x.valor), colores: def.colores(p, etiquetas) }] };
      const fmt = (v: number) => (def.moneda ? `$${v.toFixed(2)}` : v);
      const tabla: TablaGrafico = { columnas: ['', def.serie], filas: puntos.map((x) => [x.etiqueta, fmt(x.valor)]) };
      return { def, datos, tabla, vacio: !puntos.some((x) => x.valor > 0) };
    });
  });

  constructor() {
    this.cargar();
  }

  /** Se pide de nuevo al entrar y con «Actualizar»: los datos siempre reflejan la última operación. */
  cargar(): void {
    this.api.get<Dashboard>('dashboard').then((d) => this.d.set(d), (e) => this.avisos.error(e));
  }
}
