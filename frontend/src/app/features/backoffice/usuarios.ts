import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ETIQUETA_ROL, ROLES } from '../../core/auth/sesion';
import { contrasenaFuerte } from '../../shared/forms/contrasena';
import { Avisos, BoApi, erroresServidor, nombreCompleto, type ConsultaServidor, type Fila } from './comun';
import { TablaServidor, type Columna } from './tabla-servidor';

@Component({
  selector: 'bo-usuario-form',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ d.fila ? 'Editar usuario' : 'Nuevo usuario' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="f" class="bo-form" id="fu" (ngSubmit)="guardar()">
        <mat-form-field><mat-label>Correo</mat-label><input matInput formControlName="email" type="email" />
          <mat-error>{{ error('email') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Nombres</mat-label><input matInput formControlName="nombres" />
          <mat-error>{{ error('nombres') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>{{ d.fila ? 'Nueva contraseña (opcional)' : 'Contraseña' }}</mat-label>
          <input matInput formControlName="password" type="password" autocomplete="new-password" />
          <mat-hint>≥ 12 caracteres con mayúscula, minúscula, número y símbolo</mat-hint>
          <mat-error>{{ error('password') }}</mat-error></mat-form-field>
        <mat-form-field><mat-label>Rol</mat-label>
          <mat-select formControlName="rol">@for (r of roles; track r) {<mat-option [value]="r">{{ etiqueta[r] }}</mat-option>}</mat-select></mat-form-field>
        @if (f.value.rol === 'agente') {
          <mat-form-field><mat-label>Oficina</mat-label>
            <mat-select formControlName="oficinaId">@for (o of oficinas(); track o['_id']) {<mat-option [value]="o['_id']">{{ o['codigo'] }} · {{ o['nombre'] }}</mat-option>}</mat-select>
            <mat-error>{{ error('oficinaId') }}</mat-error></mat-form-field>
        }
        @if (f.value.rol === 'arrendatario') {
          <mat-form-field><mat-label>Arrendatario vinculado</mat-label>
            <mat-select formControlName="arrendatarioId">@for (a of arrendatarios(); track a['_id']) {<mat-option [value]="a['_id']">{{ nombre(a) }} · {{ a['identificacion'] }}</mat-option>}</mat-select>
            <mat-error>{{ error('arrendatarioId') }}</mat-error></mat-form-field>
        }
        <mat-checkbox formControlName="activo">Activo</mat-checkbox>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button form="fu" type="submit" [disabled]="enviando()">Guardar</button>
    </mat-dialog-actions>
  `,
})
export class UsuarioForm {
  readonly d = inject<{ fila: Fila | null }>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef);
  private readonly api = inject(BoApi);
  private readonly avisos = inject(Avisos);
  readonly roles = ROLES;
  readonly etiqueta = ETIQUETA_ROL;
  readonly nombre = nombreCompleto;
  readonly oficinas = signal<Fila[]>([]);
  readonly arrendatarios = signal<Fila[]>([]);
  readonly enviando = signal(false);
  readonly f = inject(NonNullableFormBuilder).group({
    email: [this.d.fila?.['email'] ?? '', [Validators.required, Validators.email]],
    nombres: [this.d.fila?.['nombres'] ?? '', Validators.required],
    password: ['', this.d.fila ? [contrasenaFuerte()] : [Validators.required, contrasenaFuerte()]],
    rol: [this.d.fila?.['rol'] ?? 'agente', Validators.required],
    oficinaId: [this.d.fila?.['oficinaId'] ?? null],
    arrendatarioId: [this.d.fila?.['arrendatarioId'] ?? null],
    activo: [this.d.fila?.['activo'] ?? true],
  });

  constructor() {
    void this.api.opciones('oficinas').then((o) => this.oficinas.set(o));
    void this.api.opciones('arrendatarios').then((a) => this.arrendatarios.set(a));
  }

  error(c: string): string {
    const e = this.f.get(c)?.errors;
    if (!e) return '';
    if (e['servidor']) return e['servidor'];
    if (e['required']) return 'Campo obligatorio';
    if (e['email']) return 'Correo inválido';
    return String(Object.values(e)[0] ?? 'Valor inválido');
  }

  async guardar(): Promise<void> {
    if (this.f.invalid) return this.f.markAllAsTouched();
    const v = this.f.getRawValue();
    const datos = {
      ...v,
      password: v.password || undefined,
      oficinaId: v.rol === 'agente' ? v.oficinaId : null,
      arrendatarioId: v.rol === 'arrendatario' ? v.arrendatarioId : null,
    };
    this.enviando.set(true);
    try {
      await (this.d.fila ? this.api.enviar('PATCH', `usuarios/${this.d.fila['_id']}`, datos) : this.api.enviar('POST', 'usuarios', datos));
      this.avisos.ok('Usuario guardado');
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
  selector: 'bo-usuarios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TablaServidor, MatButtonModule],
  template: `
    <div class="bo-cabecera">
      <h1>Usuarios</h1>
      <button mat-flat-button (click)="abrir(null)">Nuevo usuario</button>
    </div>
    <bo-tabla [columnas]="columnas" [cargar]="cargar" [recarga]="recarga()" [acciones]="acc" />
    <ng-template #acc let-f>
      <button mat-button (click)="abrir(f)">Editar</button>
      <button mat-button class="bo-peligro-texto" (click)="eliminar(f)">Eliminar</button>
    </ng-template>
  `,
})
export class UsuariosPage {
  private readonly api = inject(BoApi);
  private readonly dialog = inject(MatDialog);
  private readonly avisos = inject(Avisos);
  readonly recarga = signal(0);
  readonly columnas: Columna[] = [
    { clave: 'email', titulo: 'Correo', orden: 'email' },
    { clave: 'nombres', titulo: 'Nombres', orden: 'nombres' },
    { clave: 'rol', titulo: 'Rol', tipo: 'chip' },
    { clave: 'oficina', titulo: 'Oficina', valor: (f) => f['oficina']?.codigo },
    { clave: 'activo', titulo: 'Estado', tipo: 'chip', valor: (f) => (f['activo'] ? 'activo' : 'inactivo') },
  ];
  readonly cargar = (c: ConsultaServidor) => this.api.pagina('usuarios', c);

  abrir(fila: Fila | null): void {
    this.dialog.open(UsuarioForm, { data: { fila }, width: '520px' }).afterClosed().subscribe((ok) => ok && this.recarga.update((n) => n + 1));
  }

  async eliminar(f: Fila): Promise<void> {
    if (!(await this.avisos.confirmar('Eliminar usuario', `¿Eliminar a ${f['email']}? Esta acción no se puede deshacer.`, 'Eliminar'))) return;
    try {
      await this.api.enviar('DELETE', `usuarios/${f['_id']}`);
      this.avisos.ok('Usuario eliminado');
      this.recarga.update((n) => n + 1);
    } catch (e) {
      this.avisos.error(e);
    }
  }
}
