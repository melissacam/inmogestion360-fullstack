/** Respuesta de GET /api/estadisticas (respaldo/validación del dashboard). */
export interface Conteo {
  clave: string;
  total: number;
  disponibles?: number;
}

export interface Estadisticas {
  generadoEn: string;
  inmuebles: {
    total: number;
    disponibles: number;
    enVenta: number;
    enAlquiler: number;
    superficieTotal: number;
    porCiudad: Conteo[];
    porTipo: Conteo[];
    porEstado: Conteo[];
    porModalidad: Conteo[];
  };
  visitas: { total: number; proximas: number; porEstado: Conteo[] };
  porOficina: {
    oficinaId: string;
    codigo: string;
    nombre: string;
    ciudad: string;
    inmuebles: number;
    disponibles: number;
    llavesCustodiadas: number;
    visitas: number;
    visitasActivas: number;
  }[];
}
