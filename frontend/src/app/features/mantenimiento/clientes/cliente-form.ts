import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ETIQUETA_MODALIDAD,
  ETIQUETA_TIPO,
  MODALIDADES,
  TIPOS_INMUEBLE,
  type Cliente,
  type ClienteDatos,
  type Modalidad,
  type TipoInmueble,
} from '../../../core/models';
import { ClientesStore } from '../../../core/state/stores';
import { Campo } from '../../../shared/forms/campo';
import type { DefCampo } from '../../../shared/forms/form-utils';
import { ResumenErrores } from '../../../shared/forms/resumen-errores';
import { V } from '../../../shared/forms/validadores';
import { Icon } from '../../../shared/ui/icon/icon';
import { FormAcciones, FormCabecera, FormNoEncontrado } from '../form-partes';
import { FormularioBase } from '../formulario-base';
import { telefonoLimpio } from '../mantenimiento-utils';

@Component({
  selector: 'app-cliente-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Campo, ResumenErrores, FormCabecera, FormAcciones, FormNoEncontrado, Icon],
  template: `
    @if (noEncontrado()) {
      <app-form-no-encontrado entidad="cliente" volver="/mantenimiento/clientes" icono="users" />
    } @else {
      <form class="form-page" [formGroup]="form" (ngSubmit)="guardar()" novalidate [attr.aria-busy]="enviando() || cargandoRegistro()">
        <app-form-cabecera [titulo]="titulo()" [edicion]="esEdicion()" volver="/mantenimiento/clientes">
          @if (esEdicion() && id(); as clienteId) {
            <a class="btn btn--sm cf-historial" routerLink="/visitas/historial/cliente" [queryParams]="{ id: clienteId }">
              <app-icon name="history" /> Historial de visitas <span class="badge badge--plain badge--info num">{{ numVisitas() }}</span>
            </a>
          }
        </app-form-cabecera>
        <app-resumen-errores [errores]="errores()" [generales]="generales()" [visible]="mostrarResumen()" [intento]="intento()" />

        <section class="form-card" aria-labelledby="sec-cliente">
          <div class="form-card__head">
            <div class="form-card__icon"><app-icon name="users" /></div>
            <div>
              <h3 id="sec-cliente">Datos del cliente</h3>
              <p>La cédula no puede repetirse entre clientes.</p>
            </div>
          </div>
          <div class="form-grid">
            <app-campo para="c-cedula" etiqueta="Cédula" [control]="form.controls.cedula" obligatorio ayuda="10 dígitos, sin guiones">
              <input id="c-cedula" class="input num" formControlName="cedula" inputmode="numeric" maxlength="10" autocomplete="off" />
            </app-campo>
            <app-campo para="c-nombres" etiqueta="Nombres" [control]="form.controls.nombres" obligatorio>
              <input id="c-nombres" class="input" formControlName="nombres" autocomplete="given-name" />
            </app-campo>
            <app-campo para="c-apellidos" etiqueta="Apellidos" [control]="form.controls.apellidos" obligatorio>
              <input id="c-apellidos" class="input" formControlName="apellidos" autocomplete="family-name" />
            </app-campo>
            <app-campo para="c-telefono" etiqueta="Teléfono" [control]="form.controls.telefono" obligatorio ayuda="Ej. 0991234567">
              <input id="c-telefono" class="input num" type="tel" formControlName="telefono" autocomplete="tel" />
            </app-campo>
            <app-campo para="c-email" etiqueta="Correo electrónico" [control]="form.controls.email" obligatorio ancho="doble">
              <input id="c-email" class="input" type="email" formControlName="email" autocomplete="email" />
            </app-campo>
          </div>
        </section>

        <section class="form-card" aria-labelledby="sec-pref" formGroupName="preferencias">
          <div class="form-card__head">
            <div class="form-card__icon form-card__icon--lavender"><app-icon name="heart" /></div>
            <div>
              <h3 id="sec-pref">Preferencias <span class="muted">(opcional)</span></h3>
              <p>Ayudan a sugerirle inmuebles; ningún campo es obligatorio.</p>
            </div>
          </div>

          <fieldset class="choice-group">
            <legend>Tipos de inmueble que busca</legend>
            <div class="choice-group__items">
              @for (t of tipos; track t) {
                <label class="choice">
                  <input type="checkbox" [checked]="incluye(pref.tipos, t)" (change)="alternar(pref.tipos, t)" />
                  <app-icon name="check" />{{ etiquetaTipo[t] }}
                </label>
              }
            </div>
          </fieldset>

          <fieldset class="choice-group" style="margin-top: var(--s-5)">
            <legend>Ciudades de interés</legend>
            <div class="choice-group__items">
              @for (ciudad of ciudades(); track ciudad) {
                <label class="choice">
                  <input type="checkbox" [checked]="incluye(pref.ciudades, ciudad)" (change)="alternar(pref.ciudades, ciudad)" />
                  <app-icon name="check" />{{ ciudad }}
                </label>
              }
            </div>
          </fieldset>

          <div class="form-grid">
            <app-campo para="c-modalidad" etiqueta="Modalidad" [control]="pref.modalidad">
              <select id="c-modalidad" class="select" formControlName="modalidad">
                <option [ngValue]="null">Sin preferencia</option>
                @for (m of modalidades; track m) {
                  <option [ngValue]="m">{{ etiquetaModalidad[m] }}</option>
                }
              </select>
            </app-campo>
            <app-campo para="c-presupuesto" etiqueta="Presupuesto máximo" [control]="pref.presupuestoMax" ayuda="En USD; para alquiler, el canon mensual">
              <div class="input-group">
                <span class="input-group__prefix">$</span>
                <input id="c-presupuesto" class="input input--prefix num" type="number" min="1" step="100" formControlName="presupuestoMax" />
              </div>
            </app-campo>
            <app-campo para="c-notas" etiqueta="Notas" [control]="pref.notas" ancho="completo" ayuda="Máximo 500 caracteres">
              <textarea id="c-notas" class="textarea" formControlName="notas" rows="3"></textarea>
            </app-campo>
          </div>
        </section>

        <app-form-acciones [enviando]="enviando()" [edicion]="esEdicion()" volver="/mantenimiento/clientes" [errores]="mostrarResumen() ? errores().length : 0" />
      </form>
    }
  `,
})
export class ClienteForm extends FormularioBase<Cliente, ClienteDatos> {
  protected readonly store = inject(ClientesStore);
  protected readonly ruta = 'clientes';
  protected readonly entidad = 'cliente';
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly tipos = TIPOS_INMUEBLE;
  protected readonly modalidades = MODALIDADES;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaModalidad = ETIQUETA_MODALIDAD;

  protected readonly form = this.fb.group({
    cedula: [
      '',
      [
        V.requerido('La cédula es obligatoria'),
        V.cedula(),
        V.unicoEn(() => this.store.items(), (c) => c.cedula, () => this.id() ?? null, 'Ya existe un cliente con esta cédula'),
      ],
    ],
    nombres: ['', [V.requerido('Los nombres son obligatorios'), V.maxLongitud(80)]],
    apellidos: ['', [V.requerido('Los apellidos son obligatorios'), V.maxLongitud(80)]],
    telefono: ['', [V.requerido('El teléfono es obligatorio'), V.telefono()]],
    email: ['', [V.requerido('El correo es obligatorio'), V.email()]],
    preferencias: this.fb.group({
      tipos: this.fb.control<TipoInmueble[]>([]),
      ciudades: this.fb.control<string[]>([]),
      modalidad: new FormControl<Modalidad | null>(null),
      presupuestoMax: new FormControl<number | null>(null, V.positivo('El presupuesto')),
      notas: this.fb.control('', V.maxLongitud(500)),
    }),
  });

  protected readonly pref = this.form.controls.preferencias.controls;

  /** Acceso directo al historial de visitas del cliente (ficha en mantenimiento). */
  protected readonly numVisitas = computed(() => this.datos.visitas.conteoPorCliente().get(this.id() ?? '') ?? 0);

  /** Ciudades con inmuebles u oficinas + las que ya tenga guardadas el cliente. */
  protected readonly ciudades = computed(() => {
    this.pulso();
    const set = new Set([...this.datos.inmuebles.ciudades(), ...this.datos.oficinas.items().map((o) => o.ciudad), ...this.pref.ciudades.value]);
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  });

  protected titulo() {
    const c = this.original();
    return c ? `${c.nombres} ${c.apellidos}` : 'Nuevo cliente';
  }

  constructor() {
    super();
    this.iniciar();
  }

  protected incluye<T>(control: FormControl<T[]>, valor: T): boolean {
    return control.value.includes(valor);
  }

  protected alternar<T>(control: FormControl<T[]>, valor: T): void {
    const actual = control.value;
    control.setValue(actual.includes(valor) ? actual.filter((v) => v !== valor) : [...actual, valor]);
    control.markAsDirty();
  }

  protected campos(): DefCampo[] {
    const c = this.form.controls;
    return [
      { id: 'c-cedula', etiqueta: 'Cédula', control: c.cedula },
      { id: 'c-nombres', etiqueta: 'Nombres', control: c.nombres },
      { id: 'c-apellidos', etiqueta: 'Apellidos', control: c.apellidos },
      { id: 'c-telefono', etiqueta: 'Teléfono', control: c.telefono },
      { id: 'c-email', etiqueta: 'Correo', control: c.email },
      { id: 'c-presupuesto', etiqueta: 'Presupuesto máximo', control: this.pref.presupuestoMax },
      { id: 'c-notas', etiqueta: 'Notas', control: this.pref.notas },
    ];
  }

  protected controlesServidor() {
    const c = this.form.controls;
    return {
      ...c,
      'preferencias.presupuestoMax': this.pref.presupuestoMax,
      'preferencias.notas': this.pref.notas,
      'preferencias.modalidad': this.pref.modalidad,
    };
  }

  protected aDatos(): ClienteDatos {
    const v = this.form.getRawValue();
    const p = v.preferencias;
    const sinPreferencias = !p.tipos.length && !p.ciudades.length && !p.modalidad && !p.presupuestoMax && !p.notas.trim();
    return {
      cedula: v.cedula.trim(),
      nombres: v.nombres.trim(),
      apellidos: v.apellidos.trim(),
      telefono: telefonoLimpio(v.telefono),
      email: v.email.trim().toLowerCase(),
      preferencias: sinPreferencias
        ? null
        : { tipos: p.tipos, ciudades: p.ciudades, modalidad: p.modalidad, presupuestoMax: p.presupuestoMax, notas: p.notas.trim() },
    };
  }

  protected cargarEnFormulario(c: Cliente): void {
    const p = c.preferencias;
    this.form.setValue({
      cedula: c.cedula,
      nombres: c.nombres,
      apellidos: c.apellidos,
      telefono: c.telefono,
      email: c.email,
      preferencias: {
        tipos: p?.tipos ?? [],
        ciudades: p?.ciudades ?? [],
        modalidad: p?.modalidad ?? null,
        presupuestoMax: p?.presupuestoMax ?? null,
        notas: p?.notas ?? '',
      },
    });
  }

  protected nombreDe(c: Cliente) {
    return `${c.nombres} ${c.apellidos}`;
  }
}
