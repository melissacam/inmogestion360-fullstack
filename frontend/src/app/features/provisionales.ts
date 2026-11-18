/**
 * Páginas provisionales de la Fase 2: fijan rutas, títulos y lazy loading.
 * Cada una se sustituye por su implementación real en la fase indicada.
 */
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatosService } from '../core/state/datos.service';
import { EnConstruccion } from '../shared/ui/en-construccion/en-construccion';
import { PageHeader } from '../shared/ui/page-header/page-header';

@Component({
  selector: 'app-catalogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Inmuebles" titulo="Catálogo" [subtitulo]="datos.inmuebles.total() + ' inmuebles en ' + datos.inmuebles.ciudades().length + ' ciudades'" />
      <app-en-construccion [fase]="4" titulo="Catálogo de inmuebles" [items]="['Vista de tarjetas y de tabla', 'Búsqueda con debounce, orden y paginación', 'Detalle con galería, lightbox y ubicación de llaves']" />
    </div>
  `,
})
export class CatalogoPage {
  protected readonly datos = inject(DatosService);
}

@Component({
  selector: 'app-inmueble-detalle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Detalle" [titulo]="titulo()" />
      <app-en-construccion [fase]="4" titulo="Detalle del inmueble" [items]="['Galería con visor', 'Características según tipo', 'Propietario, oficina responsable y llaves']" />
    </div>
  `,
})
export class InmuebleDetallePage {
  private readonly datos = inject(DatosService);
  readonly id = input.required<string>();
  protected readonly titulo = computed(() => this.datos.inmuebles.buscar(this.id())?.referencia ?? 'Inmueble');
}

@Component({
  selector: 'app-visitas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Agenda" titulo="Visitas" [subtitulo]="datos.visitas.activas().length + ' visitas activas'" />
      <app-en-construccion [fase]="5" titulo="Gestión de visitas" [items]="['Programar, reprogramar y cancelar', 'Verificación de disponibilidad', 'Historial por inmueble y por cliente']" />
    </div>
  `,
})
export class VisitasPage {
  protected readonly datos = inject(DatosService);
}

@Component({
  selector: 'app-consultas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Búsqueda avanzada" titulo="Consultas" />
      <app-en-construccion [fase]="6" titulo="Consultas avanzadas" [items]="['Filtros combinables', 'Casos de demostración', 'Filtros guardados en localStorage']" />
    </div>
  `,
})
export class ConsultasPage {}

@Component({
  selector: 'app-reportes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Informes" titulo="Reportes" />
      <app-en-construccion [fase]="8" titulo="Reportes" [items]="['Ficha imprimible por inmueble', 'Resumen filtrable', 'Exportación CSV y JSON']" />
    </div>
  `,
})
export class ReportesPage {}

@Component({
  selector: 'app-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EnConstruccion],
  template: `
    <div class="page">
      <app-page-header eyebrow="Reporte" titulo="Ficha del inmueble" />
      <app-en-construccion [fase]="8" titulo="Ficha imprimible" [items]="['Hoja @media print A4', 'Botón Imprimir / Guardar PDF']" />
    </div>
  `,
})
export class FichaPage {
  readonly id = input.required<string>();
}
