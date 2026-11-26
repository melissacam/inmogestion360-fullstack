import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Avisos, BoApi, aFecha, nombreCompleto, type Fila } from './comun';

type Filtro = 'ciudad' | 'precio' | 'dias' | 'fechas' | 'oficina' | 'inmueble' | 'arrendatario' | 'hasta';

interface Caso {
  n: number;
  ruta: string;
  titulo: string;
  filtros: Filtro[];
}

/** Los 10 casos del apartado 13.1 (un endpoint por caso en /consultas). */
const CASOS: Caso[] = [
  { n: 1, ruta: 'casas-disponibles', titulo: 'Casas disponibles por ciudad y rango de precios', filtros: ['ciudad', 'precio'] },
  { n: 2, ruta: 'inmuebles-alquilados', titulo: 'Inmuebles actualmente alquilados', filtros: ['oficina'] },
  { n: 3, ruta: 'contratos-por-vencer', titulo: 'Contratos que vencen en los próximos días', filtros: ['dias', 'oficina'] },
  { n: 4, ruta: 'arrendatarios-morosos', titulo: 'Arrendatarios con pagos vencidos', filtros: ['oficina'] },
  { n: 5, ruta: 'ingresos', titulo: 'Ingresos por período (por mes)', filtros: ['fechas', 'oficina'] },
  { n: 6, ruta: 'historial-inmueble', titulo: 'Historial de alquileres por inmueble', filtros: ['inmueble'] },
  { n: 7, ruta: 'oficinas-contratos', titulo: 'Oficinas con más contratos activos', filtros: [] },
  { n: 8, ruta: 'pagos-pendientes', titulo: 'Pagos pendientes por arrendatario', filtros: ['arrendatario', 'hasta'] },
  { n: 9, ruta: 'ocupacion', titulo: 'Inmuebles con mayor ocupación en un período', filtros: ['fechas'] },
  { n: 10, ruta: 'garantias-pendientes', titulo: 'Garantías pendientes de devolución', filtros: ['oficina'] },
];

/** "deudaVencida" → "Deuda vencida". */
const titulo = (clave: string) => clave.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/Pct$/, '%');

@Component({
  selector: 'bo-consultas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormFieldModule, MatSelectModule, MatInputModule, MatDatepickerModule, MatButtonModule, MatTableModule],
  template: `
    <div class="bo-cabecera"><h1>Consultas (apartado 13.1)</h1></div>
    <div class="bo-filtros">
      <mat-form-field class="bo-select-ancho"><mat-label>Caso</mat-label>
        <mat-select [ngModel]="caso()" (ngModelChange)="elegir($event)">
          @for (c of casos; track c.n) {<mat-option [value]="c">{{ c.n }}. {{ c.titulo }}</mat-option>}
        </mat-select></mat-form-field>
      @let fl = caso().filtros;
      @if (fl.includes('ciudad')) {
        <mat-form-field><mat-label>Ciudad</mat-label><input matInput [(ngModel)]="f.ciudad" /></mat-form-field>
      }
      @if (fl.includes('precio')) {
        <mat-form-field><mat-label>Precio mín.</mat-label><input matInput type="number" [(ngModel)]="f.precioMin" /></mat-form-field>
        <mat-form-field><mat-label>Precio máx.</mat-label><input matInput type="number" [(ngModel)]="f.precioMax" /></mat-form-field>
      }
      @if (fl.includes('dias')) {
        <mat-form-field><mat-label>Días</mat-label><input matInput type="number" [(ngModel)]="f.dias" /></mat-form-field>
      }
      @if (fl.includes('fechas')) {
        <mat-form-field><mat-label>Desde</mat-label><input matInput [matDatepicker]="a" [(ngModel)]="f.desde" /><mat-datepicker-toggle matIconSuffix [for]="a" /><mat-datepicker #a /></mat-form-field>
      }
      @if (fl.includes('fechas') || fl.includes('hasta')) {
        <mat-form-field><mat-label>Hasta</mat-label><input matInput [matDatepicker]="b" [(ngModel)]="f.hasta" /><mat-datepicker-toggle matIconSuffix [for]="b" /><mat-datepicker #b /></mat-form-field>
      }
      @if (fl.includes('oficina')) {
        <mat-form-field><mat-label>Oficina</mat-label><mat-select [(ngModel)]="f.oficinaId"><mat-option value="">Todas</mat-option>
          @for (o of oficinas(); track o['_id']) {<mat-option [value]="o['_id']">{{ o['codigo'] }}</mat-option>}</mat-select></mat-form-field>
      }
      @if (fl.includes('inmueble')) {
        <mat-form-field><mat-label>Inmueble</mat-label><mat-select [(ngModel)]="f.inmuebleId"><mat-option value="">Todos</mat-option>
          @for (i of inmuebles(); track i['_id']) {<mat-option [value]="i['_id']">{{ i['referencia'] }}</mat-option>}</mat-select></mat-form-field>
      }
      @if (fl.includes('arrendatario')) {
        <mat-form-field><mat-label>Arrendatario</mat-label><mat-select [(ngModel)]="f.arrendatarioId"><mat-option value="">Todos</mat-option>
          @for (a of arrendatarios(); track a['_id']) {<mat-option [value]="a['_id']">{{ nombre(a) }}</mat-option>}</mat-select></mat-form-field>
      }
      <button mat-flat-button (click)="consultar()">Consultar</button>
    </div>
    <p class="muted">{{ filas().length }} resultado(s) · <code>GET /api/v1/consultas/{{ caso().ruta }}</code></p>
    <div class="bo-tabla">
      <table mat-table [dataSource]="filas()">
        @for (c of columnas(); track c) {
          <ng-container [matColumnDef]="c">
            <th mat-header-cell *matHeaderCellDef>{{ titulo(c) }}</th>
            <td mat-cell *matCellDef="let f">{{ f[c] ?? '—' }}</td>
          </ng-container>
        }
        <tr mat-header-row *matHeaderRowDef="columnas()"></tr>
        <tr mat-row *matRowDef="let f; columns: columnas()"></tr>
        <tr class="mat-row" *matNoDataRow><td class="mat-cell bo-vacio" [attr.colspan]="columnas().length || 1">Sin resultados</td></tr>
      </table>
    </div>
  `,
})
export class ConsultasAdmin {
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly casos = CASOS;
  readonly titulo = titulo;
  readonly nombre = nombreCompleto;
  readonly caso = signal(CASOS[0]);
  readonly filas = signal<Fila[]>([]);
  readonly columnas = computed(() => Object.keys(this.filas()[0] ?? {}));
  readonly oficinas = signal<Fila[]>([]);
  readonly inmuebles = signal<Fila[]>([]);
  readonly arrendatarios = signal<Fila[]>([]);
  f: { ciudad?: string; precioMin?: number; precioMax?: number; dias?: number; desde?: Date | null; hasta?: Date | null; oficinaId?: string; inmuebleId?: string; arrendatarioId?: string } = { dias: 30 };

  constructor() {
    void this.api.opciones('oficinas').then((x) => this.oficinas.set(x));
    void this.api.opciones('inmuebles').then((x) => this.inmuebles.set(x));
    void this.api.opciones('arrendatarios').then((x) => this.arrendatarios.set(x));
    void this.consultar();
  }

  elegir(c: Caso): void {
    this.caso.set(c);
    void this.consultar();
  }

  async consultar(): Promise<void> {
    const c = this.caso();
    const p: Record<string, unknown> = {};
    for (const fl of c.filtros) {
      if (fl === 'ciudad') p['ciudad'] = this.f.ciudad;
      if (fl === 'precio') Object.assign(p, { precioMin: this.f.precioMin, precioMax: this.f.precioMax });
      if (fl === 'dias') p['dias'] = this.f.dias;
      if (fl === 'fechas') Object.assign(p, { desde: aFecha(this.f.desde), hasta: aFecha(this.f.hasta) });
      if (fl === 'hasta') p['hasta'] = aFecha(this.f.hasta);
      if (fl === 'oficina') p['oficinaId'] = this.f.oficinaId;
      if (fl === 'inmueble') p['inmuebleId'] = this.f.inmuebleId;
      if (fl === 'arrendatario') p['arrendatarioId'] = this.f.arrendatarioId;
    }
    try {
      this.filas.set(await this.api.get<Fila[]>(`consultas/${c.ruta}`, p));
    } catch (e) {
      this.avisos.error(e);
    }
  }
}
