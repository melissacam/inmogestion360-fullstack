import { HttpClient, HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../../core/api/crud-api';
import { SIN_TOAST } from '../../core/interceptors/http-context';
import { Avisos, BoApi, type Fila } from './comun';

/** Mismas reglas que el servidor: JPG, PNG o WEBP de hasta 5 MB. */
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_MB = 5;

export function validarImagen(archivo: File): string | null {
  if (!TIPOS_IMAGEN.includes(archivo.type)) return `"${archivo.name}": formato no permitido (sólo JPG, PNG o WEBP)`;
  if (archivo.size > MAX_MB * 1024 * 1024) return `"${archivo.name}" pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB (máximo ${MAX_MB} MB)`;
  return null;
}

@Component({
  selector: 'bo-imagenes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormFieldModule, MatSelectModule, MatButtonModule, MatCardModule, MatProgressBarModule],
  template: `
    <div class="bo-cabecera"><h1>Imágenes de inmuebles</h1></div>
    <div class="bo-filtros">
      <mat-form-field class="bo-select-ancho"><mat-label>Inmueble</mat-label>
        <mat-select [ngModel]="inmuebleId()" (ngModelChange)="elegir($event)">
          @for (i of inmuebles(); track i['_id']) {<mat-option [value]="i['_id']">{{ i['referencia'] }} · {{ i['ciudad'] }} · {{ i['tipo'] }}</mat-option>}
        </mat-select></mat-form-field>
      @if (inmuebleId()) {
        <input #archivo type="file" accept="image/jpeg,image/png,image/webp" hidden (change)="subir(archivo)" />
        <button mat-flat-button (click)="archivo.click()" [disabled]="subiendo()">Subir imagen</button>
        <span class="muted">JPG, PNG o WEBP · máx. {{ max }} MB</span>
      }
    </div>
    @if (error()) { <div class="bo-alerta" role="alert">{{ error() }}</div> }
    @if (subiendo()) { <mat-progress-bar mode="indeterminate" /> }
    <div class="bo-galeria">
      @for (img of imagenes(); track img['_id']) {
        <mat-card>
          <img mat-card-image [src]="img['url']" [alt]="img['nombreOriginal']" />
          <mat-card-content>
            {{ img['nombreOriginal'] }} · {{ (img['tamano'] / 1024).toFixed(0) }} KB
            @if (img['principal']) { <strong class="bo-principal">Principal</strong> }
          </mat-card-content>
          <mat-card-actions>
            @if (!img['principal']) { <button mat-button (click)="principal(img)">Marcar principal</button> }
            <button mat-button class="bo-peligro-texto" (click)="eliminar(img)">Eliminar</button>
          </mat-card-actions>
        </mat-card>
      } @empty {
        @if (inmuebleId()) { <p>Este inmueble no tiene imágenes subidas.</p> } @else { <p>Elija un inmueble.</p> }
      }
    </div>
  `,
})
export class ImagenesPage {
  private readonly api = inject(BoApi);
  private readonly http = inject(HttpClient);
  private readonly avisos = inject(Avisos);
  readonly max = MAX_MB;
  readonly inmuebles = signal<Fila[]>([]);
  readonly inmuebleId = signal<string | null>(null);
  readonly imagenes = signal<Fila[]>([]);
  readonly subiendo = signal(false);
  readonly error = signal('');

  constructor() {
    void this.api.opciones('inmuebles').then((x) => this.inmuebles.set(x));
  }

  private get ruta() {
    return `inmuebles/${this.inmuebleId()}/imagenes`;
  }

  async elegir(id: string): Promise<void> {
    this.inmuebleId.set(id);
    this.error.set('');
    await this.cargar();
  }

  private async cargar(): Promise<void> {
    this.imagenes.set(await this.api.get<Fila[]>(this.ruta));
  }

  async subir(input: HTMLInputElement): Promise<void> {
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    const problema = validarImagen(archivo);
    this.error.set(problema ?? '');
    if (problema) return;
    const datos = new FormData();
    datos.append('archivo', archivo);
    this.subiendo.set(true);
    try {
      await firstValueFrom(this.http.post(`${API_BASE}/${this.ruta}`, datos, { context: new HttpContext().set(SIN_TOAST, true) }));
      this.avisos.ok('Imagen subida');
      await this.cargar();
    } catch (e) {
      this.avisos.error(e);
    } finally {
      this.subiendo.set(false);
    }
  }

  async principal(img: Fila): Promise<void> {
    try {
      await this.api.enviar('PATCH', `${this.ruta}/${img['_id']}/principal`);
      this.avisos.ok('Imagen principal actualizada');
      await this.cargar();
    } catch (e) {
      this.avisos.error(e);
    }
  }

  async eliminar(img: Fila): Promise<void> {
    if (!(await this.avisos.confirmar('Eliminar imagen', `¿Eliminar "${img['nombreOriginal']}"?`, 'Eliminar'))) return;
    try {
      await this.api.enviar('DELETE', `${this.ruta}/${img['_id']}`);
      this.avisos.ok('Imagen eliminada');
      await this.cargar();
    } catch (e) {
      this.avisos.error(e);
    }
  }
}
