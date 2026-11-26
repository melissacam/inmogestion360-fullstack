import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, type ValidatorFn } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { ETIQUETA_ROL, iniciales } from '../../core/auth/sesion';
import { ToastService } from '../../core/services/toast.service';
import { Campo } from '../../shared/forms/campo';
import { AYUDA_PASSWORD, contrasenaFuerte } from '../../shared/forms/contrasena';
import { aplicarErroresServidor } from '../../shared/forms/form-utils';
import { V } from '../../shared/forms/validadores';
import { Icon } from '../../shared/ui/icon/icon';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { HistorialArrendatario } from '../backoffice/arrendatarios';
import { BoApi } from '../backoffice/comun';

const coincide: ValidatorFn = (g) => {
  const nueva = g.get('nueva');
  const confirmar = g.get('confirmar');
  if (!nueva || !confirmar || !confirmar.value) return null;
  const errores = { ...(confirmar.errors ?? {}) };
  delete errores['distinta'];
  if (nueva.value !== confirmar.value) errores['distinta'] = 'Las contraseñas no coinciden';
  confirmar.setErrors(Object.keys(errores).length ? errores : null, { emitEvent: false });
  return null;
};

/** Perfil del usuario autenticado y cambio de contraseña (todos los roles). Para el arrendatario, además, el portal con sus contratos, pagos y garantía. */
@Component({
  selector: 'app-mi-cuenta',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, Campo, Icon, PageHeader, HistorialArrendatario],
  template: `
    <div class="page">
      <app-page-header eyebrow="Sesión" titulo="Mi cuenta" subtitulo="Sus datos de acceso y la contraseña con la que inicia sesión." />
      @if (auth.usuario(); as u) {
        <div class="cuenta">
          <section class="card cuenta__perfil" aria-labelledby="perfil-t">
            <span class="cuenta__avatar" aria-hidden="true">{{ iniciales(u.nombres) }}</span>
            <h2 id="perfil-t">{{ u.nombres }}</h2>
            <p class="muted">{{ u.email }}</p>
            <span class="badge cuenta__rol" [attr.data-rol]="u.rol"><app-icon name="shield" /> {{ etiquetaRol[u.rol] }}</span>
            <dl class="cuenta__datos">
              @if (u.oficina; as o) {
                <div>
                  <dt>Oficina</dt>
                  <dd>{{ o.nombre }} <span class="muted num">· {{ o.codigo }}</span></dd>
                </div>
              }
              @if (u.rol === 'arrendatario') {
                <div>
                  <dt>Ficha de arrendatario</dt>
                  <dd>{{ u.arrendatarioId ? 'Vinculada' : 'Pendiente de vincular por la inmobiliaria' }}</dd>
                </div>
              }
              <div>
                <dt>Último acceso</dt>
                <dd>{{ u.ultimoAcceso ? (u.ultimoAcceso | date: 'd MMM y, HH:mm') : '—' }}</dd>
              </div>
              <div>
                <dt>La sesión expira</dt>
                <dd>{{ auth.sesion()!.expiraEn | date: 'd MMM y, HH:mm' }}</dd>
              </div>
            </dl>
            <button type="button" class="btn" (click)="auth.cerrarSesion()"><app-icon name="log-out" /> Cerrar sesión</button>
          </section>

          <form class="form-card cuenta__clave" [formGroup]="form" (ngSubmit)="cambiar()" novalidate aria-labelledby="clave-t" [attr.aria-busy]="enviando()">
            <div class="form-card__head">
              <div class="form-card__icon"><app-icon name="key" /></div>
              <div>
                <h3 id="clave-t">Cambiar contraseña</h3>
                <p>{{ ayuda }}</p>
              </div>
            </div>
            @if (general(); as g) {
              <p class="callout callout--danger" role="alert"><app-icon name="alert-circle" /> {{ g }}</p>
            }
            <div class="form-grid">
              <app-campo para="c-actual" etiqueta="Contraseña actual" [control]="form.controls.actual" obligatorio ancho="completo">
                <input id="c-actual" class="input" type="password" formControlName="actual" autocomplete="current-password" />
              </app-campo>
              <app-campo para="c-nueva" etiqueta="Nueva contraseña" [control]="form.controls.nueva" obligatorio>
                <input id="c-nueva" class="input" type="password" formControlName="nueva" autocomplete="new-password" />
              </app-campo>
              <app-campo para="c-confirmar" etiqueta="Repita la nueva contraseña" [control]="form.controls.confirmar" obligatorio>
                <input id="c-confirmar" class="input" type="password" formControlName="confirmar" autocomplete="new-password" />
              </app-campo>
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn--primary" [disabled]="enviando()">
                @if (enviando()) {
                  <span class="spinner" aria-hidden="true"></span> Guardando…
                } @else {
                  <app-icon name="save" /> Cambiar contraseña
                }
              </button>
            </div>
          </form>
        </div>
        @if (u.rol === 'arrendatario' && u.arrendatarioId) {
          <section class="card cuenta__portal" aria-labelledby="portal-t">
            <h2 id="portal-t">Mis contratos, pagos y garantía</h2>
            <bo-historial [datos]="historial()" />
          </section>
        }
      }
    </div>
  `,
  styles: `
    .cuenta__portal {
      margin-top: var(--s-6);
    }
    .cuenta {
      display: grid;
      grid-template-columns: minmax(260px, 340px) 1fr;
      gap: var(--s-6);
      align-items: start;
      @media (max-width: 860px) {
        grid-template-columns: 1fr;
      }
    }
    .cuenta__perfil {
      display: grid;
      justify-items: center;
      gap: var(--s-2);
      text-align: center;
      h2 {
        font-size: var(--fs-xl);
        margin-top: var(--s-2);
      }
      .btn {
        margin-top: var(--s-4);
      }
    }
    .cuenta__avatar {
      display: grid;
      place-items: center;
      width: 72px;
      height: 72px;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--c-accent), var(--c-lavender));
      color: var(--c-on-accent);
      font-size: 24px;
      font-weight: 700;
    }
    .cuenta__rol {
      gap: 6px;
      app-icon {
        width: 14px;
        height: 14px;
      }
      &[data-rol='admin'] {
        background: var(--c-warning-bg);
        color: var(--c-warning-text);
      }
      &[data-rol='agente'] {
        background: var(--c-info-bg);
        color: var(--c-info-text);
      }
      &[data-rol='arrendatario'] {
        background: var(--c-success-bg);
        color: var(--c-success-text);
      }
    }
    .cuenta__datos {
      width: 100%;
      margin-top: var(--s-4);
      text-align: left;
      div {
        display: flex;
        justify-content: space-between;
        gap: var(--s-3);
        padding: var(--s-2) 0;
        border-top: 1px solid var(--c-border);
        font-size: var(--fs-sm);
      }
      dt {
        color: var(--c-text-2);
      }
      dd {
        margin: 0;
        text-align: right;
        font-weight: 560;
      }
    }
  `,
})
export class MiCuenta {
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly etiquetaRol = ETIQUETA_ROL;
  protected readonly iniciales = iniciales;
  protected readonly ayuda = AYUDA_PASSWORD;
  protected readonly enviando = signal(false);
  protected readonly general = signal<string | null>(null);

  protected readonly form = this.fb.group(
    {
      actual: ['', [V.requerido('Escriba su contraseña actual')]],
      nueva: ['', [V.requerido('Escriba la nueva contraseña'), contrasenaFuerte('La nueva contraseña')]],
      confirmar: ['', [V.requerido('Repita la nueva contraseña')]],
    },
    { validators: coincide },
  );

  /** Portal del arrendatario: sólo sus datos (el servidor filtra por el arrendatarioId del token). */
  protected readonly historial = signal<unknown>(null);

  constructor() {
    if (this.auth.usuario()?.rol === 'arrendatario' && this.auth.usuario()?.arrendatarioId) {
      void inject(BoApi).get('arrendatarios/mi-historial').then((h) => this.historial.set(h), () => this.historial.set(null));
    }
    // Perfil fresco (oficina, último acceso) al abrir la página.
    void this.auth.refrescarPerfil().catch(() => undefined);
  }

  protected async cambiar(): Promise<void> {
    this.form.markAllAsTouched();
    this.general.set(null);
    if (this.form.invalid || this.enviando()) return;
    this.enviando.set(true);
    const { actual, nueva } = this.form.getRawValue();
    try {
      await this.auth.cambiarPassword(actual, nueva);
      this.form.reset();
      this.toast.success('Su contraseña se cambió correctamente. Úsela en su próximo inicio de sesión.', 'Contraseña actualizada');
    } catch (e) {
      const { sueltos } = aplicarErroresServidor(this.form.controls, e);
      this.general.set(sueltos.length ? sueltos.join(' · ') : null);
    } finally {
      this.enviando.set(false);
    }
  }
}
