import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators, type ValidatorFn } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { ApiError } from '../../core/models';
import { Avisos, BoApi, aFecha, deFecha, erroresServidor, nombreCompleto, type ConsultaServidor, type Fila } from './comun';
import { TablaServidor, type Columna } from './tabla-servidor';

/** fechaFin > fechaInicio (la misma regla la aplica el servidor → 400). */
const finPosterior: ValidatorFn = (g) => {
  const ini = g.get('fechaInicio')?.value as Date | null;
  const fin = g.get('fechaFin')?.value as Date | null;
  return ini && fin && fin <= ini ? { fechas: 'La fecha de fin debe ser posterior a la de inicio' } : null;
};

const MENSAJES: Record<string, string> = { required: 'Campo obligatorio', min: 'Debe ser mayor que 0', max: 'Máximo 28' };
const errorDe = (f: { get(c: string): { errors: Record<string, unknown> | null } | null }, c: string) => {
  const e = f.get(c)?.errors;
  if (!e) return '';
  if (e['servidor']) return String(e['servidor']);
  const k = Object.keys(e)[0];
  return MENSAJES[k] ?? (k === 'matDatepickerParse' ? 'Fecha inválida' : 'Valor inválido');
};

@Component({
  selector: 'bo-contrato-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ d.fila ? 'Editar contrato ' + d.fila['codigo'] : 'Nuevo contrato' }}</h2>
    <mat-dialog-content>
      @if (conflicto()) {
        <div class="bo-alerta" role="alert">{{ conflicto() }}</div>
      }
      <form [formGroup]="f" class="bo-form bo-form--2" id="fc" (ngSubmit)="guardar()">
        <mat-form-field class="bo-ancho"><mat-label>Inmueble</mat-label>
          <mat-select formControlName="inmuebleId">@for (i of inmuebles(); track i['_id']) {
            <mat-option [value]="i['_id']">{{ i['referencia'] }} · {{ i['ciudad'] }} · {{ i['estado'] }}</mat-option>}</mat-select>
          <mat-error>{{ error('inmuebleId') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Arrendatario</mat-label>
          <mat-select formControlName="arrendatarioId">@for (a of arrendatarios(); track a['_id']) {
            <mat-option [value]="a['_id']">{{ nombre(a) }} · {{ a['identificacion'] }}</mat-option>}</mat-select>
          <mat-error>{{ error('arrendatarioId') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Oficina (opcional: la del inmueble)</mat-label>
          <mat-select formControlName="oficinaId"><mat-option [value]="null">La responsable del inmueble</mat-option>
            @for (o of oficinas(); track o['_id']) {<mat-option [value]="o['_id']">{{ o['codigo'] }} · {{ o['nombre'] }}</mat-option>}</mat-select></mat-form-field>
        <mat-form-field><mat-label>Fecha de inicio</mat-label>
          <input matInput [matDatepicker]="dpi" formControlName="fechaInicio" placeholder="dd/mm/aaaa" />
          <mat-datepicker-toggle matIconSuffix [for]="dpi" /><mat-datepicker #dpi />
          <mat-error>{{ error('fechaInicio') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Fecha de fin</mat-label>
          <input matInput [matDatepicker]="dpf" formControlName="fechaFin" [min]="f.value.fechaInicio" placeholder="dd/mm/aaaa" />
          <mat-datepicker-toggle matIconSuffix [for]="dpf" /><mat-datepicker #dpf />
          <mat-error>{{ error('fechaFin') }}</mat-error></mat-form-field>
        @if (f.errors?.['fechas'] && f.get('fechaFin')?.touched) {
          <p class="bo-ancho bo-error">{{ f.errors['fechas'] }}</p>
        }
        <mat-form-field><mat-label>Canon mensual (USD)</mat-label><input matInput type="number" formControlName="canonMensual" min="0" />
          <mat-error>{{ error('canonMensual') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Garantía (USD)</mat-label><input matInput type="number" formControlName="garantia" min="0" />
          <mat-error>{{ error('garantia') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Día de vencimiento (1–28)</mat-label><input matInput type="number" formControlName="diaVencimiento" />
          <mat-error>{{ error('diaVencimiento') }}</mat-error></mat-form-field>
        <mat-form-field class="bo-ancho"><mat-label>Condiciones</mat-label><textarea matInput rows="2" formControlName="condiciones"></textarea></mat-form-field>
        <mat-form-field class="bo-ancho"><mat-label>Observaciones</mat-label><textarea matInput rows="2" formControlName="observaciones"></textarea></mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button form="fc" type="submit" [disabled]="enviando()">Guardar</button>
    </mat-dialog-actions>
  `,
})
export class ContratoForm {
  readonly d = inject<{ fila: Fila | null }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly nombre = nombreCompleto;
  readonly inmuebles = signal<Fila[]>([]);
  readonly arrendatarios = signal<Fila[]>([]);
  readonly oficinas = signal<Fila[]>([]);
  readonly enviando = signal(false);
  readonly conflicto = signal('');
  private readonly c = this.d.fila;
  readonly f = inject(NonNullableFormBuilder).group(
    {
      inmuebleId: [this.c?.['inmuebleId'] ?? '', Validators.required],
      arrendatarioId: [this.c?.['arrendatarioId'] ?? '', Validators.required],
      oficinaId: [(this.c?.['oficinaId'] as string | null) ?? null],
      fechaInicio: [deFecha(this.c?.['fechaInicio']), Validators.required],
      fechaFin: [deFecha(this.c?.['fechaFin']), Validators.required],
      canonMensual: [this.c?.['canonMensual'] ?? (null as number | null), [Validators.required, Validators.min(0.01)]],
      garantia: [this.c?.['garantia'] ?? (null as number | null), [Validators.required, Validators.min(0)]],
      diaVencimiento: [this.c?.['diaVencimiento'] ?? 5, [Validators.required, Validators.min(1), Validators.max(28)]],
      condiciones: [this.c?.['condiciones'] ?? ''],
      observaciones: [this.c?.['observaciones'] ?? ''],
    },
    { validators: finPosterior },
  );

  constructor() {
    void this.api.opciones('inmuebles', { modalidad: 'alquiler' }).then((x) => this.inmuebles.set(x));
    void this.api.opciones('arrendatarios', { estado: 'activo' }).then((x) => this.arrendatarios.set(x));
    void this.api.opciones('oficinas').then((x) => this.oficinas.set(x));
  }

  error(c: string): string {
    return errorDe(this.f, c);
  }

  async guardar(): Promise<void> {
    this.conflicto.set('');
    if (this.f.invalid) return this.f.markAllAsTouched();
    const v = this.f.getRawValue();
    const datos = { ...v, fechaInicio: aFecha(v.fechaInicio), fechaFin: aFecha(v.fechaFin), oficinaId: v.oficinaId || null };
    this.enviando.set(true);
    try {
      await (this.c ? this.api.enviar('PUT', `contratos/${this.c['_id']}`, datos) : this.api.enviar('POST', 'contratos', datos));
      this.avisos.ok('Contrato guardado (pendiente de activar)');
      this.ref.close(true);
    } catch (e) {
      erroresServidor(e, this.f);
      if (e instanceof ApiError && e.status === 409) this.conflicto.set(e.message);
      this.avisos.error(e);
    } finally {
      this.enviando.set(false);
    }
  }
}

@Component({
  selector: 'bo-renovar-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatDatepickerModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>Renovar {{ d.fila['codigo'] }}</h2>
    <mat-dialog-content>
      <p>Se creará un contrato nuevo (activo) enlazado y se finalizará el actual. La garantía pendiente se traslada.</p>
      <form [formGroup]="f" class="bo-form" id="fr" (ngSubmit)="guardar()">
        <mat-form-field><mat-label>Nueva fecha de inicio</mat-label><input matInput [matDatepicker]="a" formControlName="fechaInicio" />
          <mat-datepicker-toggle matIconSuffix [for]="a" /><mat-datepicker #a /></mat-form-field>
        <mat-form-field><mat-label>Nueva fecha de fin</mat-label><input matInput [matDatepicker]="b" formControlName="fechaFin" [min]="f.value.fechaInicio" />
          <mat-datepicker-toggle matIconSuffix [for]="b" /><mat-datepicker #b /></mat-form-field>
        @if (f.errors?.['fechas']) { <p class="bo-error">{{ f.errors['fechas'] }}</p> }
        <mat-form-field><mat-label>Nuevo canon (USD)</mat-label><input matInput type="number" formControlName="canonMensual" /></mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button form="fr" type="submit">Renovar</button>
    </mat-dialog-actions>
  `,
})
export class RenovarForm {
  readonly d = inject<{ fila: Fila }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  private readonly fin = deFecha(this.d.fila['fechaFin'])!;
  readonly f = inject(NonNullableFormBuilder).group(
    {
      fechaInicio: [new Date(this.fin.getFullYear(), this.fin.getMonth(), this.fin.getDate() + 1) as Date | null, Validators.required],
      fechaFin: [new Date(this.fin.getFullYear() + 1, this.fin.getMonth(), this.fin.getDate()) as Date | null, Validators.required],
      canonMensual: [this.d.fila['canonMensual'] as number, [Validators.required, Validators.min(0.01)]],
    },
    { validators: finPosterior },
  );

  async guardar(): Promise<void> {
    if (this.f.invalid) return this.f.markAllAsTouched();
    const v = this.f.getRawValue();
    try {
      const nuevo = await this.api.enviar('POST', `contratos/${this.d.fila['_id']}/renovar`, { ...v, fechaInicio: aFecha(v.fechaInicio), fechaFin: aFecha(v.fechaFin) });
      this.avisos.ok(`Renovado: nuevo contrato ${nuevo['codigo']}`);
      this.ref.close(true);
    } catch (e) {
      this.avisos.error(e);
    }
  }
}

@Component({
  selector: 'bo-contratos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaServidor, MatButtonModule, MatMenuModule, MatFormFieldModule, MatInputModule, MatSelectModule, FormsModule],
  template: `
    <div class="bo-cabecera">
      <h1>Contratos</h1>
      <button mat-flat-button (click)="abrir(null)">Nuevo contrato</button>
    </div>
    <div class="bo-filtros">
      <mat-form-field><mat-label>Código</mat-label><input matInput [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="CTR-2026-…" /></mat-form-field>
      <mat-form-field><mat-label>Estado</mat-label>
        <mat-select [ngModel]="estado()" (ngModelChange)="estado.set($event)"><mat-option value="">Todos</mat-option>
          @for (e of estados; track e) {<mat-option [value]="e">{{ e }}</mat-option>}</mat-select></mat-form-field>
    </div>
    <bo-tabla [columnas]="columnas" [cargar]="cargar" [filtros]="{ q: q(), estado: estado() }" [recarga]="recarga()" [acciones]="acc" />
    <ng-template #acc let-f>
      <button mat-button [matMenuTriggerFor]="m">Acciones ▾</button>
      <mat-menu #m="matMenu">
        @if (f.estado === 'pendiente') {
          <button mat-menu-item (click)="activar(f)">Activar</button>
          <button mat-menu-item (click)="abrir(f)">Editar</button>
        }
        @if (f.estado === 'activo') {
          <button mat-menu-item (click)="renovar(f)">Renovar</button>
          <button mat-menu-item (click)="cerrar(f, 'finalizar')">Finalizar</button>
        }
        @if (f.estado === 'pendiente' || f.estado === 'activo') {
          <button mat-menu-item (click)="cerrar(f, 'cancelar')">Cancelar</button>
        }
        <button mat-menu-item (click)="eliminar(f)">Eliminar</button>
      </mat-menu>
    </ng-template>
  `,
})
export class ContratosPage {
  private readonly api = inject(BoApi);
  private readonly dialog = inject(MatDialog);
  private readonly avisos = inject(Avisos);
  readonly estados = ['pendiente', 'activo', 'finalizado', 'cancelado'];
  readonly recarga = signal(0);
  readonly q = signal('');
  readonly estado = signal('');
  readonly columnas: Columna[] = [
    { clave: 'codigo', titulo: 'Código', orden: 'codigo' },
    { clave: 'inmueble', titulo: 'Inmueble', valor: (f) => `${f['inmueble']?.referencia ?? '—'} · ${f['inmueble']?.ciudad ?? ''}` },
    { clave: 'arrendatario', titulo: 'Arrendatario', valor: (f) => nombreCompleto(f['arrendatario']) },
    { clave: 'oficina', titulo: 'Oficina', valor: (f) => f['oficina']?.codigo },
    { clave: 'fechaInicio', titulo: 'Inicio', tipo: 'fecha', orden: 'fechaInicio', valor: (f) => deFecha(f['fechaInicio']) },
    { clave: 'fechaFin', titulo: 'Fin', tipo: 'fecha', orden: 'fechaFin', valor: (f) => deFecha(f['fechaFin']) },
    { clave: 'canonMensual', titulo: 'Canon', tipo: 'moneda', orden: 'canonMensual' },
    { clave: 'estado', titulo: 'Estado', tipo: 'chip', orden: 'estado' },
  ];
  readonly cargar = (c: ConsultaServidor) => this.api.pagina('contratos', c);
  private refrescar = () => this.recarga.update((n) => n + 1);

  abrir(fila: Fila | null): void {
    this.dialog.open(ContratoForm, { data: { fila }, width: '760px', maxWidth: '96vw' }).afterClosed().subscribe((ok) => ok && this.refrescar());
  }

  renovar(fila: Fila): void {
    this.dialog.open(RenovarForm, { data: { fila }, width: '480px' }).afterClosed().subscribe((ok) => ok && this.refrescar());
  }

  async activar(f: Fila): Promise<void> {
    if (!(await this.avisos.confirmar('Activar contrato', `Se generarán las cuotas mensuales y la garantía de ${f['codigo']}; el inmueble pasará a "alquilado".`, 'Activar'))) return;
    await this.accion(() => this.api.enviar('POST', `contratos/${f['_id']}/activar`), `Contrato ${f['codigo']} activado`);
  }

  async cerrar(f: Fila, accion: 'finalizar' | 'cancelar'): Promise<void> {
    const ok = await this.avisos.confirmar(
      accion === 'finalizar' ? 'Finalizar contrato' : 'Cancelar contrato',
      `¿Seguro que desea ${accion} ${f['codigo']}? El inmueble quedará disponible y se eliminarán las cuotas futuras sin abonos.`,
      accion === 'finalizar' ? 'Finalizar' : 'Cancelar contrato',
    );
    if (ok) await this.accion(() => this.api.enviar('POST', `contratos/${f['_id']}/${accion}`, {}), `Contrato ${f['codigo']} ${accion === 'finalizar' ? 'finalizado' : 'cancelado'}`);
  }

  async eliminar(f: Fila): Promise<void> {
    if (!(await this.avisos.confirmar('Eliminar contrato', `¿Eliminar ${f['codigo']}? Si tiene pagos no se podrá (sólo cancelar).`, 'Eliminar'))) return;
    await this.accion(() => this.api.enviar('DELETE', `contratos/${f['_id']}`), 'Contrato eliminado');
  }

  private async accion(fn: () => Promise<unknown>, mensaje: string): Promise<void> {
    try {
      await fn();
      this.avisos.ok(mensaje);
      this.refrescar();
    } catch (e) {
      this.avisos.error(e);
    }
  }
}
