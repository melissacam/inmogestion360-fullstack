import { FormControl, FormGroup, type ValidatorFn } from '@angular/forms';
import {
  ACONDICIONAMIENTOS,
  EQUIPAMIENTO_VILLA,
  ETIQUETA_ACONDICIONAMIENTO,
  ETIQUETA_EQUIPAMIENTO,
  type Acondicionamiento,
  type EquipamientoVilla,
  type TipoInmueble,
} from '../../../core/models';
import { V } from '../../../shared/forms/validadores';

/**
 * Características particulares de cada subclase de Inmueble (regla 3).
 * Una sola tabla define: el control, su validación, su etiqueta y cómo se pinta.
 * Debe coincidir con las ramas del `discriminatedUnion` zod del backend.
 */
export type TipoCampo = 'entero' | 'decimal' | 'texto' | 'switch' | 'select' | 'chips';

export interface DefCaracteristica {
  clave: string;
  etiqueta: string;
  campo: TipoCampo;
  obligatorio?: boolean;
  ayuda?: string;
  sufijo?: string;
  opciones?: readonly { valor: string; texto: string }[];
  /** Fábrica del control con sus validadores. */
  crear: () => FormControl;
}

const numero = (validadores: ValidatorFn[]) => () => new FormControl<number | null>(null, validadores);
const booleano = () => () => new FormControl<boolean>(false, { nonNullable: true });

const entero = (clave: string, etiqueta: string, min: number, extra: Partial<DefCaracteristica> = {}): DefCaracteristica => ({
  clave,
  etiqueta,
  campo: 'entero',
  obligatorio: true,
  ayuda: min === 0 ? '0 si no tiene' : undefined,
  crear: numero([V.requerido('Este campo es obligatorio'), V.entero(etiqueta, min)]),
  ...extra,
});

const si = (clave: string, etiqueta: string): DefCaracteristica => ({ clave, etiqueta, campo: 'switch', crear: booleano() });

export const CARACTERISTICAS: Record<TipoInmueble, readonly DefCaracteristica[]> = {
  casa: [entero('habitaciones', 'Habitaciones', 1), entero('banos', 'Baños', 1), entero('plantas', 'Plantas', 1), si('garaje', 'Garaje'), si('patio', 'Patio')],
  departamento: [
    entero('piso', 'Piso', 0, { ayuda: '0 = planta baja' }),
    entero('habitaciones', 'Habitaciones', 1),
    entero('banos', 'Baños', 1),
    {
      clave: 'alicuota',
      etiqueta: 'Alícuota mensual',
      campo: 'decimal',
      sufijo: 'USD',
      ayuda: 'Cuota de condominio; 0 si no aplica',
      crear: () => new FormControl<number | null>(0, [V.numero('La alícuota', { min: 0 })]),
    },
    si('ascensor', 'Ascensor'),
  ],
  villa: [
    {
      clave: 'superficieParcela',
      etiqueta: 'Superficie de la parcela',
      campo: 'decimal',
      sufijo: 'm²',
      obligatorio: true,
      crear: numero([V.requerido('La superficie de la parcela es obligatoria'), V.positivo('La superficie de la parcela')]),
    },
    {
      clave: 'urbanizacion',
      etiqueta: 'Urbanización',
      campo: 'texto',
      obligatorio: true,
      crear: () => new FormControl<string>('', { nonNullable: true, validators: [V.requerido('La urbanización es obligatoria'), V.maxLongitud(120)] }),
    },
    entero('habitaciones', 'Habitaciones', 1),
    entero('banos', 'Baños', 1),
    entero('cocinas', 'Cocinas', 1),
    {
      clave: 'equipamiento',
      etiqueta: 'Equipamiento',
      campo: 'chips',
      opciones: EQUIPAMIENTO_VILLA.map((e) => ({ valor: e, texto: ETIQUETA_EQUIPAMIENTO[e] })),
      crear: () => new FormControl<EquipamientoVilla[]>([], { nonNullable: true }),
    },
  ],
  local: [
    entero('numeroAccesos', 'Número de accesos', 1, { ayuda: 'Mínimo 1 acceso' }),
    {
      clave: 'acondicionamiento',
      etiqueta: 'Acondicionamiento',
      campo: 'select',
      obligatorio: true,
      opciones: ACONDICIONAMIENTOS.map((a) => ({ valor: a, texto: ETIQUETA_ACONDICIONAMIENTO[a] })),
      crear: () => new FormControl<Acondicionamiento | null>(null, V.requerido('Indica el acondicionamiento del local')),
    },
    entero('banos', 'Baños', 0),
    si('vitrina', 'Vitrina a la calle'),
  ],
  oficina: [
    entero('puestosTrabajo', 'Puestos de trabajo', 1),
    entero('salasReunion', 'Salas de reunión', 0),
    entero('parqueaderos', 'Parqueaderos', 0),
    si('amoblada', 'Amoblada'),
  ],
};

/** Un FormGroup por tipo; sólo el del tipo seleccionado queda habilitado (y valida). */
export function crearGrupoTipo(tipo: TipoInmueble): FormGroup<Record<string, FormControl>> {
  return new FormGroup(Object.fromEntries(CARACTERISTICAS[tipo].map((d) => [d.clave, d.crear()])));
}

/** Iconos y subtítulos de cada tipo para el selector. */
export const DESCRIPCION_TIPO: Record<TipoInmueble, string> = {
  casa: 'Habitaciones, baños, plantas, garaje y patio',
  departamento: 'Piso, habitaciones, baños, ascensor y alícuota',
  villa: 'Parcela, urbanización, cocinas y equipamiento',
  local: 'Accesos, acondicionamiento, vitrina y baños',
  oficina: 'Puestos, salas de reunión, parqueaderos',
};
