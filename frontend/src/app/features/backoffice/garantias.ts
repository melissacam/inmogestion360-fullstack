import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Avisos, BoApi, erroresServidor, nombreCompleto, type ConsultaServidor, type Fila } from './comun';
import { TablaServidor, type Columna } from './tabla-servidor';

@Component({
  selector: 'bo-garantia-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, CurrencyPipe],
  template: `
    <h2 mat-dialog-title>Garantía · {{ g()['contrato']?.codigo }}</h2>
    <mat-dialog-content>
      <div class="bo-kpis">
        <div><span>Recibido</span><strong>{{ g()['montoRecibido'] | currency: 'USD' }}</strong></div>
        <div><span>Descuentos</span><strong>{{ g()['totalDescuentos'] | currency: 'USD' }}</strong></div>
        <div><span>Devuelto</span><strong>{{ g()['totalDevuelto'] | currency: 'USD' }}</strong></div>
        <div><span>Saldo por devolver</span><strong>{{ g()['saldo'] | currency: 'USD' }}</strong></div>
      </div>
      <h3>Historial de movimientos</h3>
      <table class="bo-simple">
        <tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Justificación</th></tr>
        @for (m of g()['movimientos']; track m._id) {
          <tr><td>{{ m.fecha }}</td><td><span class="estado estado--{{ m.tipo }} chip-mini">{{ m.tipo }}</span></td><td>{{ m.monto | currency: 'USD' }}</td><td>{{ m.justificacion || '—' }}</td></tr>
        } @empty { <tr><td colspan="4">Sin movimientos</td></tr> }
      </table>
      <h3>Registrar movimiento</h3>
      <form [formGroup]="f" class="bo-form bo-form--2" id="fg" (ngSubmit)="guardar()">
        <mat-form-field><mat-label>Tipo</mat-label>
          <mat-select formControlName="tipo"><mat-option value="descuento">Descuento</mat-option><mat-option value="devolucion">Devolución</mat-option>
            <mat-option value="recepcion">Recepción adicional</mat-option></mat-select></mat-form-field>
        <mat-form-field><mat-label>Monto (USD)</mat-label><input matInput type="number" formControlName="monto" />
          @if (f.value.tipo !== 'recepcion') { <mat-hint>Máximo {{ g()['saldo'] | currency: 'USD' }}</mat-hint> }
          <mat-error>{{ error('monto') }}</mat-error></mat-form-field>
        <mat-form-field class="bo-ancho"><mat-label>Justificación {{ f.value.tipo === 'descuento' ? '(obligatoria)' : '' }}</mat-label>
          <input matInput formControlName="justificacion" /><mat-error>{{ error('justificacion') }}</mat-error></mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="cambio">Cerrar</button>
      <button mat-flat-button form="fg" type="submit">Registrar</button>
    </mat-dialog-actions>
  `,
})
export class GarantiaForm {
  readonly g = signal(inject<{ fila: Fila }>(MAT_DIALOG_DATA).fila);
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  cambio = false;
  readonly f = inject(NonNullableFormBuilder).group({
    tipo: ['descuento'],
    monto: [null as number | null, [Validators.required, Validators.min(0.01)]],
    justificacion: [''],
  });

  error(c: string): string {
    const e = this.f.get(c)?.errors;
    if (!e) return '';
    if (e['servidor']) return e['servidor'];
    if (e['saldo']) return e['saldo'];
    if (e['min']) return 'Debe ser mayor que 0';
    return 'Campo obligatorio';
  }

  async guardar(): Promise<void> {
    const v = this.f.getRawValue();
    if (v.tipo === 'descuento' && !v.justificacion.trim()) this.f.controls.justificacion.setErrors({ required: true });
    if (v.tipo !== 'recepcion' && (v.monto ?? 0) > this.g()['saldo']) this.f.controls.monto.setErrors({ saldo: 'Supera el saldo de la garantía' });
    if (this.f.invalid) return this.f.markAllAsTouched();
    try {
      this.g.set(await this.api.enviar('POST', `garantias/${this.g()['_id']}/movimientos`, v));
      this.cambio = true;
      this.avisos.ok('Movimiento registrado');
      this.f.reset({ tipo: 'descuento', monto: null, justificacion: '' });
    } catch (e) {
      erroresServidor(e, this.f);
      this.avisos.error(e);
    }
  }
}

@Component({
  selector: 'bo-garantias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaServidor, MatButtonModule, MatCheckboxModule, FormsModule],
  template: `
    <div class="bo-cabecera"><h1>Garantías</h1></div>
    <div class="bo-filtros"><mat-checkbox [ngModel]="conSaldo()" (ngModelChange)="conSaldo.set($event)">Sólo con saldo por devolver</mat-checkbox></div>
    <bo-tabla [columnas]="columnas" [cargar]="cargar" [filtros]="{ conSaldo: conSaldo() ? 'true' : '' }" [recarga]="recarga()" [acciones]="acc" />
    <ng-template #acc let-f><button mat-button (click)="abrir(f)">Movimientos</button></ng-template>
  `,
})
export class GarantiasPage {
  private readonly api = inject(BoApi);
  private readonly dialog = inject(MatDialog);
  readonly recarga = signal(0);
  readonly conSaldo = signal(false);
  readonly columnas: Columna[] = [
    { clave: 'contrato', titulo: 'Contrato', valor: (f) => f['contrato']?.codigo },
    { clave: 'estadoContrato', titulo: 'Estado contrato', tipo: 'chip', valor: (f) => f['contrato']?.estado },
    { clave: 'arrendatario', titulo: 'Arrendatario', valor: (f) => nombreCompleto(f['arrendatario']) },
    { clave: 'montoRecibido', titulo: 'Recibido', tipo: 'moneda' },
    { clave: 'totalDescuentos', titulo: 'Descuentos', tipo: 'moneda' },
    { clave: 'totalDevuelto', titulo: 'Devuelto', tipo: 'moneda' },
    { clave: 'saldo', titulo: 'Saldo por devolver', tipo: 'moneda', orden: 'saldo' },
  ];
  readonly cargar = (c: ConsultaServidor) => this.api.pagina('garantias', c);

  abrir(fila: Fila): void {
    this.dialog.open(GarantiaForm, { data: { fila }, width: '720px', maxWidth: '96vw' }).afterClosed().subscribe((ok) => ok && this.recarga.update((n) => n + 1));
  }
}
