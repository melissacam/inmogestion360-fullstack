import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, type AbstractControl, type ValidatorFn } from '@angular/forms';
import { InmueblesApi } from '../../../core/api/recursos.api';
import {
  ESTADOS_INMUEBLE,
  ETIQUETA_ESTADO,
  ETIQUETA_MODALIDAD,
  ETIQUETA_TIPO,
  MODALIDADES,
  TIPOS_INMUEBLE,
  type EstadoInmueble,
  type Inmueble,
  type InmuebleDatos,
  type Modalidad,
  type TipoInmueble,
} from '../../../core/models';
import { InmueblesStore, nombreCompleto } from '../../../core/state/stores';
import { ImgFallback } from '../../../shared/directives/img-fallback';
import { Campo } from '../../../shared/forms/campo';
import type { DefCampo } from '../../../shared/forms/form-utils';
import { ResumenErrores } from '../../../shared/forms/resumen-errores';
import { DEBOUNCE_REFERENCIA_MS, V, referenciaDisponible } from '../../../shared/forms/validadores';
import { Icon, type NombreIcono } from '../../../shared/ui/icon/icon';
import { FormAcciones, FormCabecera, FormNoEncontrado } from '../form-partes';
import { FormularioBase } from '../formulario-base';
import { mayusculas } from '../mantenimiento-utils';
import { CARACTERISTICAS, DESCRIPCION_TIPO, crearGrupoTipo } from './caracteristicas';

type GrupoImagen = FormGroup<{ url: FormControl<string>; descripcion: FormControl<string> }>;

const MAX_GALERIA = 12;

const ICONO_TIPO: Record<TipoInmueble, NombreIcono> = {
  casa: 'home',
  departamento: 'building',
  villa: 'sparkles',
  local: 'tag',
  oficina: 'briefcase',
};

@Component({
  selector: 'app-inmueble-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Campo, ResumenErrores, FormCabecera, FormAcciones, FormNoEncontrado, Icon, ImgFallback],
  templateUrl: './inmueble-form.html',
  styleUrl: './inmueble-form.scss',
})
export class InmuebleForm extends FormularioBase<Inmueble, InmuebleDatos> {
  protected readonly store = inject(InmueblesStore);
  protected readonly ruta = 'inmuebles';
  protected readonly entidad = 'inmueble';
  private readonly api = inject(InmueblesApi);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly tipos = TIPOS_INMUEBLE;
  protected readonly estados = ESTADOS_INMUEBLE;
  protected readonly modalidades = MODALIDADES;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;
  protected readonly descripcionTipo = DESCRIPCION_TIPO;
  protected readonly iconoTipo = ICONO_TIPO;
  protected readonly maxGaleria = MAX_GALERIA;
  protected readonly debounceMs = DEBOUNCE_REFERENCIA_MS;

  private readonly num = (...validadores: ValidatorFn[]) => new FormControl<number | null>(null, validadores);

  protected readonly form = this.fb.group({
    tipo: this.fb.control<TipoInmueble>('casa'),
    referencia: this.fb.control('', {
      validators: [V.requerido('La referencia es obligatoria'), V.referencia()],
      // Regla 1: referencia única, comprobada en el servidor con debounce.
      asyncValidators: [referenciaDisponible(this.api, () => ({ excluirId: this.id() ?? null, original: this.original()?.referencia ?? null }))],
    }),
    estado: this.fb.control<EstadoInmueble>('disponible'),
    direccion: this.fb.control('', [V.requerido('La dirección es obligatoria'), V.maxLongitud(240)]),
    ciudad: this.fb.control('', [V.requerido('La ciudad es obligatoria'), V.maxLongitud(80)]),
    canton: this.fb.control('', [V.requerido('El cantón es obligatorio'), V.maxLongitud(80)]),
    zona: this.fb.control('', [V.requerido('La zona es obligatoria'), V.maxLongitud(120)]),
    superficie: this.num(V.requerido('La superficie es obligatoria'), V.positivo('La superficie')),
    descripcion: this.fb.control('', V.maxLongitud(2000)),
    // Regla 2: precios coherentes con la modalidad (se habilitan/deshabilitan abajo).
    modalidad: this.fb.control<Modalidad>('venta'),
    precio: this.fb.group({
      venta: this.num(V.requerido('El precio de venta es obligatorio en esta modalidad'), V.positivo('El precio de venta')),
      alquilerMensual: this.num(V.requerido('El canon mensual es obligatorio en esta modalidad'), V.positivo('El canon de alquiler')),
    }),
    propietarioId: this.fb.control('', V.requerido('Selecciona el propietario')),
    oficinaResponsableId: this.fb.control('', V.requerido('Selecciona la oficina responsable')),
    oficinaLlavesId: this.fb.control(''),
    imagenPrincipal: this.fb.control('', [V.requerido('La imagen principal es obligatoria'), V.url()]),
    galeria: this.fb.array<GrupoImagen>([]),
    // Regla 3: un grupo por subclase; sólo el del tipo activo está habilitado.
    casa: crearGrupoTipo('casa'),
    departamento: crearGrupoTipo('departamento'),
    villa: crearGrupoTipo('villa'),
    local: crearGrupoTipo('local'),
    oficina: crearGrupoTipo('oficina'),
  });

  protected readonly c = this.form.controls;
  protected readonly tipo = toSignal(this.c.tipo.valueChanges, { initialValue: this.c.tipo.value });
  protected readonly modalidad = toSignal(this.c.modalidad.valueChanges, { initialValue: this.c.modalidad.value });
  protected readonly caracteristicas = computed(() => CARACTERISTICAS[this.tipo()]);

  /** Aviso cuando se limpia un precio al cambiar de modalidad. */
  protected readonly avisoPrecio = signal<string | null>(null);
  private volcando = false;

  protected readonly ayudaVenta = computed(() =>
    this.modalidad() === 'alquiler' ? 'No aplica: la modalidad es «Alquiler»' : 'Obligatorio en venta y en «Venta y alquiler»',
  );
  protected readonly ayudaAlquiler = computed(() =>
    this.modalidad() === 'venta' ? 'No aplica: la modalidad es «Venta»' : 'Obligatorio en alquiler y en «Venta y alquiler»',
  );

  protected readonly propietarios = computed(() =>
    this.datos.propietarios.items().map((p) => ({ id: p._id, texto: `${nombreCompleto(p)} · ${p.cedula}` })),
  );
  protected readonly oficinas = computed(() => this.datos.oficinas.items().map((o) => ({ id: o._id, texto: `${o.codigo} · ${o.nombre}` })));

  protected readonly vistaPrevia = computed(() => {
    this.pulso();
    return this.c.imagenPrincipal.valid ? this.c.imagenPrincipal.value.trim() : null;
  });

  protected readonly titulo = computed(() => {
    const i = this.original();
    return i ? `${i.referencia} · ${ETIQUETA_TIPO[i.tipo]}` : `Nuevo inmueble · ${ETIQUETA_TIPO[this.tipo()]}`;
  });

  constructor() {
    super();
    this.aplicarTipo(this.c.tipo.value);
    this.aplicarModalidad(this.c.modalidad.value);
    this.c.tipo.valueChanges.pipe(takeUntilDestroyed()).subscribe((t) => this.aplicarTipo(t));
    this.c.modalidad.valueChanges.pipe(takeUntilDestroyed()).subscribe((m) => this.aplicarModalidad(m));
    this.iniciar();
  }

  // ── Reglas dinámicas ──

  /** Habilita sólo el grupo de características del tipo elegido (los demás no validan ni se envían). */
  private aplicarTipo(tipo: TipoInmueble): void {
    for (const t of TIPOS_INMUEBLE) {
      const grupo = this.c[t];
      if (t === tipo) grupo.enable({ emitEvent: false });
      else grupo.disable({ emitEvent: false });
    }
    this.form.updateValueAndValidity();
  }

  /**
   * Regla 2: venta → sólo precio de venta; alquiler → sólo canon; ambas → los dos.
   * El precio que deja de aplicar se LIMPIA y se deshabilita.
   */
  private aplicarModalidad(m: Modalidad): void {
    const { venta, alquilerMensual } = this.c.precio.controls;
    const limpiados: string[] = [];
    const cop = (n: number) => `$${n.toLocaleString('es-EC')}`;

    if (m === 'alquiler') {
      if (venta.value != null) limpiados.push(`el precio de venta (${cop(venta.value)})`);
      venta.setValue(null);
      venta.disable();
    } else {
      venta.enable();
    }
    if (m === 'venta') {
      if (alquilerMensual.value != null) limpiados.push(`el canon mensual (${cop(alquilerMensual.value)})`);
      alquilerMensual.setValue(null);
      alquilerMensual.disable();
    } else {
      alquilerMensual.enable();
    }

    this.avisoPrecio.set(
      !this.volcando && limpiados.length
        ? `Se limpió ${limpiados.join(' y ')} porque la modalidad «${ETIQUETA_MODALIDAD[m]}» no lo admite.`
        : null,
    );
  }

  // ── Galería ──
  protected get galeria(): FormArray<GrupoImagen> {
    return this.c.galeria;
  }

  protected agregarImagen(url = '', descripcion = ''): void {
    if (this.galeria.length >= MAX_GALERIA) return;
    this.galeria.push(
      this.fb.group({
        url: this.fb.control(url, [V.requerido('La URL es obligatoria'), V.url()]),
        descripcion: this.fb.control(descripcion, V.maxLongitud(200)),
      }),
    );
    this.galeria.markAsDirty();
  }

  protected quitarImagen(i: number): void {
    this.galeria.removeAt(i);
    this.galeria.markAsDirty();
  }

  protected moverImagen(i: number, delta: -1 | 1): void {
    const j = i + delta;
    if (j < 0 || j >= this.galeria.length) return;
    const grupo = this.galeria.at(i);
    this.galeria.removeAt(i, { emitEvent: false });
    this.galeria.insert(j, grupo);
    this.galeria.markAsDirty();
  }

  protected urlValida(control: AbstractControl): string | null {
    return control.valid ? String(control.value).trim() : null;
  }

  // ── Características ──
  protected ctrl(clave: string): FormControl {
    return this.c[this.tipo()].controls[clave];
  }

  protected idCar(clave: string): string {
    return `i-${this.tipo()}-${clave}`;
  }

  protected incluye(clave: string, valor: string): boolean {
    return (this.ctrl(clave).value as string[]).includes(valor);
  }

  protected alternar(clave: string, valor: string): void {
    const control = this.ctrl(clave);
    const actual = control.value as string[];
    control.setValue(actual.includes(valor) ? actual.filter((v) => v !== valor) : [...actual, valor]);
    control.markAsDirty();
  }

  /** Sugiere la siguiente referencia libre según la oficina responsable: INM-MCH-007. */
  protected sugerirReferencia(): void {
    const oficina = this.datos.oficinas.buscar(this.c.oficinaResponsableId.value);
    const sufijo = oficina?.codigo.replace(/^OF-/, '') ?? 'GEN';
    const prefijo = `INM-${sufijo}-`;
    const usados = this.store
      .items()
      .filter((i) => i.referencia.startsWith(prefijo))
      .map((i) => Number(i.referencia.slice(prefijo.length)) || 0);
    const siguiente = String(Math.max(0, ...usados) + 1).padStart(3, '0');
    this.c.referencia.setValue(`${prefijo}${siguiente}`);
    this.c.referencia.markAsDirty();
    this.c.referencia.markAsTouched();
  }

  // ── FormularioBase ──
  protected campos(): DefCampo[] {
    const c = this.c;
    const base: DefCampo[] = [
      { id: 'i-referencia', etiqueta: 'Referencia', control: c.referencia },
      { id: 'i-direccion', etiqueta: 'Dirección', control: c.direccion },
      { id: 'i-ciudad', etiqueta: 'Ciudad', control: c.ciudad },
      { id: 'i-canton', etiqueta: 'Cantón', control: c.canton },
      { id: 'i-zona', etiqueta: 'Zona', control: c.zona },
      { id: 'i-superficie', etiqueta: 'Superficie', control: c.superficie },
      { id: 'i-descripcion', etiqueta: 'Descripción', control: c.descripcion },
      { id: 'i-precio-venta', etiqueta: 'Precio de venta', control: c.precio.controls.venta },
      { id: 'i-precio-alquiler', etiqueta: 'Canon mensual', control: c.precio.controls.alquilerMensual },
    ];
    const tipo = this.c.tipo.value;
    const propias = CARACTERISTICAS[tipo].map((d) => ({ id: `i-${tipo}-${d.clave}`, etiqueta: d.etiqueta, control: c[tipo].controls[d.clave] }));
    const relaciones: DefCampo[] = [
      { id: 'i-propietario', etiqueta: 'Propietario', control: c.propietarioId },
      { id: 'i-oficina', etiqueta: 'Oficina responsable', control: c.oficinaResponsableId },
      { id: 'i-imagen', etiqueta: 'Imagen principal', control: c.imagenPrincipal },
    ];
    const galeria = this.galeria.controls.flatMap((g, n) => [
      { id: `i-galeria-${n}-url`, etiqueta: `Galería · imagen ${n + 1}`, control: g.controls.url },
      { id: `i-galeria-${n}-desc`, etiqueta: `Galería · descripción ${n + 1}`, control: g.controls.descripcion },
    ]);
    return [...base, ...propias, ...relaciones, ...galeria];
  }

  protected controlesServidor(): Record<string, AbstractControl | undefined> {
    const c = this.c;
    const tipo = this.c.tipo.value;
    const galeria = Object.fromEntries(
      this.galeria.controls.flatMap((g, n) => [
        [`galeria.${n}.url`, g.controls.url],
        [`galeria.${n}.descripcion`, g.controls.descripcion],
      ]),
    );
    return {
      tipo: c.tipo,
      referencia: c.referencia,
      estado: c.estado,
      direccion: c.direccion,
      ciudad: c.ciudad,
      canton: c.canton,
      zona: c.zona,
      superficie: c.superficie,
      descripcion: c.descripcion,
      modalidad: c.modalidad,
      'precio.venta': c.precio.controls.venta,
      'precio.alquilerMensual': c.precio.controls.alquilerMensual,
      propietarioId: c.propietarioId,
      oficinaResponsableId: c.oficinaResponsableId,
      oficinaLlavesId: c.oficinaLlavesId,
      imagenPrincipal: c.imagenPrincipal,
      ...c[tipo].controls,
      ...galeria,
    };
  }

  protected aDatos(): InmuebleDatos {
    const v = this.form.getRawValue();
    const tipo = v.tipo;
    const m = v.modalidad;
    const base = {
      referencia: mayusculas(v.referencia),
      superficie: v.superficie as number,
      direccion: v.direccion.trim(),
      ciudad: v.ciudad.trim(),
      canton: v.canton.trim(),
      zona: v.zona.trim(),
      descripcion: v.descripcion.trim(),
      estado: v.estado,
      modalidad: m,
      precio: {
        venta: m !== 'alquiler' ? v.precio.venta : null,
        alquilerMensual: m !== 'venta' ? v.precio.alquilerMensual : null,
        moneda: 'USD' as const,
      },
      imagenPrincipal: v.imagenPrincipal.trim(),
      galeria: v.galeria.map((g, orden) => ({ url: g.url.trim(), descripcion: g.descripcion.trim(), orden })),
      propietarioId: v.propietarioId,
      oficinaResponsableId: v.oficinaResponsableId,
      oficinaLlavesId: v.oficinaLlavesId || null,
    };
    const propias = { ...this.c[tipo].getRawValue() };
    if (typeof propias['urbanizacion'] === 'string') propias['urbanizacion'] = propias['urbanizacion'].trim();
    return { ...base, ...propias, tipo } as InmuebleDatos;
  }

  protected cargarEnFormulario(i: Inmueble): void {
    this.volcando = true;
    const c = this.c;
    c.tipo.enable({ emitEvent: false });
    c.tipo.setValue(i.tipo);
    c.modalidad.setValue(i.modalidad);
    this.form.patchValue({
      referencia: i.referencia,
      estado: i.estado,
      direccion: i.direccion,
      ciudad: i.ciudad,
      canton: i.canton,
      zona: i.zona,
      superficie: i.superficie,
      descripcion: i.descripcion,
      precio: { venta: i.precio.venta ?? null, alquilerMensual: i.precio.alquilerMensual ?? null },
      propietarioId: i.propietarioId,
      oficinaResponsableId: i.oficinaResponsableId,
      oficinaLlavesId: i.oficinaLlavesId ?? '',
      imagenPrincipal: i.imagenPrincipal,
    });
    const propias = Object.fromEntries(CARACTERISTICAS[i.tipo].map((d) => [d.clave, (i as unknown as Record<string, unknown>)[d.clave]]));
    c[i.tipo].patchValue(propias);
    this.galeria.clear();
    for (const img of [...i.galeria].sort((a, b) => a.orden - b.orden)) this.agregarImagen(img.url, img.descripcion);
    // El tipo es inmutable una vez creado (decisión aprobada en la Fase 1).
    c.tipo.disable();
    this.volcando = false;
    this.avisoPrecio.set(null);
  }

  protected nombreDe(i: Inmueble) {
    return `el inmueble ${i.referencia}`;
  }
}
