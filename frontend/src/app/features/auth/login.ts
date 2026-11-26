import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/models';
import { Campo } from '../../shared/forms/campo';
import { V } from '../../shared/forms/validadores';
import { Brand } from '../../shared/layout/brand';
import { Icon } from '../../shared/ui/icon/icon';

/** Sólo rutas internas (evita redirecciones abiertas a otros dominios: `//sitio`, `https://…`). */
const esRutaInterna = (url: string | undefined): url is string => !!url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/login');

/**
 * Inicio de sesión (Fase B). Validación en el cliente (correo y contraseña obligatorios, formato de correo)
 * y, sobre todo, el mensaje del servidor: 401 genérico «Credenciales inválidas», 429 por exceso de intentos.
 * Tras entrar vuelve a `returnUrl` (la página que pidió el login) o al inicio de su rol.
 */
@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Campo, Brand, Icon],
  template: `
    <div class="page login">
      <section class="login__card glass-strong" aria-labelledby="login-titulo">
        <div class="login__brand"><app-brand /></div>
        <div class="login__icono" aria-hidden="true"><app-icon name="lock" /></div>
        <h1 id="login-titulo">Iniciar sesión</h1>
        <p class="muted login__sub">Acceso para el personal de la inmobiliaria y los arrendatarios.</p>

        @if (returnUrl() && !error()) {
          <p class="callout login__aviso" role="status"><app-icon name="info" /> Inicie sesión para continuar a la sección solicitada.</p>
        }
        @if (error(); as e) {
          <div class="callout callout--danger login__aviso" role="alert" #alerta tabindex="-1">
            <app-icon name="alert-circle" />
            <div>
              <strong>{{ e.titulo }}</strong>
              <p>{{ e.mensaje }}</p>
            </div>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="entrar()" novalidate [attr.aria-busy]="enviando()">
          <app-campo para="login-email" etiqueta="Correo electrónico" [control]="form.controls.email" obligatorio>
            <div class="login__input">
              <app-icon name="mail" />
              <input id="login-email" class="input" type="email" formControlName="email" autocomplete="username" inputmode="email" placeholder="nombre@inmogestion360.ec" />
            </div>
          </app-campo>
          <app-campo para="login-password" etiqueta="Contraseña" [control]="form.controls.password" obligatorio>
            <div class="login__input">
              <app-icon name="lock" />
              <input id="login-password" class="input" [type]="verClave() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" />
              <button
                type="button"
                class="icon-btn login__ver"
                (click)="verClave.set(!verClave())"
                [attr.aria-label]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                [attr.aria-pressed]="verClave()"
              >
                <app-icon [name]="verClave() ? 'eye-off' : 'eye'" />
              </button>
            </div>
          </app-campo>
          <button type="submit" class="btn btn--primary login__entrar" [disabled]="enviando()">
            @if (enviando()) {
              <span class="spinner" aria-hidden="true"></span> Verificando…
            } @else {
              <app-icon name="log-in" /> Entrar
            }
          </button>
        </form>

        <p class="login__pie">
          <a class="link" routerLink="/catalogo"><app-icon name="home" /> Ver el catálogo sin iniciar sesión</a>
        </p>
      </section>
    </div>
  `,
  styles: `
    .login {
      display: grid;
      place-items: center;
      min-height: calc(100dvh - 160px);
    }
    .login__card {
      width: min(440px, 100%);
      padding: var(--s-8) var(--s-8) var(--s-6);
      @media (max-width: 480px) {
        padding: var(--s-6) var(--s-5) var(--s-5);
      }
    }
    .login__brand {
      display: flex;
      justify-content: center;
      margin-bottom: var(--s-5);
    }
    .login__icono {
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      margin: 0 auto var(--s-3);
      border-radius: 16px;
      background: var(--c-accent-soft);
      color: var(--c-accent-strong);
      app-icon {
        width: 24px;
        height: 24px;
      }
    }
    h1 {
      font-size: var(--fs-2xl);
      text-align: center;
    }
    .login__sub {
      margin: var(--s-2) 0 var(--s-5);
      text-align: center;
      font-size: var(--fs-sm);
    }
    .login__aviso {
      margin-bottom: var(--s-4);
      p {
        margin-top: 2px;
      }
    }
    form {
      display: grid;
      gap: var(--s-2);
    }
    .login__input {
      position: relative;
      > app-icon {
        position: absolute;
        left: 13px;
        top: 50%;
        translate: 0 -50%;
        width: 17px;
        height: 17px;
        color: var(--c-text-3);
        pointer-events: none;
      }
      .input {
        padding-left: 40px;
      }
      .input[type='password'],
      .input[type='text'] {
        padding-right: 46px;
      }
    }
    .login__ver {
      position: absolute;
      right: 4px;
      top: 50%;
      translate: 0 -50%;
    }
    .login__entrar {
      width: 100%;
      min-height: 46px;
      margin-top: var(--s-2);
    }
    .login__pie {
      margin-top: var(--s-5);
      text-align: center;
      font-size: var(--fs-sm);
      a {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      app-icon {
        width: 16px;
        height: 16px;
      }
    }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Query param `?returnUrl=` (lo pone la guarda o el interceptor ante un 401). */
  readonly returnUrl = input<string>();

  protected readonly enviando = signal(false);
  protected readonly verClave = signal(false);
  protected readonly error = signal<{ titulo: string; mensaje: string } | null>(null);
  private readonly alerta = viewChild<ElementRef<HTMLElement>>('alerta');

  protected readonly form = this.fb.group({
    email: ['', [V.requerido('El correo electrónico es obligatorio'), V.email()]],
    password: ['', [V.requerido('La contraseña es obligatoria')]],
  });

  protected async entrar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.login(email.trim().toLowerCase(), password);
      const destino = this.returnUrl();
      await this.router.navigateByUrl(esRutaInterna(destino) ? destino : this.auth.inicio());
    } catch (e) {
      this.error.set(this.describir(e));
      this.form.controls.password.reset();
      setTimeout(() => this.alerta()?.nativeElement.focus());
    } finally {
      this.enviando.set(false);
    }
  }

  private describir(e: unknown): { titulo: string; mensaje: string } {
    if (!(e instanceof ApiError)) return { titulo: 'No se pudo iniciar sesión', mensaje: 'Error inesperado. Inténtelo de nuevo.' };
    if (e.status === 401) return { titulo: 'No se pudo iniciar sesión', mensaje: e.message };
    if (e.status === 429) return { titulo: 'Demasiados intentos', mensaje: e.message };
    if (e.sinConexion) return { titulo: 'Sin conexión', mensaje: e.message };
    const campos = Object.values(e.erroresPorCampo);
    return { titulo: 'Datos no válidos', mensaje: campos.length ? campos.join(' · ') : e.message };
  }
}
