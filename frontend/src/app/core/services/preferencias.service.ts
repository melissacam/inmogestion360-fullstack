import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';

export type Tema = 'system' | 'light' | 'dark';
export type VistaCatalogo = 'tarjetas' | 'tabla';

export interface PreferenciasUI {
  tema: Tema;
  vistaCatalogo: VistaCatalogo;
  tamanoPagina: 6 | 12 | 24;
}

const POR_DEFECTO: PreferenciasUI = { tema: 'system', vistaCatalogo: 'tarjetas', tamanoPagina: 12 };

/** Preferencias de UI persistidas en localStorage (tema, vista del catálogo, tamaño de página). */
@Injectable({ providedIn: 'root' })
export class PreferenciasService {
  private readonly storage = inject(StorageService);
  private readonly document = inject(DOCUMENT);

  private readonly _prefs = signal<PreferenciasUI>({ ...POR_DEFECTO, ...this.storage.leer<Partial<PreferenciasUI>>('preferencias', {}) });
  readonly prefs = this._prefs.asReadonly();
  readonly tema = computed(() => this._prefs().tema);

  constructor() {
    // Persistencia y aplicación del tema al <html data-theme>
    effect(() => {
      const prefs = this._prefs();
      this.storage.guardar('preferencias', prefs);
      const html = this.document.documentElement;
      if (prefs.tema === 'system') html.removeAttribute('data-theme');
      else html.setAttribute('data-theme', prefs.tema);
    });
  }

  actualizar(cambios: Partial<PreferenciasUI>): void {
    this._prefs.update((p) => ({ ...p, ...cambios }));
  }

  /** Ciclo sistema → claro → oscuro. */
  alternarTema(): void {
    const siguiente: Record<Tema, Tema> = { system: 'light', light: 'dark', dark: 'system' };
    this.actualizar({ tema: siguiente[this.tema()] });
  }
}
