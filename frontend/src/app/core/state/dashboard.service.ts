import { Injectable, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EstadisticasApi } from '../api/recursos.api';
import { ESTADOS_VISITA, ETIQUETA_ESTADO_VISITA, ETIQUETA_TIPO, TIPOS_INMUEBLE, type Estadisticas, type EstadoVisita, type TipoInmueble } from '../models';
import { AgendaService } from './agenda.service';
import { DatosService } from './datos.service';

const porTexto = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' });

export interface Kpi {
  readonly id: 'total' | 'disponibles' | 'venta' | 'alquiler' | 'visitas' | 'proximas';
  readonly etiqueta: string;
  readonly valor: number;
  readonly detalle: string;
}

export interface FilaComparacion {
  readonly indicador: string;
  readonly dashboard: number;
  readonly servidor: number;
}

/**
 * Indicadores y series del dashboard (RF-08). Todo es `computed()` sobre los stores:
 * cualquier alta/edición/baja (inmuebles, oficinas, visitas) los recalcula al instante,
 * y los gráficos reciben la serie nueva y hacen `chart.update()`.
 * Las definiciones coinciden con las de GET /api/estadisticas (ver INFORME_TECNICO §2.6),
 * y `compararConServidor()` lo verifica.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly datos = inject(DatosService);
  private readonly agenda = inject(AgendaService);
  private readonly api = inject(EstadisticasApi);

  readonly listo = computed(() => this.datos.inmuebles.cargado() && this.datos.visitas.cargado() && this.datos.oficinas.cargado());

  // ── KPI (etiquetas inequívocas acordadas) ──
  readonly kpis = computed<Kpi[]>(() => {
    const inm = this.datos.inmuebles.items();
    const disp = inm.filter((i) => i.estado === 'disponible');
    const enVenta = inm.filter((i) => i.modalidad !== 'alquiler');
    const enAlquiler = inm.filter((i) => i.modalidad !== 'venta');
    const v = this.agenda.resumen();
    const activas = v.porEstado.programada + v.porEstado.reprogramada;
    return [
      { id: 'total', etiqueta: 'Total inmuebles', valor: inm.length, detalle: `en ${this.datos.oficinas.total()} oficinas` },
      { id: 'disponibles', etiqueta: 'Disponibles', valor: disp.length, detalle: `de ${inm.length} inmuebles` },
      { id: 'venta', etiqueta: 'Disponibles en venta', valor: disp.filter((i) => i.modalidad !== 'alquiler').length, detalle: `de ${enVenta.length} en venta (incl. ambas)` },
      { id: 'alquiler', etiqueta: 'Disponibles en alquiler', valor: disp.filter((i) => i.modalidad !== 'venta').length, detalle: `de ${enAlquiler.length} en alquiler (incl. ambas)` },
      { id: 'visitas', etiqueta: 'Visitas registradas', valor: v.total, detalle: `${v.porEstado.realizada} realizadas · ${v.porEstado.cancelada} canceladas` },
      { id: 'proximas', etiqueta: 'Visitas próximas', valor: v.proximas, detalle: `de ${activas} activas${v.porCerrar ? ` · ${v.porCerrar} por cerrar` : ''}` },
    ];
  });

  // ── 1. Inmuebles por ciudad (total y disponibles) — orden: total desc, ciudad asc ──
  readonly porCiudad = computed(() => {
    const mapa = new Map<string, { total: number; disponibles: number }>();
    for (const i of this.datos.inmuebles.items()) {
      const c = mapa.get(i.ciudad) ?? { total: 0, disponibles: 0 };
      mapa.set(i.ciudad, { total: c.total + 1, disponibles: c.disponibles + (i.estado === 'disponible' ? 1 : 0) });
    }
    return [...mapa.entries()].map(([ciudad, c]) => ({ ciudad, ...c })).sort((a, b) => b.total - a.total || porTexto(a.ciudad, b.ciudad));
  });

  // ── 2. Inmuebles por tipo (los 5 tipos, también con 0) ──
  readonly porTipo = computed(() => {
    const conteo = new Map<TipoInmueble, number>(TIPOS_INMUEBLE.map((t) => [t, 0]));
    for (const i of this.datos.inmuebles.items()) conteo.set(i.tipo, (conteo.get(i.tipo) ?? 0) + 1);
    return TIPOS_INMUEBLE.map((tipo) => ({ tipo, etiqueta: ETIQUETA_TIPO[tipo], total: conteo.get(tipo) ?? 0 }));
  });

  // ── 3. Visitas por estado (orden del ciclo de vida) ──
  readonly visitasPorEstado = computed(() => {
    const r = this.agenda.resumen();
    return ESTADOS_VISITA.map((estado) => ({ estado, etiqueta: ETIQUETA_ESTADO_VISITA[estado], total: r.porEstado[estado] }));
  });

  // ── 4. Indicadores por oficina ──
  /**
   * - inmuebles: de los que es oficina responsable;
   * - llaves: inmuebles cuyas llaves custodia (oficinaLlavesId, o la responsable si no hay otra);
   * - visitas: visitas a inmuebles de los que es responsable (las de inmuebles eliminados no cuentan).
   */
  readonly porOficina = computed(() => {
    const inmuebles = this.datos.inmuebles.items();
    const responsablePorInmueble = new Map(inmuebles.map((i) => [i._id, i.oficinaResponsableId] as const));
    const visitas = new Map<string, { total: number; activas: number }>();
    for (const f of this.agenda.filas()) {
      const of = responsablePorInmueble.get(f.v.inmuebleId);
      if (!of) continue;
      const c = visitas.get(of) ?? { total: 0, activas: 0 };
      visitas.set(of, { total: c.total + 1, activas: c.activas + (f.activa ? 1 : 0) });
    }
    return this.datos.oficinas.items().map((o) => ({
      id: o._id,
      codigo: o.codigo,
      nombre: o.nombre,
      ciudad: o.ciudad,
      inmuebles: inmuebles.filter((i) => i.oficinaResponsableId === o._id).length,
      disponibles: inmuebles.filter((i) => i.oficinaResponsableId === o._id && i.estado === 'disponible').length,
      llaves: inmuebles.filter((i) => (i.oficinaLlavesId || i.oficinaResponsableId) === o._id).length,
      visitas: visitas.get(o._id)?.total ?? 0,
      visitasActivas: visitas.get(o._id)?.activas ?? 0,
    }));
  });

  // ── Próximas visitas (las 5 siguientes) ──
  readonly proximasVisitas = computed(() => this.agenda.filas().filter((f) => f.proxima).slice(0, 5));

  /**
   * Compara lo que muestra el dashboard (calculado en el navegador) con la agregación
   * `$facet` del backend. Devuelve una fila por indicador; `dashboard === servidor` si coinciden.
   */
  async compararConServidor(): Promise<FilaComparacion[]> {
    const s: Estadisticas = await firstValueFrom(this.api.obtener());
    const k = Object.fromEntries(this.kpis().map((x) => [x.id, x.valor]));
    const de = (lista: { clave: string; total: number }[], clave: string) => lista.find((c) => c.clave === clave)?.total ?? 0;
    const filas: FilaComparacion[] = [
      { indicador: 'Total inmuebles', dashboard: k['total'], servidor: s.inmuebles.total },
      { indicador: 'Disponibles', dashboard: k['disponibles'], servidor: s.inmuebles.disponibles },
      { indicador: 'Disponibles en venta', dashboard: k['venta'], servidor: s.inmuebles.enVenta },
      { indicador: 'Disponibles en alquiler', dashboard: k['alquiler'], servidor: s.inmuebles.enAlquiler },
      { indicador: 'Visitas registradas', dashboard: k['visitas'], servidor: s.visitas.total },
      { indicador: 'Visitas próximas', dashboard: k['proximas'], servidor: s.visitas.proximas },
    ];
    const ciudades = new Set([...this.porCiudad().map((c) => c.ciudad), ...s.inmuebles.porCiudad.map((c) => c.clave)]);
    for (const c of ciudades) filas.push({ indicador: `Ciudad · ${c}`, dashboard: this.porCiudad().find((x) => x.ciudad === c)?.total ?? 0, servidor: de(s.inmuebles.porCiudad, c) });
    for (const t of this.porTipo()) filas.push({ indicador: `Tipo · ${t.etiqueta}`, dashboard: t.total, servidor: de(s.inmuebles.porTipo, t.tipo) });
    for (const e of this.visitasPorEstado()) filas.push({ indicador: `Visitas · ${e.etiqueta}`, dashboard: e.total, servidor: de(s.visitas.porEstado, e.estado as EstadoVisita) });
    for (const o of this.porOficina()) {
      const so = s.porOficina.find((x) => String(x.oficinaId) === o.id);
      filas.push(
        { indicador: `${o.codigo} · inmuebles`, dashboard: o.inmuebles, servidor: so?.inmuebles ?? 0 },
        { indicador: `${o.codigo} · llaves`, dashboard: o.llaves, servidor: so?.llavesCustodiadas ?? 0 },
        { indicador: `${o.codigo} · visitas`, dashboard: o.visitas, servidor: so?.visitas ?? 0 },
      );
    }
    return filas;
  }
}
