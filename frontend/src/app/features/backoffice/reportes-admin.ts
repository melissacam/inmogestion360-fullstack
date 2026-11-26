import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Avisos, BoApi, aFecha, nombreCompleto, type Fila } from './comun';

const REPORTES = [
  { tipo: 'contratos', titulo: 'Contratos activos y próximos a vencer', texto: 'Marca los que vencen en 30 días. «Hasta» limita la fecha de fin.' },
  { tipo: 'ingresos', titulo: 'Ingresos', texto: 'Resumen mensual y detalle de abonos entre «desde» y «hasta».' },
  { tipo: 'pagos', titulo: 'Pagos pendientes y vencidos', texto: 'Cuotas con saldo que vencen en el rango (por defecto, hasta dentro de 30 días).' },
  { tipo: 'estado-cuenta', titulo: 'Estado de cuenta por arrendatario', texto: 'Todas las cuotas del arrendatario elegido con totales.', arrendatario: true },
  { tipo: 'garantias', titulo: 'Garantías', texto: 'Garantías con saldo por devolver, descuentos y devoluciones.' },
  { tipo: 'oficinas', titulo: 'Operaciones por oficina', texto: 'Contratos activos y nuevos, cobrado, pendiente y vencido por oficina.' },
];

@Component({
  selector: 'bo-reportes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule],
  template: `
    <div class="bo-cabecera"><h1>Reportes (Excel)</h1></div>
    <div class="bo-filtros">
      <mat-form-field><mat-label>Desde</mat-label><input matInput [matDatepicker]="a" [(ngModel)]="desde" /><mat-datepicker-toggle matIconSuffix [for]="a" /><mat-datepicker #a /></mat-form-field>
      <mat-form-field><mat-label>Hasta</mat-label><input matInput [matDatepicker]="b" [(ngModel)]="hasta" /><mat-datepicker-toggle matIconSuffix [for]="b" /><mat-datepicker #b /></mat-form-field>
      <mat-form-field><mat-label>Oficina</mat-label><mat-select [(ngModel)]="oficinaId"><mat-option value="">Todas</mat-option>
        @for (o of oficinas(); track o['_id']) {<mat-option [value]="o['_id']">{{ o['codigo'] }} · {{ o['nombre'] }}</mat-option>}</mat-select></mat-form-field>
      <mat-form-field class="bo-select-ancho"><mat-label>Arrendatario (estado de cuenta)</mat-label><mat-select [(ngModel)]="arrendatarioId">
        @for (x of arrendatarios(); track x['_id']) {<mat-option [value]="x['_id']">{{ nombre(x) }} · {{ x['identificacion'] }}</mat-option>}</mat-select></mat-form-field>
    </div>
    <div class="bo-graficos">
      @for (r of reportes; track r.tipo) {
        <mat-card appearance="outlined">
          <mat-card-header><mat-card-title>{{ r.titulo }}</mat-card-title></mat-card-header>
          <mat-card-content><p>{{ r.texto }}</p></mat-card-content>
          <mat-card-actions>
            <button mat-flat-button (click)="descargar(r.tipo, !!r.arrendatario)" [disabled]="descargando() === r.tipo">
              {{ descargando() === r.tipo ? 'Generando…' : 'Descargar Excel' }}
            </button>
          </mat-card-actions>
        </mat-card>
      }
    </div>
  `,
})
export class ReportesAdmin {
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly reportes = REPORTES;
  readonly nombre = nombreCompleto;
  readonly oficinas = signal<Fila[]>([]);
  readonly arrendatarios = signal<Fila[]>([]);
  readonly descargando = signal<string | null>(null);
  desde: Date | null = null;
  hasta: Date | null = null;
  oficinaId = '';
  arrendatarioId = '';

  constructor() {
    void this.api.opciones('oficinas').then((x) => this.oficinas.set(x));
    void this.api.opciones('arrendatarios').then((x) => this.arrendatarios.set(x));
  }

  async descargar(tipo: string, requiereArrendatario: boolean): Promise<void> {
    if (requiereArrendatario && !this.arrendatarioId) {
      this.avisos.aviso('Elija un arrendatario para generar el estado de cuenta');
      return;
    }
    this.descargando.set(tipo);
    try {
      const params = { desde: aFecha(this.desde), hasta: aFecha(this.hasta), oficinaId: this.oficinaId, arrendatarioId: requiereArrendatario ? this.arrendatarioId : '' };
      await this.api.descargar(`reportes/${tipo}/excel`, params, `inmogestion360-${tipo}-${aFecha(new Date())}.xlsx`);
      this.avisos.ok('Reporte descargado');
    } catch (e) {
      this.avisos.error(e);
    } finally {
      this.descargando.set(null);
    }
  }
}
