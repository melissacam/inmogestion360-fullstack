import { Injectable, computed, inject } from '@angular/core';
import { ClientesStore, InmueblesStore, OficinasStore, PropietariosStore, VisitasStore } from './stores';

/**
 * Fachada que coordina todos los stores: carga inicial en paralelo,
 * estado global de conexión (modo solo lectura) y recarga manual.
 */
@Injectable({ providedIn: 'root' })
export class DatosService {
  readonly oficinas = inject(OficinasStore);
  readonly propietarios = inject(PropietariosStore);
  readonly clientes = inject(ClientesStore);
  readonly inmuebles = inject(InmueblesStore);
  readonly visitas = inject(VisitasStore);

  private readonly todos = [this.oficinas, this.propietarios, this.clientes, this.inmuebles, this.visitas] as const;

  readonly cargando = computed(() => this.todos.some((s) => s.cargando()));
  readonly listo = computed(() => this.todos.every((s) => s.cargado()));
  /** Algún store sirve datos de la caché local → la app entera pasa a solo lectura. */
  readonly soloLectura = computed(() => this.todos.some((s) => s.soloLectura()));
  readonly copiaDel = computed(() => {
    const fechas = this.todos.filter((s) => s.soloLectura()).map((s) => s.sincronizadoEn() ?? '');
    return fechas.sort()[0] || null;
  });

  async cargarTodo(forzar = false): Promise<void> {
    await Promise.allSettled(this.todos.map((s) => s.cargar(forzar)));
  }
}
