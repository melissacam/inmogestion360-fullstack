import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import type { Oficina, OficinaDatos } from '../../../core/models';
import { OficinasStore } from '../../../core/state/stores';
import { Campo } from '../../../shared/forms/campo';
import type { DefCampo } from '../../../shared/forms/form-utils';
import { ResumenErrores } from '../../../shared/forms/resumen-errores';
import { V } from '../../../shared/forms/validadores';
import { Icon } from '../../../shared/ui/icon/icon';
import { FormAcciones, FormCabecera, FormNoEncontrado } from '../form-partes';
import { FormularioBase } from '../formulario-base';
import { mayusculas, telefonoLimpio } from '../mantenimiento-utils';

@Component({
  selector: 'app-oficina-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Campo, ResumenErrores, FormCabecera, FormAcciones, FormNoEncontrado, Icon],
  template: `
    @if (noEncontrado()) {
      <app-form-no-encontrado entidad="registro de oficina" volver="/mantenimiento/oficinas" icono="briefcase" />
    } @else {
      <form class="form-page" [formGroup]="form" (ngSubmit)="guardar()" novalidate [attr.aria-busy]="enviando() || cargandoRegistro()">
        <app-form-cabecera [titulo]="titulo()" [edicion]="esEdicion()" volver="/mantenimiento/oficinas" />
        <app-resumen-errores [errores]="errores()" [generales]="generales()" [visible]="mostrarResumen()" [intento]="intento()" />

        <section class="form-card" aria-labelledby="sec-oficina">
          <div class="form-card__head">
            <div class="form-card__icon"><app-icon name="briefcase" /></div>
            <div>
              <h3 id="sec-oficina">Oficina</h3>
              <p>El código es único y se usa en las referencias de los inmuebles.</p>
            </div>
          </div>
          <div class="form-grid">
            <app-campo para="o-codigo" etiqueta="Código" [control]="form.controls.codigo" obligatorio ayuda="Formato OF-XXX, ej. OF-MCH">
              <input id="o-codigo" class="input" formControlName="codigo" autocomplete="off" style="text-transform: uppercase" />
            </app-campo>
            <app-campo para="o-nombre" etiqueta="Nombre" [control]="form.controls.nombre" obligatorio ancho="doble">
              <input id="o-nombre" class="input" formControlName="nombre" autocomplete="organization" />
            </app-campo>
            <app-campo para="o-responsable" etiqueta="Responsable" [control]="form.controls.responsable" obligatorio>
              <input id="o-responsable" class="input" formControlName="responsable" autocomplete="name" />
            </app-campo>
          </div>
        </section>

        <section class="form-card" aria-labelledby="sec-ubicacion">
          <div class="form-card__head">
            <div class="form-card__icon form-card__icon--sage"><app-icon name="map-pin" /></div>
            <div>
              <h3 id="sec-ubicacion">Ubicación y contacto</h3>
              <p>Cada oficina pertenece a un cantón distinto.</p>
            </div>
          </div>
          <div class="form-grid">
            <app-campo para="o-ciudad" etiqueta="Ciudad" [control]="form.controls.ciudad" obligatorio>
              <input id="o-ciudad" class="input" formControlName="ciudad" autocomplete="address-level2" />
            </app-campo>
            <app-campo para="o-canton" etiqueta="Cantón" [control]="form.controls.canton" obligatorio>
              <input id="o-canton" class="input" formControlName="canton" />
            </app-campo>
            <app-campo para="o-direccion" etiqueta="Dirección" [control]="form.controls.direccion" obligatorio ancho="doble">
              <input id="o-direccion" class="input" formControlName="direccion" autocomplete="street-address" />
            </app-campo>
            <app-campo para="o-telefono" etiqueta="Teléfono" [control]="form.controls.telefono" obligatorio ayuda="Ej. 072123456">
              <input id="o-telefono" class="input num" type="tel" formControlName="telefono" autocomplete="tel" />
            </app-campo>
            <app-campo para="o-email" etiqueta="Correo electrónico" [control]="form.controls.email" obligatorio>
              <input id="o-email" class="input" type="email" formControlName="email" autocomplete="email" />
            </app-campo>
          </div>
        </section>

        <app-form-acciones [enviando]="enviando()" [edicion]="esEdicion()" volver="/mantenimiento/oficinas" [errores]="mostrarResumen() ? errores().length : 0" />
      </form>
    }
  `,
})
export class OficinaForm extends FormularioBase<Oficina, OficinaDatos> {
  protected readonly store = inject(OficinasStore);
  protected readonly ruta = 'oficinas';
  protected readonly entidad = 'oficina';
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    codigo: [
      '',
      [
        V.requerido('El código es obligatorio'),
        V.codigoOficina(),
        V.unicoEn(() => this.store.items(), (o) => o.codigo, () => this.id() ?? null, 'Ya existe una oficina con este código'),
      ],
    ],
    nombre: ['', [V.requerido('El nombre es obligatorio'), V.maxLongitud(160)]],
    responsable: ['', [V.requerido('El responsable es obligatorio'), V.maxLongitud(120)]],
    ciudad: ['', [V.requerido('La ciudad es obligatoria'), V.maxLongitud(80)]],
    canton: ['', [V.requerido('El cantón es obligatorio'), V.maxLongitud(80)]],
    direccion: ['', [V.requerido('La dirección es obligatoria'), V.maxLongitud(240)]],
    telefono: ['', [V.requerido('El teléfono es obligatorio'), V.telefono()]],
    email: ['', [V.requerido('El correo es obligatorio'), V.email()]],
  });

  protected titulo() {
    const o = this.original();
    return o ? `${o.codigo} · ${o.nombre}` : 'Nueva oficina';
  }

  constructor() {
    super();
    this.iniciar();
  }

  protected campos(): DefCampo[] {
    const c = this.form.controls;
    return [
      { id: 'o-codigo', etiqueta: 'Código', control: c.codigo },
      { id: 'o-nombre', etiqueta: 'Nombre', control: c.nombre },
      { id: 'o-responsable', etiqueta: 'Responsable', control: c.responsable },
      { id: 'o-ciudad', etiqueta: 'Ciudad', control: c.ciudad },
      { id: 'o-canton', etiqueta: 'Cantón', control: c.canton },
      { id: 'o-direccion', etiqueta: 'Dirección', control: c.direccion },
      { id: 'o-telefono', etiqueta: 'Teléfono', control: c.telefono },
      { id: 'o-email', etiqueta: 'Correo', control: c.email },
    ];
  }

  protected controlesServidor() {
    return this.form.controls;
  }

  protected aDatos(): OficinaDatos {
    const v = this.form.getRawValue();
    return {
      codigo: mayusculas(v.codigo),
      nombre: v.nombre.trim(),
      responsable: v.responsable.trim(),
      ciudad: v.ciudad.trim(),
      canton: v.canton.trim(),
      direccion: v.direccion.trim(),
      telefono: telefonoLimpio(v.telefono),
      email: v.email.trim().toLowerCase(),
    };
  }

  protected cargarEnFormulario(o: Oficina): void {
    this.form.setValue({
      codigo: o.codigo,
      nombre: o.nombre,
      responsable: o.responsable,
      ciudad: o.ciudad,
      canton: o.canton,
      direccion: o.direccion,
      telefono: o.telefono,
      email: o.email,
    });
  }

  protected nombreDe(o: Oficina) {
    return `la oficina ${o.codigo}`;
  }
}
