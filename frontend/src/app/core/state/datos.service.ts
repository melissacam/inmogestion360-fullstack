import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { ClientesStore, InmueblesStore, OficinasStore, PropietariosStore, VisitasStore } from './stores';

/**
 * Fachada que coordina todos los stores: carga inicial en paralelo,
 * estado global de conexión (modo solo lectura) y recarga manual.
 *
 * Fase B: cada rol carga sólo lo que puede ver. El personal (admin/agente) carga todo; un visitante
 * anónimo o un arrendatario, sólo el catálogo público (inmuebles sin propietario + oficinas).
 */
@Injectable({ providedIn: 'root' })
export class DatosService {
  readonly oficinas = inject(OficinasStore);
  readonly propietarios = inject(PropietariosStore);
  readonly clientes = inject(ClientesStore);
  readonly inmuebles = inject(InmueblesStore);
  readonly visitas = inject(VisitasStore);

  private readonly auth = inject(AuthService);
  private readonly todos = [this.oficinas, this.propietarios, this.clientes, this.inmuebles, this.visitas] as const;
  private readonly publicos = [this.oficinas, this.inmuebles] as const;
  /** Stores que corresponden al rol actual. */
  private readonly activos = computed(() => (this.auth.esPersonal() ? this.todos : this.publicos));

  readonly cargando = computed(() => this.activos().some((s) => s.cargando()));
  readonly listo = computed(() => this.activos().every((s) => s.cargado()));
  /** Algún store no pudo cargar por falta de conexión → aviso global y escritura bloqueada. */
  readonly soloLectura = computed(() => this.activos().some((s) => s.soloLectura()));

  async cargarTodo(forzar = false): Promise<void> {
    await Promise.allSettled(this.activos().map((s) => s.cargar(forzar)));
  }

  /** Cambio de usuario (login/logout): se descartan los datos del anterior y se carga lo del nuevo rol. */
  async reiniciar(): Promise<void> {
    for (const s of this.todos) s.vaciar();
    await this.cargarTodo(true);
  }
}
