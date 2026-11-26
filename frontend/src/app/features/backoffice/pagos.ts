import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Avisos, BoApi, aFecha, deFecha, erroresServidor, nombreCompleto, type ConsultaServidor, type Fila } from './comun';
import { TablaServidor, type Columna } from './tabla-servidor';

const METODOS = ['efectivo', 'transferencia', 'deposito', 'tarjeta', 'cheque'];

@Component({
  selector: 'bo-abono-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatButtonModule, CurrencyPipe],
  template: `
    <h2 mat-dialog-title>Cuota {{ p['periodo'] }} · {{ p['contrato']?.codigo }}</h2>
    <mat-dialog-content>
      <p>Monto {{ p['monto'] | currency: 'USD' }} · pagado {{ p['pagado'] | currency: 'USD' }} · <strong>saldo {{ p['saldo'] | currency: 'USD' }}</strong></p>
      @if (p['abonos']?.length) {
        <table class="bo-simple">
          <tr><th>Fecha</th><th>Monto</th><th>Método</th><th>Comprobante</th><th>Observación</th></tr>
          @for (a of p['abonos']; track a._id) {
            <tr><td>{{ a.fecha }}</td><td>{{ a.monto | currency: 'USD' }}</td><td>{{ a.metodo }}</td><td>{{ a.comprobante || '—' }}</td><td>{{ a.observacion || '—' }}</td></tr>
          }
        </table>
      }
      @if (p['saldo'] > 0 && !soloVer) {
        <h3>Registrar abono</h3>
        <form [formGroup]="f" class="bo-form bo-form--2" id="fab" (ngSubmit)="guardar()">
          <mat-form-field><mat-label>Monto (USD)</mat-label><input matInput type="number" formControlName="monto" />
            <mat-hint>Máximo {{ p['saldo'] | currency: 'USD' }}</mat-hint>
            <mat-error>{{ error('monto') }}</mat-error></mat-form-field>
          <mat-form-field><mat-label>Método</mat-label>
            <mat-select formControlName="metodo">@for (m of metodos; track m) {<mat-option [value]="m">{{ m }}</mat-option>}</mat-select></mat-form-field>
          <mat-form-field><mat-label>Fecha</mat-label><input matInput [matDatepicker]="dp" formControlName="fecha" />
            <mat-datepicker-toggle matIconSuffix [for]="dp" /><mat-datepicker #dp /></mat-form-field>
          <mat-form-field><mat-label>Comprobante</mat-label><input matInput formControlName="comprobante" /></mat-form-field>
          <mat-form-field class="bo-ancho"><mat-label>Observación</mat-label><input matInput formControlName="observacion" /></mat-form-field>
        </form>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cerrar</button>
      @if (p['saldo'] > 0 && !soloVer) {
        <button mat-flat-button form="fab" type="submit" [disabled]="enviando()">Registrar abono</button>
      }
    </mat-dialog-actions>
  `,
})
export class AbonoForm {
  private readonly d = inject<{ fila: Fila; soloVer?: boolean }>(MAT_DIALOG_DATA);
  readonly p = this.d.fila;
  readonly soloVer = !!this.d.soloVer;
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly metodos = METODOS;
  readonly enviando = signal(false);
  readonly f = inject(NonNullableFormBuilder).group({
    monto: [this.p['saldo'] as number, [Validators.required, Validators.min(0.01), Validators.max(this.p['saldo'])]],
    metodo: ['transferencia', Validators.required],
    fecha: [new Date() as Date | null],
    comprobante: [''],
    observacion: [''],
  });

  error(c: string): string {
    const e = this.f.get(c)?.errors;
    if (!e) return '';
    if (e['servidor']) return e['servidor'];
    if (e['max']) return 'El abono no puede superar el saldo';
    if (e['min']) return 'Debe ser mayor que 0';
    return 'Campo obligatorio';
  }

  async guardar(): Promise<void> {
    if (this.f.invalid) return this.f.markAllAsTouched();
    const v = this.f.getRawValue();
    this.enviando.set(true);
    try {
      const r = await this.api.enviar('POST', `pagos/${this.p['_id']}/abonos`, { ...v, fecha: aFecha(v.fecha) || undefined });
      this.avisos.ok(`Abono registrado: cuota ${r['estado']}`);
      this.ref.close(true);
    } catch (e) {
      erroresServidor(e, this.f);
      this.avisos.error(e);
    } finally {
      this.enviando.set(false);
    }
  }
}

@Component({
  selector: 'bo-pagos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaServidor, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, FormsModule],
  template: `
    <div class="bo-cabecera"><h1>Pagos</h1></div>
    <div class="bo-filtros">
      <mat-form-field><mat-label>Estado</mat-label>
        <mat-select [ngModel]="estado()" (ngModelChange)="estado.set($event)"><mat-option value="">Todos</mat-option>
          @for (e of estados; track e) {<mat-option [value]="e">{{ e }}</mat-option>}</mat-select></mat-form-field>
      <mat-form-field><mat-label>Vence desde</mat-label><input matInput [matDatepicker]="a" [ngModel]="desde()" (ngModelChange)="desde.set($event)" />
        <mat-datepicker-toggle matIconSuffix [for]="a" /><mat-datepicker #a /></mat-form-field>
      <mat-form-field><mat-label>Vence hasta</mat-label><input matInput [matDatepicker]="b" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" />
        <mat-datepicker-toggle matIconSuffix [for]="b" /><mat-datepicker #b /></mat-form-field>
    </div>
    <bo-tabla [columnas]="columnas" [cargar]="cargar" [filtros]="{ estado: estado(), desde: fecha(desde()), hasta: fecha(hasta()) }" [recarga]="recarga()" [acciones]="acc" />
    <ng-template #acc let-f>
      @if (f.saldo > 0) {
        <button mat-flat-button (click)="abrir(f)">Abonar</button>
      } @else {
        <button mat-button (click)="abrir(f, true)">Ver abonos</button>
      }
    </ng-template>
  `,
})
export class PagosPage {
  private readonly api = inject(BoApi);
  private readonly dialog = inject(MatDialog);
  readonly estados = ['pendiente', 'parcial', 'pagado', 'vencido'];
  readonly recarga = signal(0);
  readonly estado = signal('');
  readonly desde = signal<Date | null>(null);
  readonly hasta = signal<Date | null>(null);
  readonly fecha = aFecha;
  readonly columnas: Columna[] = [
    { clave: 'contrato', titulo: 'Contrato', valor: (f) => f['contrato']?.codigo },
    { clave: 'arrendatario', titulo: 'Arrendatario', valor: (f) => nombreCompleto(f['arrendatario']) },
    { clave: 'inmueble', titulo: 'Inmueble', valor: (f) => f['inmueble']?.referencia },
    { clave: 'periodo', titulo: 'Periodo', orden: 'periodo' },
    { clave: 'fechaVencimiento', titulo: 'Vence', tipo: 'fecha', orden: 'fechaVencimiento', valor: (f) => deFecha(f['fechaVencimiento']) },
    { clave: 'monto', titulo: 'Monto', tipo: 'moneda', orden: 'monto' },
    { clave: 'pagado', titulo: 'Pagado', tipo: 'moneda' },
    { clave: 'saldo', titulo: 'Saldo', tipo: 'moneda' },
    { clave: 'estado', titulo: 'Estado', tipo: 'chip' },
  ];
  readonly cargar = (c: ConsultaServidor) => this.api.pagina('pagos', c);

  abrir(fila: Fila, soloVer = false): void {
    this.dialog.open(AbonoForm, { data: { fila, soloVer }, width: '680px', maxWidth: '96vw' }).afterClosed().subscribe((ok) => ok && this.recarga.update((n) => n + 1));
  }
}
