import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import type { Propietario, PropietarioDatos } from '../../../core/models';
import { PropietariosStore } from '../../../core/state/stores';
import { Campo } from '../../../shared/forms/campo';
import type { DefCampo } from '../../../shared/forms/form-utils';
import { ResumenErrores } from '../../../shared/forms/resumen-errores';
import { V } from '../../../shared/forms/validadores';
import { Icon } from '../../../shared/ui/icon/icon';
import { FormAcciones, FormCabecera, FormNoEncontrado } from '../form-partes';
import { FormularioBase } from '../formulario-base';
import { telefonoLimpio } from '../mantenimiento-utils';

@Component({
  selector: 'app-propietario-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Campo, ResumenErrores, FormCabecera, FormAcciones, FormNoEncontrado, Icon],
  template: `
    @if (noEncontrado()) {
      <app-form-no-encontrado entidad="propietario" volver="/mantenimiento/propietarios" icono="user" />
    } @else {
      <form class="form-page" [formGroup]="form" (ngSubmit)="guardar()" novalidate [attr.aria-busy]="enviando() || cargandoRegistro()">
        <app-form-cabecera [titulo]="titulo()" [edicion]="esEdicion()" volver="/mantenimiento/propietarios" />
        <app-resumen-errores [errores]="errores()" [generales]="generales()" [visible]="mostrarResumen()" [intento]="intento()" />

        <section class="form-card" aria-labelledby="sec-identidad">
          <div class="form-card__head">
            <div class="form-card__icon"><app-icon name="user" /></div>
            <div>
              <h3 id="sec-identidad">Datos personales</h3>
              <p>La cédula identifica al propietario y no puede repetirse.</p>
            </div>
          </div>
          <div class="form-grid">
            <app-campo para="p-cedula" etiqueta="Cédula" [control]="form.controls.cedula" obligatorio ayuda="10 dígitos, sin guiones">
              <input id="p-cedula" class="input num" formControlName="cedula" inputmode="numeric" maxlength="10" autocomplete="off" />
            </app-campo>
            <app-campo para="p-nombres" etiqueta="Nombres" [control]="form.controls.nombres" obligatorio>
              <input id="p-nombres" class="input" formControlName="nombres" autocomplete="given-name" />
            </app-campo>
            <app-campo para="p-apellidos" etiqueta="Apellidos" [control]="form.controls.apellidos" obligatorio>
              <input id="p-apellidos" class="input" formControlName="apellidos" autocomplete="family-name" />
            </app-campo>
          </div>
        </section>

        <section class="form-card" aria-labelledby="sec-contacto">
          <div class="form-card__head">
            <div class="form-card__icon form-card__icon--sage"><app-icon name="map-pin" /></div>
            <div>
              <h3 id="sec-contacto">Contacto</h3>
              <p>Se usa para coordinar visitas y firmas.</p>
            </div>
          </div>
          <div class="form-grid">
            <app-campo para="p-telefono" etiqueta="Teléfono" [control]="form.controls.telefono" obligatorio ayuda="Ej. 0991234567 o +593991234567">
              <input id="p-telefono" class="input num" type="tel" formControlName="telefono" autocomplete="tel" />
            </app-campo>
            <app-campo para="p-email" etiqueta="Correo electrónico" [control]="form.controls.email" obligatorio>
              <input id="p-email" class="input" type="email" formControlName="email" autocomplete="email" />
            </app-campo>
            <app-campo para="p-direccion" etiqueta="Dirección" [control]="form.controls.direccion" obligatorio ancho="completo">
              <input id="p-direccion" class="input" formControlName="direccion" autocomplete="street-address" />
            </app-campo>
          </div>
        </section>

        <app-form-acciones [enviando]="enviando()" [edicion]="esEdicion()" volver="/mantenimiento/propietarios" [errores]="mostrarResumen() ? errores().length : 0" />
      </form>
    }
  `,
})
export class PropietarioForm extends FormularioBase<Propietario, PropietarioDatos> {
  protected readonly store = inject(PropietariosStore);
  protected readonly ruta = 'propietarios';
  protected readonly entidad = 'propietario';
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    cedula: [
      '',
      [
        V.requerido('La cédula es obligatoria'),
        V.cedula(),
        V.unicoEn(() => this.store.items(), (p) => p.cedula, () => this.id() ?? null, 'Ya existe un propietario con esta cédula'),
      ],
    ],
    nombres: ['', [V.requerido('Los nombres son obligatorios'), V.maxLongitud(80)]],
    apellidos: ['', [V.requerido('Los apellidos son obligatorios'), V.maxLongitud(80)]],
    telefono: ['', [V.requerido('El teléfono es obligatorio'), V.telefono()]],
    email: ['', [V.requerido('El correo es obligatorio'), V.email()]],
    direccion: ['', [V.requerido('La dirección es obligatoria'), V.maxLongitud(240)]],
  });

  protected titulo() {
    const p = this.original();
    return p ? `${p.nombres} ${p.apellidos}` : 'Nuevo propietario';
  }

  constructor() {
    super();
    this.iniciar();
  }

  protected campos(): DefCampo[] {
    const c = this.form.controls;
    return [
      { id: 'p-cedula', etiqueta: 'Cédula', control: c.cedula },
      { id: 'p-nombres', etiqueta: 'Nombres', control: c.nombres },
      { id: 'p-apellidos', etiqueta: 'Apellidos', control: c.apellidos },
      { id: 'p-telefono', etiqueta: 'Teléfono', control: c.telefono },
      { id: 'p-email', etiqueta: 'Correo', control: c.email },
      { id: 'p-direccion', etiqueta: 'Dirección', control: c.direccion },
    ];
  }

  protected controlesServidor() {
    return this.form.controls;
  }

  protected aDatos(): PropietarioDatos {
    const v = this.form.getRawValue();
    return {
      cedula: v.cedula.trim(),
      nombres: v.nombres.trim(),
      apellidos: v.apellidos.trim(),
      telefono: telefonoLimpio(v.telefono),
      email: v.email.trim().toLowerCase(),
      direccion: v.direccion.trim(),
    };
  }

  protected cargarEnFormulario(p: Propietario): void {
    this.form.setValue({ cedula: p.cedula, nombres: p.nombres, apellidos: p.apellidos, telefono: p.telefono, email: p.email, direccion: p.direccion });
  }

  protected nombreDe(p: Propietario) {
    return `${p.nombres} ${p.apellidos}`;
  }
}
