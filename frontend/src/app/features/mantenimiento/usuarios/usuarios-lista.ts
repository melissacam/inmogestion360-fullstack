import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ETIQUETA_ROL, ROLES, iniciales, type Rol, type Usuario, type UsuarioDatos } from '../../../core/auth/sesion';
import { UsuariosApi } from '../../../core/auth/usuarios.api';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { DatosService } from '../../../core/state/datos.service';
import { Campo } from '../../../shared/forms/campo';
import { AYUDA_PASSWORD, contrasenaFuerte } from '../../../shared/forms/contrasena';
import { aplicarErroresServidor } from '../../../shared/forms/form-utils';
import { V } from '../../../shared/forms/validadores';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { Icon } from '../../../shared/ui/icon/icon';
import { SearchBox } from '../../../shared/ui/search-box/search-box';
import { normalizar, terminos } from '../../../core/utils/texto';

/**
 * Gestión de usuarios (sólo admin): alta, edición, activar/desactivar, restablecer contraseña y baja.
 * Las reglas (no tocar el propio usuario ni dejar el sistema sin administradores) las aplica el servidor (409);
 * aquí sólo se deshabilitan las acciones sobre el propio usuario para no ofrecer lo que se va a rechazar.
 */
@Component({
  selector: 'app-usuarios-lista',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, Campo, EmptyState, Icon, SearchBox],
  template: `
    <div class="toolbar">
      <app-search-box [(valor)]="q" inputId="buscar-usuarios" etiqueta="Buscar usuarios" placeholder="Correo o nombre…" />
      <span class="toolbar__count num" aria-live="polite">{{ filas().length }} de {{ usuarios().length }}</span>
      <span class="toolbar__spacer"></span>
      <button type="button" class="btn btn--primary" (click)="nuevo()" [disabled]="editando() !== null"><app-icon name="plus" /> Nuevo usuario</button>
    </div>

    @if (editando() !== null) {
      <form class="form-card usr-form" [formGroup]="form" (ngSubmit)="guardar()" novalidate aria-labelledby="usr-form-t" [attr.aria-busy]="enviando()">
        <div class="form-card__head">
          <div class="form-card__icon"><app-icon name="shield" /></div>
          <div>
            <h3 id="usr-form-t">{{ editando() === 'nuevo' ? 'Nuevo usuario' : 'Editar usuario' }}</h3>
            <p>{{ editando() === 'nuevo' ? ayudaClave : 'Deje la contraseña vacía para conservar la actual. ' + ayudaClave }}</p>
          </div>
        </div>
        @if (general(); as g) {
          <p class="callout callout--danger" role="alert"><app-icon name="alert-circle" /> {{ g }}</p>
        }
        <div class="form-grid">
          <app-campo para="u-nombres" etiqueta="Nombres" [control]="form.controls.nombres" obligatorio>
            <input id="u-nombres" class="input" formControlName="nombres" autocomplete="off" />
          </app-campo>
          <app-campo para="u-email" etiqueta="Correo electrónico" [control]="form.controls.email" obligatorio>
            <input id="u-email" class="input" type="email" formControlName="email" autocomplete="off" />
          </app-campo>
          <app-campo para="u-rol" etiqueta="Rol" [control]="form.controls.rol" obligatorio>
            <select id="u-rol" class="input" formControlName="rol">
              @for (r of roles; track r) {
                <option [value]="r">{{ etiquetaRol[r] }}</option>
              }
            </select>
          </app-campo>
          @if (form.controls.rol.value !== 'arrendatario') {
            <app-campo para="u-oficina" etiqueta="Oficina" [control]="form.controls.oficinaId" [obligatorio]="form.controls.rol.value === 'agente'" ayuda="Obligatoria para los agentes">
              <select id="u-oficina" class="input" formControlName="oficinaId">
                <option value="">Sin oficina</option>
                @for (o of datos.oficinas.items(); track o._id) {
                  <option [value]="o._id">{{ o.codigo }} · {{ o.nombre }}</option>
                }
              </select>
            </app-campo>
          }
          <app-campo para="u-password" [etiqueta]="editando() === 'nuevo' ? 'Contraseña' : 'Nueva contraseña (opcional)'" [control]="form.controls.password" [obligatorio]="editando() === 'nuevo'">
            <input id="u-password" class="input" type="password" formControlName="password" autocomplete="new-password" />
          </app-campo>
        </div>
        <div class="form-actions">
          <button type="button" class="btn" (click)="cancelar()">Cancelar</button>
          <button type="submit" class="btn btn--primary" [disabled]="enviando()">
            @if (enviando()) {
              <span class="spinner" aria-hidden="true"></span> Guardando…
            } @else {
              <app-icon name="save" /> Guardar
            }
          </button>
        </div>
      </form>
    }

    @if (cargando()) {
      <div class="table-card" aria-busy="true">
        @for (n of [1, 2, 3]; track n) {
          <div class="skeleton" style="height: 52px; margin: 12px"></div>
        }
      </div>
    } @else if (!filas().length) {
      <div class="table-card">
        <app-empty-state titulo="Sin resultados" [mensaje]="'Ningún usuario coincide con «' + q() + '».'">
          <button type="button" class="btn" (click)="q.set('')">Limpiar búsqueda</button>
        </app-empty-state>
      </div>
    } @else {
      <div class="table-card">
        <table class="data-table">
          <caption class="sr-only">Usuarios del sistema</caption>
          <thead>
            <tr>
              <th scope="col">Usuario</th>
              <th scope="col">Rol</th>
              <th scope="col">Oficina</th>
              <th scope="col">Estado</th>
              <th scope="col">Último acceso</th>
              <th scope="col"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of filas(); track u._id) {
              <tr [class.usr-inactivo]="!u.activo">
                <td class="cell-full">
                  <div class="cell-main">
                    <span class="avatar" aria-hidden="true">{{ iniciales(u.nombres) }}</span>
                    <div>
                      <strong>{{ u.nombres }} @if (u._id === yo()) {<span class="badge badge--accent">Usted</span>}</strong>
                      <small>{{ u.email }}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Rol"><span [class]="'badge usr-rol--' + u.rol">{{ etiquetaRol[u.rol] }}</span></td>
                <td data-label="Oficina">{{ u.oficina?.codigo ?? '—' }}</td>
                <td data-label="Estado">
                  <span class="badge" [class.badge--success]="u.activo" [class.badge--danger]="!u.activo">{{ u.activo ? 'Activo' : 'Inactivo' }}</span>
                </td>
                <td data-label="Último acceso" class="num">{{ u.ultimoAcceso ? (u.ultimoAcceso | date: 'd MMM y, HH:mm') : 'Nunca' }}</td>
                <td class="cell-actions">
                  <button type="button" class="icon-btn" (click)="editar(u)" [attr.aria-label]="'Editar a ' + u.nombres" title="Editar"><app-icon name="pencil" /></button>
                  <button
                    type="button"
                    class="icon-btn"
                    (click)="alternarActivo(u)"
                    [disabled]="u._id === yo()"
                    [attr.aria-label]="(u.activo ? 'Desactivar a ' : 'Activar a ') + u.nombres"
                    [title]="u._id === yo() ? 'No puede desactivar su propio usuario' : u.activo ? 'Desactivar' : 'Activar'"
                  >
                    <app-icon [name]="u.activo ? 'lock' : 'check-circle'" />
                  </button>
                  <button
                    type="button"
                    class="icon-btn icon-btn--danger"
                    (click)="eliminar(u)"
                    [disabled]="u._id === yo()"
                    [attr.aria-label]="'Eliminar a ' + u.nombres"
                    [title]="u._id === yo() ? 'No puede eliminar su propio usuario' : 'Eliminar'"
                  >
                    <app-icon name="trash" />
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .usr-form {
      margin-bottom: var(--s-5);
    }
    .avatar {
      font-size: 12px;
      font-weight: 700;
    }
    .usr-inactivo td {
      opacity: 0.62;
    }
    .usr-rol--admin {
      background: var(--c-warning-bg);
      color: var(--c-warning-text);
    }
    .usr-rol--agente {
      background: var(--c-info-bg);
      color: var(--c-info-text);
    }
    .usr-rol--arrendatario {
      background: var(--c-success-bg);
      color: var(--c-success-text);
    }
    strong .badge {
      margin-left: 6px;
      vertical-align: middle;
    }
  `,
})
export class UsuariosLista {
  private readonly api = inject(UsuariosApi);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly datos = inject(DatosService);

  protected readonly roles = ROLES;
  protected readonly etiquetaRol = ETIQUETA_ROL;
  protected readonly iniciales = iniciales;
  protected readonly ayudaClave = AYUDA_PASSWORD;

  protected readonly usuarios = signal<Usuario[]>([]);
  protected readonly cargando = signal(true);
  protected readonly q = signal('');
  /** null = sin formulario · 'nuevo' · id del usuario en edición. */
  protected readonly editando = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly general = signal<string | null>(null);
  protected readonly yo = computed(() => this.auth.usuario()?._id);

  protected readonly filas = computed(() => {
    const palabras = terminos(this.q());
    return this.usuarios().filter((u) => palabras.every((p) => normalizar(`${u.nombres} ${u.email} ${ETIQUETA_ROL[u.rol]}`).includes(p)));
  });

  protected readonly form = this.fb.group({
    nombres: ['', [V.requerido('Los nombres son obligatorios'), V.maxLongitud(120)]],
    email: ['', [V.requerido('El correo es obligatorio'), V.email()]],
    rol: ['agente' as Rol],
    oficinaId: [''],
    password: ['', [contrasenaFuerte()]],
  });

  constructor() {
    void this.recargar();
  }

  protected nuevo(): void {
    this.general.set(null);
    this.form.reset({ nombres: '', email: '', rol: 'agente', oficinaId: '', password: '' });
    this.form.controls.password.addValidators(V.requerido('La contraseña es obligatoria'));
    this.form.controls.password.updateValueAndValidity();
    this.editando.set('nuevo');
  }

  protected editar(u: Usuario): void {
    this.general.set(null);
    this.form.reset({ nombres: u.nombres, email: u.email, rol: u.rol, oficinaId: u.oficinaId ?? '', password: '' });
    this.form.controls.password.setValidators([contrasenaFuerte()]);
    this.form.controls.password.updateValueAndValidity();
    this.editando.set(u._id);
  }

  protected cancelar(): void {
    this.editando.set(null);
  }

  protected async guardar(): Promise<void> {
    this.form.markAllAsTouched();
    this.general.set(null);
    if (this.form.invalid || this.enviando()) return;
    const v = this.form.getRawValue();
    const datos: UsuarioDatos = {
      nombres: v.nombres.trim(),
      email: v.email.trim().toLowerCase(),
      rol: v.rol,
      oficinaId: v.rol === 'arrendatario' || !v.oficinaId ? null : v.oficinaId,
      ...(v.password ? { password: v.password } : {}),
    };
    const id = this.editando();
    this.enviando.set(true);
    try {
      if (id === 'nuevo') await firstValueFrom(this.api.crear(datos));
      else if (id) await firstValueFrom(this.api.actualizar(id, datos));
      this.toast.success(`Usuario ${datos.email} ${id === 'nuevo' ? 'creado' : 'actualizado'}.`);
      this.editando.set(null);
      await this.recargar();
      if (id === this.yo()) await this.auth.refrescarPerfil();
    } catch (e) {
      const { sueltos } = aplicarErroresServidor(this.form.controls, e);
      this.general.set(sueltos.length ? sueltos.join(' · ') : null);
    } finally {
      this.enviando.set(false);
    }
  }

  protected async alternarActivo(u: Usuario): Promise<void> {
    if (u.activo) {
      const ok = await this.confirm.preguntar({
        titulo: `¿Desactivar a ${u.nombres}?`,
        mensaje: 'No podrá iniciar sesión y su sesión actual dejará de ser válida. Puede reactivarlo cuando quiera.',
        confirmar: 'Desactivar',
        tono: 'danger',
      });
      if (!ok) return;
    }
    try {
      await firstValueFrom(this.api.actualizar(u._id, { activo: !u.activo }));
      this.toast.success(`${u.nombres}: usuario ${u.activo ? 'desactivado' : 'activado'}.`);
      await this.recargar();
    } catch {
      /* el interceptor ya mostró el motivo (p. ej. 409 último administrador) */
    }
  }

  protected async eliminar(u: Usuario): Promise<void> {
    const ok = await this.confirm.preguntar({
      titulo: `¿Eliminar a ${u.nombres}?`,
      mensaje: `Se borrará la cuenta ${u.email}. Esta acción no se puede deshacer.`,
      confirmar: 'Eliminar',
      tono: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.eliminar(u._id));
      this.toast.success(`Usuario ${u.email} eliminado.`);
      await this.recargar();
    } catch {
      /* motivo mostrado por el interceptor */
    }
  }

  private async recargar(): Promise<void> {
    this.cargando.set(true);
    try {
      this.usuarios.set(await firstValueFrom(this.api.listar()));
    } catch {
      this.usuarios.set([]);
    } finally {
      this.cargando.set(false);
    }
  }
}

