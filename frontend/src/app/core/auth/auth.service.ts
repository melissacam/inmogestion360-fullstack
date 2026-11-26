import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { API_BASE } from '../api/crud-api';
import { SIN_TOAST } from '../interceptors/http-context';
import type { ApiRespuesta } from '../models';
import { ToastService } from '../services/toast.service';
import { PERSONAL, type Perfil, type Rol, type Sesion } from './sesion';

/** Clave en sessionStorage (no en localStorage: la sesión muere al cerrar la pestaña). */
const CLAVE = 'ig360:sesion';
export const URL_LOGIN = `${API_BASE}/auth/login`;

/**
 * Sesión del usuario.
 *
 * - El token vive en MEMORIA (signal) y se copia en `sessionStorage` sólo para sobrevivir a una recarga (F5)
 *   de la misma pestaña. No se usa localStorage: no queda en el equipo al cerrar la pestaña ni se comparte entre pestañas.
 * - El backend es quien autoriza: el rol del front sólo decide qué menú y qué rutas se muestran.
 * - Al expirar el JWT se cierra la sesión automáticamente.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly _sesion = signal<Sesion | null>(this.restaurar());
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  readonly sesion = this._sesion.asReadonly();
  readonly usuario = computed(() => this._sesion()?.usuario ?? null);
  readonly token = computed(() => this._sesion()?.accessToken ?? null);
  readonly autenticado = computed(() => this._sesion() !== null);
  readonly rol = computed<Rol | null>(() => this.usuario()?.rol ?? null);
  readonly esPersonal = computed(() => PERSONAL.includes(this.rol() as Rol));
  readonly esAdmin = computed(() => this.rol() === 'admin');

  constructor() {
    this.programarExpiracion();
  }

  tieneRol(roles: readonly Rol[]): boolean {
    const r = this.rol();
    return r !== null && roles.includes(r);
  }

  /** Página de inicio según el rol: personal → dashboard; arrendatario → su cuenta; anónimo → catálogo. */
  inicio(): string {
    if (this.esPersonal()) return '/dashboard';
    if (this.rol() === 'arrendatario') return '/mi-cuenta';
    return '/catalogo';
  }

  /** POST /auth/login. Los errores (401 genérico, 429, 400) los muestra el propio formulario. */
  async login(email: string, password: string): Promise<Perfil> {
    const sesion = await firstValueFrom(
      this.http
        .post<ApiRespuesta<Sesion>>(URL_LOGIN, { email, password }, { context: new HttpContext().set(SIN_TOAST, true) })
        .pipe(map((r) => r.data)),
    );
    this.establecer(sesion);
    return sesion.usuario;
  }

  /** Vuelve a pedir el perfil (GET /auth/me) tras cambios hechos por un admin. */
  async refrescarPerfil(): Promise<void> {
    const perfil = await firstValueFrom(this.http.get<ApiRespuesta<Perfil>>(`${API_BASE}/auth/me`).pipe(map((r) => r.data)));
    const s = this._sesion();
    if (s) this.establecer({ ...s, usuario: perfil });
  }

  cambiarPassword(actual: string, nueva: string): Promise<unknown> {
    return firstValueFrom(
      this.http.patch(`${API_BASE}/auth/password`, { actual, nueva }, { context: new HttpContext().set(SIN_TOAST, true) }),
    );
  }

  /** Cierre voluntario. */
  cerrarSesion(): void {
    this.limpiar();
    this.toast.info('Sesión cerrada correctamente.');
    void this.router.navigateByUrl('/login');
  }

  /**
   * La API respondió 401 (token caducado o usuario desactivado) o el JWT expiró:
   * se limpia la sesión y se lleva al login conservando la URL para volver después.
   */
  expirar(urlRetorno = this.urlActual()): void {
    // Varias peticiones pueden recibir el 401 a la vez: sólo la primera cierra la sesión y redirige.
    if (!this.autenticado()) return;
    this.limpiar();
    this.toast.warning('Su sesión expiró o ya no es válida. Inicie sesión de nuevo.', 'Sesión finalizada');
    const retorno = urlRetorno.startsWith('/login') ? undefined : urlRetorno;
    void this.router.navigate(['/login'], { queryParams: retorno && retorno !== '/' ? { returnUrl: retorno } : {} });
  }

  // ── Interno ──

  /** URL a la que volver: si hay una navegación en curso (p. ej. la carga inicial), su destino; si no, la actual. */
  private urlActual(): string {
    const nav = this.router.currentNavigation();
    return nav ? this.router.serializeUrl(nav.finalUrl ?? nav.extractedUrl) : this.router.url;
  }

  private establecer(sesion: Sesion): void {
    this._sesion.set(sesion);
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
    } catch {
      /* almacenamiento bloqueado: la sesión vive sólo en memoria */
    }
    this.programarExpiracion();
  }

  private limpiar(): void {
    this._sesion.set(null);
    if (this.temporizador) clearTimeout(this.temporizador);
    try {
      sessionStorage.removeItem(CLAVE);
    } catch {
      /* nada que borrar */
    }
  }

  private restaurar(): Sesion | null {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Sesion | null;
      if (s?.accessToken && s.usuario && new Date(s.expiraEn).getTime() > Date.now()) return s;
      sessionStorage.removeItem(CLAVE);
    } catch {
      /* JSON corrupto o sin almacenamiento */
    }
    return null;
  }

  private programarExpiracion(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    const s = this._sesion();
    if (!s) return;
    // setTimeout admite hasta ~24,8 días; el JWT dura horas.
    const ms = Math.min(new Date(s.expiraEn).getTime() - Date.now(), 2 ** 31 - 1);
    this.temporizador = setTimeout(() => this.expirar(), Math.max(ms, 0));
  }
}
