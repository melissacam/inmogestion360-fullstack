import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { Avisos, BoApi, erroresServidor, nombreCompleto, type ConsultaServidor, type Fila } from './comun';
import { TablaServidor, type Columna } from './tabla-servidor';

const TELEFONO = /^(\+593\d{8,9}|0\d{8,9})$/;

@Component({
  selector: 'bo-arrendatario-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ d.fila ? 'Editar arrendatario' : 'Nuevo arrendatario' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="f" class="bo-form bo-form--2" id="fa" (ngSubmit)="guardar()">
        <mat-form-field><mat-label>Identificación (cédula, RUC o pasaporte)</mat-label><input matInput formControlName="identificacion" />
          <mat-error>{{ error('identificacion') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Estado</mat-label>
          <mat-select formControlName="estado"><mat-option value="activo">activo</mat-option><mat-option value="inactivo">inactivo</mat-option></mat-select></mat-form-field>
        <mat-form-field><mat-label>Nombres</mat-label><input matInput formControlName="nombres" /><mat-error>{{ error('nombres') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Apellidos</mat-label><input matInput formControlName="apellidos" /><mat-error>{{ error('apellidos') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Teléfono</mat-label><input matInput formControlName="telefono" /><mat-error>{{ error('telefono') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Correo</mat-label><input matInput formControlName="email" type="email" /><mat-error>{{ error('email') }}</mat-error></mat-form-field>
        <mat-form-field class="bo-ancho"><mat-label>Dirección</mat-label><input matInput formControlName="direccion" /></mat-form-field>
        <mat-form-field class="bo-ancho"><mat-label>Ocupación</mat-label><input matInput formControlName="ocupacion" /></mat-form-field>
        <div class="bo-ancho bo-sub">
          <strong>Referencias</strong>
          <button mat-button type="button" (click)="agregarReferencia()" [disabled]="refs.length >= 5">Añadir referencia</button>
        </div>
        @for (r of refs.controls; track $index; let i = $index) {
          <div class="bo-ancho bo-fila" [formGroup]="r">
            <mat-form-field><mat-label>Nombre</mat-label><input matInput formControlName="nombre" /></mat-form-field>
            <mat-form-field><mat-label>Teléfono</mat-label><input matInput formControlName="telefono" /><mat-error>Teléfono inválido</mat-error></mat-form-field>
            <mat-form-field><mat-label>Relación</mat-label><input matInput formControlName="relacion" /></mat-form-field>
            <button mat-button type="button" class="bo-peligro-texto" (click)="refs.removeAt(i)">Quitar</button>
          </div>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button form="fa" type="submit" [disabled]="enviando()">Guardar</button>
    </mat-dialog-actions>
  `,
})
export class ArrendatarioForm {
  readonly d = inject<{ fila: Fila | null }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  private readonly fb = inject(NonNullableFormBuilder);
  readonly enviando = signal(false);
  readonly refs = this.fb.array(((this.d.fila?.['referencias'] as Fila[] | undefined) ?? []).map((r) => this.referencia(r)));
  readonly f = this.fb.group({
    identificacion: [this.d.fila?.['identificacion'] ?? '', [Validators.required, Validators.pattern(/^(\d{10}|\d{13}|[A-Za-z0-9]{5,20})$/)]],
    nombres: [this.d.fila?.['nombres'] ?? '', Validators.required],
    apellidos: [this.d.fila?.['apellidos'] ?? '', Validators.required],
    telefono: [this.d.fila?.['telefono'] ?? '', [Validators.required, Validators.pattern(TELEFONO)]],
    email: [this.d.fila?.['email'] ?? '', [Validators.required, Validators.email]],
    direccion: [this.d.fila?.['direccion'] ?? ''],
    ocupacion: [this.d.fila?.['ocupacion'] ?? ''],
    estado: [this.d.fila?.['estado'] ?? 'activo'],
    referencias: this.refs,
  });

  private referencia(r: Fila = {}) {
    return this.fb.group({
      nombre: [r['nombre'] ?? '', Validators.required],
      telefono: [r['telefono'] ?? '', [Validators.required, Validators.pattern(TELEFONO)]],
      relacion: [r['relacion'] ?? ''],
    });
  }

  agregarReferencia(): void {
    this.refs.push(this.referencia());
  }

  error(c: string): string {
    const e = this.f.get(c)?.errors;
    if (!e) return '';
    if (e['servidor']) return e['servidor'];
    if (e['required']) return 'Campo obligatorio';
    if (e['email']) return 'Correo inválido';
    if (e['pattern']) return c === 'telefono' ? 'Teléfono inválido (ej. 0991234567)' : 'Formato inválido';
    return 'Valor inválido';
  }

  async guardar(): Promise<void> {
    if (this.f.invalid) return this.f.markAllAsTouched();
    this.enviando.set(true);
    try {
      const v = this.f.getRawValue();
      await (this.d.fila ? this.api.enviar('PUT', `arrendatarios/${this.d.fila['_id']}`, v) : this.api.enviar('POST', 'arrendatarios', v));
      this.avisos.ok('Arrendatario guardado');
      this.ref.close(true);
    } catch (e) {
      erroresServidor(e, this.f);
      this.avisos.error(e);
    } finally {
      this.enviando.set(false);
    }
  }
}

/** Historial del arrendatario: contratos, pagos y garantías (también lo usa el portal). */
@Component({
  selector: 'bo-historial',
  imports: [MatTabsModule, MatChipsModule, CurrencyPipe],
  template: `
    @if (datos(); as h) {
      <div class="bo-kpis">
        <div><span>Contratos activos</span><strong>{{ h.resumen.contratosActivos }}</strong></div>
        <div><span>Total pagado</span><strong>{{ h.resumen.totalPagado | currency: 'USD' }}</strong></div>
        <div><span>Saldo pendiente</span><strong>{{ h.resumen.saldoPendiente | currency: 'USD' }}</strong></div>
        <div><span>Cuotas vencidas</span><strong>{{ h.resumen.cuotasVencidas }}</strong></div>
        <div><span>Garantía por devolver</span><strong>{{ h.resumen.garantiaPorDevolver | currency: 'USD' }}</strong></div>
      </div>
      <mat-tab-group>
        <mat-tab label="Contratos ({{ h.contratos.length }})">
          <table class="bo-simple">
            <tr><th>Código</th><th>Inmueble</th><th>Vigencia</th><th>Canon</th><th>Estado</th></tr>
            @for (c of h.contratos; track c._id) {
              <tr><td>{{ c.codigo }}</td><td>{{ c.inmueble?.referencia }} · {{ c.inmueble?.ciudad }}</td><td>{{ c.fechaInicio }} → {{ c.fechaFin }}</td>
                <td>{{ c.canonMensual | currency: 'USD' }}</td><td><span class="estado estado--{{ c.estado }} chip-mini">{{ c.estado }}</span></td></tr>
            } @empty { <tr><td colspan="5">Sin contratos</td></tr> }
          </table>
        </mat-tab>
        <mat-tab label="Pagos ({{ h.pagos.length }})">
          <table class="bo-simple">
            <tr><th>Contrato</th><th>Periodo</th><th>Vence</th><th>Monto</th><th>Pagado</th><th>Saldo</th><th>Estado</th></tr>
            @for (p of h.pagos; track p._id) {
              <tr><td>{{ p.contrato?.codigo }}</td><td>{{ p.periodo }}</td><td>{{ p.fechaVencimiento }}</td><td>{{ p.monto | currency: 'USD' }}</td>
                <td>{{ p.pagado | currency: 'USD' }}</td><td>{{ p.saldo | currency: 'USD' }}</td><td><span class="estado estado--{{ p.estado }} chip-mini">{{ p.estado }}</span></td></tr>
            } @empty { <tr><td colspan="7">Sin pagos</td></tr> }
          </table>
        </mat-tab>
        <mat-tab label="Garantías ({{ h.garantias.length }})">
          @for (g of h.garantias; track g._id) {
            <h4>{{ g.contrato?.codigo }} — recibido {{ g.montoRecibido | currency: 'USD' }} · saldo por devolver {{ g.saldo | currency: 'USD' }}</h4>
            <table class="bo-simple">
              <tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Justificación</th></tr>
              @for (m of g.movimientos; track m._id) {
                <tr><td>{{ m.fecha }}</td><td>{{ m.tipo }}</td><td>{{ m.monto | currency: 'USD' }}</td><td>{{ m.justificacion || '—' }}</td></tr>
              }
            </table>
          } @empty { <p>Sin garantías</p> }
        </mat-tab>
      </mat-tab-group>
    } @else {
      <p>Cargando historial…</p>
    }
  `,
})
export class HistorialArrendatario {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly datos = input<any>(null);
}

@Component({
  selector: 'bo-historial-dialogo',
  imports: [MatDialogModule, MatButtonModule, HistorialArrendatario],
  template: `
    <h2 mat-dialog-title>Historial de {{ nombre }}</h2>
    <mat-dialog-content><bo-historial [datos]="h()" /></mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-button mat-dialog-close>Cerrar</button></mat-dialog-actions>
  `,
})
export class HistorialDialogo {
  readonly d = inject<{ fila: Fila }>(MAT_DIALOG_DATA);
  readonly nombre = nombreCompleto(this.d.fila);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly h = signal<Fila | null>(null);

  constructor() {
    this.api.get(`arrendatarios/${this.d.fila['_id']}/historial`).then((h) => this.h.set(h), (e) => this.avisos.error(e));
  }
}

@Component({
  selector: 'bo-arrendatarios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaServidor, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, FormsModule],
  template: `
    <div class="bo-cabecera">
      <h1>Arrendatarios</h1>
      <button mat-flat-button (click)="abrir(null)">Nuevo arrendatario</button>
    </div>
    <div class="bo-filtros">
      <mat-form-field><mat-label>Buscar</mat-label><input matInput [ngModel]="q()" (ngModelChange)="q.set($event)" placeholder="Nombre, identificación, correo" /></mat-form-field>
      <mat-form-field><mat-label>Estado</mat-label>
        <mat-select [ngModel]="estado()" (ngModelChange)="estado.set($event)"><mat-option value="">Todos</mat-option><mat-option value="activo">activo</mat-option><mat-option value="inactivo">inactivo</mat-option></mat-select></mat-form-field>
    </div>
    <bo-tabla [columnas]="columnas" [cargar]="cargar" [filtros]="{ q: q(), estado: estado() }" [recarga]="recarga()" [acciones]="acc" />
    <ng-template #acc let-f>
      <button mat-button (click)="historial(f)">Historial</button>
      <button mat-button (click)="abrir(f)">Editar</button>
      <button mat-button class="bo-peligro-texto" (click)="eliminar(f)">Eliminar</button>
    </ng-template>
  `,
})
export class ArrendatariosPage {
  private readonly api = inject(BoApi);
  private readonly dialog = inject(MatDialog);
  private readonly avisos = inject(Avisos);
  readonly recarga = signal(0);
  readonly q = signal('');
  readonly estado = signal('');
  readonly columnas: Columna[] = [
    { clave: 'identificacion', titulo: 'Identificación', orden: 'identificacion' },
    { clave: 'nombre', titulo: 'Nombre', valor: nombreCompleto, orden: 'apellidos' },
    { clave: 'telefono', titulo: 'Teléfono' },
    { clave: 'email', titulo: 'Correo' },
    { clave: 'ocupacion', titulo: 'Ocupación' },
    { clave: 'estado', titulo: 'Estado', tipo: 'chip', orden: 'estado' },
  ];
  readonly cargar = (c: ConsultaServidor) => this.api.pagina('arrendatarios', c);

  abrir(fila: Fila | null): void {
    this.dialog.open(ArrendatarioForm, { data: { fila }, width: '720px' }).afterClosed().subscribe((ok) => ok && this.recarga.update((n) => n + 1));
  }

  historial(fila: Fila): void {
    this.dialog.open(HistorialDialogo, { data: { fila }, width: '960px', maxWidth: '96vw' });
  }

  async eliminar(f: Fila): Promise<void> {
    if (!(await this.avisos.confirmar('Eliminar arrendatario', `¿Eliminar a ${nombreCompleto(f)}?`, 'Eliminar'))) return;
    try {
      await this.api.enviar('DELETE', `arrendatarios/${f['_id']}`);
      this.avisos.ok('Arrendatario eliminado');
      this.recarga.update((n) => n + 1);
    } catch (e) {
      this.avisos.error(e);
    }
  }
}
