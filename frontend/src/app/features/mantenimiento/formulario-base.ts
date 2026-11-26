import { DestroyRef, Directive, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { AbstractControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import type { Entidad } from '../../core/models';
import { ToastService } from '../../core/services/toast.service';
import type { EntityStore } from '../../core/state/entity-store';
import { DatosService } from '../../core/state/datos.service';
import { aplicarErroresServidor, erroresDe, esperarValidacion, type DefCampo } from '../../shared/forms/form-utils';
import type { ConCambiosPendientes } from '../../shared/forms/salir-sin-guardar.guard';

/**
 * Lógica común de los formularios de mantenimiento (alta y edición):
 * - `id` llega por la ruta (`/:id/editar`, withComponentInputBinding); sin id → alta.
 * - En edición carga el registro desde el store (o muestra "no encontrado").
 * - Guardar: marca todo como touched, espera validadores asíncronos, muestra el
 *   resumen de errores si es inválido; si es válido envía (botón deshabilitado)
 *   y lleva los errores 400/409 del backend a cada campo.
 *
 * Las subclases crean `form` y llaman a `iniciar()` al final de su constructor.
 */
@Directive()
export abstract class FormularioBase<T extends Entidad, TDatos> implements ConCambiosPendientes {
  /** Parámetro de ruta. */
  readonly id = input<string>();

  protected readonly datos = inject(DatosService);
  protected readonly toast = inject(ToastService);
  protected readonly router = inject(Router);

  protected abstract readonly store: EntityStore<T, TDatos>;
  protected abstract readonly form: FormGroup;
  /** Segmento de la lista: 'propietarios', 'inmuebles'… */
  protected abstract readonly ruta: string;
  /** "propietario", "oficina"… (para mensajes). */
  protected abstract readonly entidad: string;

  /** Campos del resumen de errores (en orden visual). */
  protected abstract campos(): DefCampo[];
  /** Ruta de error del backend ("precio.venta") → control. */
  protected abstract controlesServidor(): Record<string, AbstractControl | undefined>;
  protected abstract aDatos(): TDatos;
  protected abstract cargarEnFormulario(item: T): void;
  protected abstract nombreDe(item: T): string;

  protected readonly enviando = signal(false);
  /** Se pone a true en el primer intento de guardar → aparece el resumen. */
  protected readonly mostrarResumen = signal(false);
  /** Avanza en cada intento fallido → el resumen recibe el foco. */
  protected readonly intento = signal(0);
  protected readonly generales = signal<string[]>([]);
  /** Avanza con cada evento del formulario (zoneless + OnPush). */
  protected readonly pulso = signal(0);

  protected readonly esEdicion = computed(() => !!this.id());
  protected readonly original = computed(() => {
    const id = this.id();
    return id ? this.store.buscar(id) : undefined;
  });
  protected readonly noEncontrado = computed(() => !!this.id() && this.store.cargado() && !this.original());
  protected readonly cargandoRegistro = computed(() => !!this.id() && !this.store.cargado());

  protected readonly errores = computed(() => {
    this.pulso();
    return erroresDe(this.campos());
  });

  private guardado = false;
  private cargadoId: string | null = null;

  /** Llamar al final del constructor de la subclase (contexto de inyección). */
  protected iniciar(): void {
    const sub = this.form.events.subscribe(() => this.pulso.update((n) => n + 1));
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());

    // Edición: vuelca el registro en el formulario una sola vez por id.
    effect(() => {
      const item = this.original();
      if (!item || this.cargadoId === item._id) return;
      this.cargadoId = item._id;
      untracked(() => {
        this.cargarEnFormulario(item);
        this.form.markAsPristine();
        this.form.markAsUntouched();
      });
    });

    // Los validadores de unicidad (cédula, código…) consultan la lista del store: si ésta llega
    // de la API después de que el usuario escribiera, se revalidan los campos ya editados.
    effect(() => {
      this.store.items();
      untracked(() => {
        for (const c of Object.values(this.form.controls)) if (c.dirty) c.updateValueAndValidity();
      });
    });
  }

  tieneCambiosSinGuardar(): boolean {
    return !this.guardado && this.form.dirty;
  }

  protected async guardar(evento?: Event): Promise<void> {
    evento?.preventDefault();
    if (this.enviando() || this.datos.soloLectura()) return;
    this.generales.set([]);
    this.form.markAllAsTouched();

    // Validadores asíncronos en curso (referencia única): se espera su resultado.
    this.enviando.set(this.form.pending);
    await esperarValidacion(this.form);
    this.enviando.set(false);

    if (this.form.invalid) {
      this.mostrarResumen.set(true);
      this.intento.update((n) => n + 1);
      return;
    }

    this.enviando.set(true);
    try {
      const datos = this.aDatos();
      const id = this.id();
      const r = id ? await this.store.actualizar(id, datos) : await this.store.crear(datos);
      this.guardado = true;
      this.toast.success(`Se ${id ? 'guardaron los cambios de' : 'registró'} ${this.nombreDe(r)}.`, id ? 'Cambios guardados' : 'Registro creado');
      await this.router.navigate(['/mantenimiento', this.ruta]);
    } catch (e) {
      const { sueltos } = aplicarErroresServidor(this.controlesServidor(), e);
      this.generales.set(sueltos);
      this.mostrarResumen.set(true);
      this.intento.update((n) => n + 1);
    } finally {
      this.enviando.set(false);
    }
  }
}
