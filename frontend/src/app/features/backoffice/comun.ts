import { HttpClient, HttpContext } from '@angular/common/http';
import { Component, Injectable, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom, map, type Observable } from 'rxjs';
import { aParams, API_BASE } from '../../core/api/crud-api';
import { SIN_TOAST } from '../../core/interceptors/http-context';
import { ApiError, type ApiRespuesta, type Pagina } from '../../core/models';

/** Fila genérica del Back Office (los datos vienen poblados del servidor). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Fila = Record<string, any>;

export interface ConsultaServidor {
  page: number;
  limit: number;
  sort?: string;
  [filtro: string]: unknown;
}

/**
 * Cliente HTTP del Back Office. Las peticiones van con SIN_TOAST: los errores los muestra
 * el propio Back Office con un snackbar de Material (y en los formularios, bajo cada campo).
 */
@Injectable({ providedIn: 'root' })
export class BoApi {
  private readonly http = inject(HttpClient);
  private readonly ctx = () => new HttpContext().set(SIN_TOAST, true);

  pagina(recurso: string, consulta: object): Observable<Pagina<Fila>> {
    return this.http
      .get<ApiRespuesta<Fila[]>>(`${API_BASE}/${recurso}`, { params: aParams(consulta), context: this.ctx() })
      .pipe(map((r) => ({ data: r.data, meta: r.meta ?? { page: 1, limit: r.data.length, total: r.data.length, totalPages: 1 } })));
  }

  /** Todas las filas (hasta 100) para selects de formularios. */
  async opciones(recurso: string, filtros: object = {}): Promise<Fila[]> {
    return (await firstValueFrom(this.pagina(recurso, { page: 1, limit: 100, ...filtros }))).data;
  }

  get<T = Fila>(ruta: string, params: object = {}): Promise<T> {
    return firstValueFrom(this.http.get<ApiRespuesta<T>>(`${API_BASE}/${ruta}`, { params: aParams(params), context: this.ctx() }).pipe(map((r) => r.data)));
  }

  enviar<T = Fila>(metodo: 'POST' | 'PUT' | 'PATCH' | 'DELETE', ruta: string, cuerpo?: unknown): Promise<T> {
    return firstValueFrom(
      this.http.request<ApiRespuesta<T>>(metodo, `${API_BASE}/${ruta}`, { body: cuerpo, context: this.ctx() }).pipe(map((r) => r.data)),
    );
  }

  /** Descarga binaria (reportes Excel). */
  async descargar(ruta: string, params: object, nombre: string): Promise<void> {
    const blob = await firstValueFrom(this.http.get(`${API_BASE}/${ruta}`, { params: aParams(params), responseType: 'blob', context: this.ctx() }));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  }
}

/** Mensajes (snackbar) y confirmaciones (diálogo) del Back Office. */
@Injectable({ providedIn: 'root' })
export class Avisos {
  private readonly snack = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  ok(mensaje: string): void {
    this.snack.open(mensaje, 'Cerrar', { duration: 3500, panelClass: 'snack-ok' });
  }

  aviso(mensaje: string): void {
    this.snack.open(mensaje, 'Cerrar', { duration: 5000, panelClass: 'snack-error' });
  }

  error(e: unknown): void {
    const err = e instanceof ApiError ? e : null;
    const campos = err ? Object.values(err.erroresPorCampo) : [];
    const texto = err ? `${err.message}${campos.length ? ': ' + campos.slice(0, 2).join(' · ') : ''}` : 'Error inesperado';
    this.snack.open(texto, 'Cerrar', { duration: 7000, panelClass: 'snack-error' });
  }

  confirmar(titulo: string, mensaje: string, accion = 'Confirmar'): Promise<boolean> {
    return firstValueFrom(this.dialog.open(DialogoConfirmar, { data: { titulo, mensaje, accion }, width: '420px' }).afterClosed()).then((r) => r === true);
  }
}

@Component({
  selector: 'bo-confirmar',
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>{{ d.titulo }}</h2>
    <mat-dialog-content><p>{{ d.mensaje }}</p></mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="false">Volver</button>
      <button mat-flat-button class="bo-peligro" [mat-dialog-close]="true">{{ d.accion }}</button>
    </mat-dialog-actions>
  `,
})
export class DialogoConfirmar {
  readonly d = inject<{ titulo: string; mensaje: string; accion: string }>(MAT_DIALOG_DATA);
}

/** Date local ↔ 'YYYY-MM-DD' (las fechas de negocio no tienen huso). */
export const aFecha = (d: Date | string | null | undefined): string => {
  if (!d) return '';
  if (typeof d === 'string') return d.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const deFecha = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const nombreCompleto = (p: Fila | null | undefined) => (p ? `${p['nombres'] ?? ''} ${p['apellidos'] ?? ''}`.trim() : '—');

/** Aplica los errores 400 por campo del servidor a los controles del formulario. */
export function erroresServidor(e: unknown, form: { get(c: string): { setErrors(e: object): void } | null }): void {
  if (!(e instanceof ApiError)) return;
  for (const [campo, mensaje] of Object.entries(e.erroresPorCampo)) form.get(campo)?.setErrors({ servidor: mensaje });
}
