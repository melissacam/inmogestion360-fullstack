import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, type ValidatorFn } from '@angular/forms';
import { EMPTY, Subject, catchError, debounceTime, map, merge, of, startWith, switchMap } from 'rxjs';
import type { ConsultaFranjas } from '../../core/api/recursos.api';
import {
  ApiError,
  ETIQUETA_ESTADO,
  ETIQUETA_ESTADO_VISITA,
  ETIQUETA_TIPO,
  TONO_ESTADO,
  TONO_ESTADO_VISITA,
  type DisponibilidadDia,
  type MotivoAgenda,
} from '../../core/models';
import { RelojService } from '../../core/services/reloj.service';
import { ToastService } from '../../core/services/toast.service';
import { AgendaService, type VisitaVista } from '../../core/state/agenda.service';
import { DatosService } from '../../core/state/datos.service';
import { DIAS_MAX_ANTICIPACION, FRANJAS, fechaLocal, sumarDias } from '../../core/utils/agenda';
import { admiteVisitas } from '../../core/utils/inmueble-vista';
import { ImgFallback } from '../../shared/directives/img-fallback';
import { Campo } from '../../shared/forms/campo';
import { enfocarCampo, pulsoDe } from '../../shared/forms/form-utils';
import { V, mensajeDe } from '../../shared/forms/validadores';
import { ImgAnchoPipe } from '../../shared/pipes/img-ancho.pipe';
import { ComboBusqueda, type OpcionCombo } from '../../shared/ui/combo-busqueda/combo-busqueda';
import { Icon } from '../../shared/ui/icon/icon';
import { FranjasSelector } from './franjas-selector';
import type { SolicitudFormulario } from './visitas-ui.service';

interface ErrorServidor {
  status: number;
  code: string;
  titulo: string;
  mensaje: string;
  motivos: string[];
  /** Visita que ocupa la franja (si el backend la indica y está en el store). */
  conflicto: VisitaVista | null;
}

type Verificacion =
  | { estado: 'verificando'; hora: string }
  | { estado: 'libre'; hora: string }
  | { estado: 'conflicto'; hora: string; motivos: MotivoAgenda[] }
  | { estado: 'error'; hora: string };

/**
 * Formulario para PROGRAMAR o REPROGRAMAR una visita (se muestra dentro de un <dialog>).
 *
 * Flujo de disponibilidad:
 *  1. Con inmueble + fecha (y cliente) se piden las 20 franjas del día → selector libres/ocupadas.
 *  2. Al elegir una franja se verifica ESA franja (GET /visitas/disponibilidad?hora=…).
 *  3. Al guardar, el backend vuelve a validar todo; si responde 409 (conflicto) o 400,
 *     el error se muestra en un panel dentro del formulario con franjas alternativas.
 */
@Component({
  selector: 'app-visita-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, Campo, ComboBusqueda, FranjasSelector, Icon, ImgFallback, ImgAnchoPipe],
  templateUrl: './visita-form.html',
  styleUrl: './visita-form.scss',
})
export class VisitaForm implements OnInit {
  readonly solicitud = input.required<SolicitudFormulario>();
  readonly cerrar = output<void>();

  protected readonly datos = inject(DatosService);
  private readonly agenda = inject(AgendaService);
  private readonly reloj = inject(RelojService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly tonoEstado = TONO_ESTADO;
  protected readonly etiquetaEstadoVisita = ETIQUETA_ESTADO_VISITA;
  protected readonly tonoEstadoVisita = TONO_ESTADO_VISITA;
  protected readonly fechaLocal = fechaLocal;

  // ── Validadores que consultan los stores ──
  private readonly clienteExiste: ValidatorFn = (c) =>
    !c.value || !this.datos.clientes.cargado() || this.datos.clientes.buscar(c.value) ? null : { noExiste: 'El cliente indicado no existe' };

  private readonly inmuebleAdmiteVisitas: ValidatorFn = (c) => {
    if (!c.value || !this.datos.inmuebles.cargado()) return null;
    const i = this.datos.inmuebles.buscar(c.value);
    if (!i) return { noExiste: 'El inmueble indicado no existe' };
    if (!admiteVisitas(i)) return { estado: `No se programan visitas a inmuebles en estado «${ETIQUETA_ESTADO[i.estado].toLowerCase()}» (${i.referencia})` };
    return null;
  };

  /** Regla 4: fecha no pasada y dentro de la anticipación máxima (hora de Ecuador). */
  private readonly fechaValida: ValidatorFn = (c) => {
    const f = c.value as string;
    if (!f) return null;
    const hoy = this.reloj.ahora().fecha;
    if (f < hoy) return { pasada: 'No se pueden programar visitas en una fecha pasada' };
    if (f > sumarDias(hoy, DIAS_MAX_ANTICIPACION)) return { maxima: `Máximo ${DIAS_MAX_ANTICIPACION} días de anticipación` };
    return null;
  };

  protected readonly form = new FormGroup({
    clienteId: new FormControl<string | null>(null, [V.requerido('Selecciona el cliente que hará la visita'), this.clienteExiste]),
    inmuebleId: new FormControl<string | null>(null, [V.requerido('Selecciona el inmueble que se visitará'), this.inmuebleAdmiteVisitas]),
    fecha: new FormControl(this.fechaPorDefecto(), { nonNullable: true, validators: [V.requerido('Indica la fecha de la visita'), this.fechaValida] }),
    hora: new FormControl<string | null>(null, V.requerido('Elige una franja horaria')),
    motivo: new FormControl('', { nonNullable: true, validators: V.maxLongitud(500) }),
  });
  protected readonly c = this.form.controls;
  private readonly pulso = pulsoDe(this.form);

  protected readonly esReprogramar = computed(() => this.solicitud().modo === 'reprogramar');
  /** Visita que se reprograma (desde el store: refleja su estado actual). */
  protected readonly visita = computed(() => {
    const s = this.solicitud();
    return s.modo === 'reprogramar' ? this.agenda.fila(s.visitaId) : undefined;
  });

  protected readonly fechaMin = computed(() => this.reloj.ahora().fecha);
  protected readonly fechaMax = computed(() => sumarDias(this.reloj.ahora().fecha, DIAS_MAX_ANTICIPACION));

  // ── Opciones de los selectores con búsqueda ──
  protected readonly opcionesClientes = computed<OpcionCombo[]>(() =>
    this.datos.clientes.items().map((c) => ({
      id: c._id,
      titulo: `${c.nombres} ${c.apellidos}`,
      detalle: `C.I. ${c.cedula} · ${c.telefono}`,
      busqueda: `${c.cedula} ${c.email}`,
    })),
  );
  protected readonly opcionesInmuebles = computed<OpcionCombo[]>(() =>
    this.datos.inmuebles.items().map((i) => {
      const admite = admiteVisitas(i);
      return {
        id: i._id,
        titulo: `${i.referencia} · ${ETIQUETA_TIPO[i.tipo]}`,
        detalle: `${i.direccion} · ${i.zona}, ${i.ciudad}`,
        busqueda: i.canton,
        deshabilitada: !admite,
        nota: admite ? undefined : ETIQUETA_ESTADO[i.estado],
      };
    }),
  );

  /** Ficha breve del inmueble elegido (con la oficina donde están las llaves). */
  protected readonly inmueble = computed(() => {
    this.pulso();
    const i = this.datos.inmuebles.buscar(this.c.inmuebleId.value ?? (this.visita()?.inmueble.id || null));
    if (!i) return null;
    const llaves = this.datos.oficinas.buscar(i.oficinaLlavesId || i.oficinaResponsableId);
    return { i, llaves };
  });

  // ── Franjas del día ──
  private readonly recargar$ = new Subject<void>();
  protected readonly dia = signal<DisponibilidadDia | null>(null);
  protected readonly cargandoFranjas = signal(false);
  protected readonly errorFranjas = signal<string | null>(null);

  /** Mientras no hay consulta posible se muestran las franjas en gris (sin estado). */
  protected readonly franjas = computed(
    () => this.dia()?.franjas ?? FRANJAS.map((hora) => ({ hora, disponible: false, estado: 'fuera' as const, mensaje: 'Elige inmueble y fecha' })),
  );
  protected readonly faltaParaFranjas = computed(() => {
    this.pulso();
    if (!this.c.inmuebleId.value || this.c.inmuebleId.invalid) return 'Elige primero el inmueble para ver las franjas libres.';
    if (this.c.fecha.invalid) return 'Elige una fecha válida para ver las franjas libres.';
    return null;
  });

  // ── Verificación de la franja elegida ──
  protected readonly verificacion = signal<Verificacion | null>(null);

  // ── Envío ──
  protected readonly enviando = signal(false);
  protected readonly intento = signal(false);
  protected readonly errorServidor = signal<ErrorServidor | null>(null);

  /** Franjas libres más cercanas a la elegida (para resolver un conflicto con un clic). */
  protected readonly alternativas = computed(() => {
    this.pulso();
    const hora = this.c.hora.value;
    const libres = (this.dia()?.franjas ?? []).filter((f) => f.disponible);
    if (!hora) return libres.slice(0, 4).map((f) => f.hora);
    const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
    return [...libres]
      .sort((a, b) => Math.abs(min(a.hora) - min(hora)) - Math.abs(min(b.hora) - min(hora)))
      .slice(0, 4)
      .map((f) => f.hora)
      .sort();
  });

  protected readonly errorHora = computed(() => {
    this.pulso();
    return this.c.hora.touched && this.c.hora.invalid ? mensajeDe(this.c.hora.errors) : null;
  });

  constructor() {
    // Cuando terminan de cargar los stores, se revalidan cliente/inmueble (p. ej. preselección por URL).
    effect(() => {
      if (!this.datos.listo()) return;
      untracked(() => {
        this.c.clienteId.updateValueAndValidity();
        this.c.inmuebleId.updateValueAndValidity();
      });
    });
  }

  ngOnInit(): void {
    const s = this.solicitud();
    if (s.modo === 'programar') {
      this.form.patchValue({ inmuebleId: s.inmuebleId ?? null, clienteId: s.clienteId ?? null });
      // Lo que llega preseleccionado se valida a la vista (p. ej. un inmueble vendido desde la URL).
      if (s.inmuebleId) this.c.inmuebleId.markAsTouched();
      if (s.clienteId) this.c.clienteId.markAsTouched();
    } else {
      const v = this.visita()?.v;
      if (v) {
        this.form.patchValue({ inmuebleId: v.inmuebleId, clienteId: v.clienteId });
        if (v.fecha >= this.reloj.ahora().fecha) this.c.fecha.setValue(v.fecha);
      }
    }

    // Al cambiar inmueble o fecha la franja elegida deja de tener sentido.
    merge(this.c.inmuebleId.valueChanges, this.c.fecha.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.c.hora.reset(null);
        this.errorServidor.set(null);
      });

    // 1) Franjas del día: se vuelven a pedir con cada cambio relevante (switchMap descarta respuestas obsoletas).
    merge(this.c.inmuebleId.valueChanges, this.c.clienteId.valueChanges, this.c.fecha.valueChanges, this.recargar$)
      .pipe(
        startWith(null),
        debounceTime(150),
        map(() => this.consulta()),
        switchMap((q) => {
          this.errorFranjas.set(null);
          if (!q) {
            this.dia.set(null);
            this.cargandoFranjas.set(false);
            return EMPTY;
          }
          this.cargandoFranjas.set(true);
          return this.datos.visitas.franjasDelDia(q).pipe(
            catchError((e: unknown) => {
              this.errorFranjas.set(e instanceof ApiError ? e.message : 'No se pudo consultar la disponibilidad.');
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((dia) => {
        this.cargandoFranjas.set(false);
        this.dia.set(dia);
      });

    // 2) Verificación de la franja elegida.
    merge(this.c.hora.valueChanges, this.c.clienteId.valueChanges, this.recargar$)
      .pipe(
        debounceTime(100),
        map(() => ({ q: this.consulta(), hora: this.c.hora.value })),
        switchMap(({ q, hora }) => {
          if (!q || !hora) {
            this.verificacion.set(null);
            return EMPTY;
          }
          this.verificacion.set({ estado: 'verificando', hora });
          return this.datos.visitas.disponibilidad({ ...q, hora }).pipe(
            map((d): Verificacion => (d.disponible ? { estado: 'libre', hora } : { estado: 'conflicto', hora, motivos: d.motivos })),
            catchError(() => of<Verificacion>({ estado: 'error', hora })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((v) => this.verificacion.set(v));
  }

  private consulta(): ConsultaFranjas | null {
    const { inmuebleId, clienteId, fecha } = this.form.getRawValue();
    if (!inmuebleId || this.c.inmuebleId.invalid || !fecha || this.c.fecha.invalid) return null;
    return {
      inmuebleId,
      fecha,
      clienteId: clienteId && this.c.clienteId.valid ? clienteId : undefined,
      excluirVisitaId: this.visita()?.v._id,
    };
  }

  private fechaPorDefecto(): string {
    const ahora = this.reloj.ahora();
    // Si ya no quedan franjas hoy, se propone mañana.
    return ahora.hora < FRANJAS[FRANJAS.length - 1] ? ahora.fecha : sumarDias(ahora.fecha, 1);
  }

  protected elegirAlternativa(hora: string): void {
    this.c.hora.setValue(hora);
    this.c.hora.markAsTouched();
    this.errorServidor.set(null);
    document.querySelector<HTMLInputElement>(`input[name="vf-franja"][value="${hora}"]`)?.focus();
  }

  protected recargarFranjas(): void {
    this.recargar$.next();
  }

  protected async guardar(): Promise<void> {
    if (this.enviando()) return;
    this.intento.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const primero = (['clienteId', 'inmuebleId', 'fecha', 'hora', 'motivo'] as const).find((k) => this.c[k].invalid);
      const ids = { clienteId: 'vf-cliente', inmuebleId: 'vf-inmueble', fecha: 'vf-fecha', hora: 'vf-franjas', motivo: 'vf-motivo' };
      if (primero === 'hora') document.querySelector<HTMLInputElement>('input[name="vf-franja"]:not(:disabled)')?.focus();
      else if (primero) enfocarCampo(ids[primero]);
      return;
    }

    this.enviando.set(true);
    this.errorServidor.set(null);
    const v = this.form.getRawValue();
    const hora = v.hora!;
    const cuando = `${new DatePipe('es-EC').transform(fechaLocal(v.fecha), "EEEE d 'de' MMMM")} a las ${hora}`;
    try {
      const s = this.solicitud();
      if (s.modo === 'programar') {
        await this.datos.visitas.programar({ inmuebleId: v.inmuebleId!, clienteId: v.clienteId!, fecha: v.fecha, hora }, { silencioso: true });
        this.toast.success(`Visita programada para el ${cuando}.`, 'Visita programada');
      } else {
        await this.datos.visitas.reprogramar(s.visitaId, { fecha: v.fecha, hora, motivo: v.motivo.trim() }, { silencioso: true });
        this.toast.success(`La visita pasa al ${cuando} (estado «reprogramada»).`, 'Visita reprogramada');
      }
      this.cerrar.emit();
    } catch (e) {
      this.mostrarError(e);
      this.recargar$.next();
    } finally {
      this.enviando.set(false);
    }
  }

  /** Muestra el error del backend DENTRO del formulario (no sólo como toast). */
  private mostrarError(e: unknown): void {
    if (!(e instanceof ApiError)) {
      this.errorServidor.set({ status: 0, code: 'ERROR', titulo: 'Error inesperado', mensaje: 'No se pudo guardar la visita.', motivos: [], conflicto: null });
      return;
    }
    const detalles = Array.isArray(e.details) ? (e.details as Partial<MotivoAgenda>[]) : [];
    const conflictoId = detalles.find((d) => d.conflicto)?.conflicto?.visitaId;
    const titulo =
      e.code === 'SCHEDULE_CONFLICT'
        ? 'Conflicto de horario'
        : e.code === 'READ_ONLY' || e.sinConexion
          ? 'Sin conexión'
          : e.status === 409
            ? 'Operación no permitida'
            : 'Datos no válidos';
    this.errorServidor.set({
      status: e.status,
      code: e.code,
      titulo,
      mensaje: e.message,
      motivos: detalles.map((d) => d.mensaje).filter((m): m is string => !!m && m !== e.message),
      conflicto: this.agenda.fila(conflictoId) ?? null,
    });
    if (e.code === 'SCHEDULE_CONFLICT') {
      this.c.hora.setErrors({ servidor: 'Franja no disponible: elige otra' });
      this.c.hora.markAsTouched();
    }
    setTimeout(() => document.getElementById('vf-error')?.focus());
  }
}
