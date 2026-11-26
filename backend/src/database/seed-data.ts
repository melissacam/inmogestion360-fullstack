/**
 * Datos semilla realistas (Ecuador). Cédulas, teléfonos y correos son ficticios.
 * Imágenes: Unsplash (URL externas). El estado `inactivo` de la Fase 1 pasa a `mantenimiento` (RF-17).
 */
import type { EstadoVisita } from '../common/dominio.js';

const img = (id: string) => `https://images.unsplash.com/photo-${id}?w=1200&q=80`;

/** URL rota A PROPÓSITO (responde 404) para demostrar la directiva appImgFallback del frontend. */
export const URL_ROTA = 'https://images.unsplash.com/photo-0000000000000-inmogestion-rota?w=1200&q=80';

const galeria = (...items: [string, string][]) => items.map(([url, descripcion], orden) => ({ url, descripcion, orden }));

// ───────────── Oficinas (4 cantones) ─────────────
export const oficinas = [
  {
    codigo: 'OF-MCH', nombre: 'InmoGestión Machala', ciudad: 'Machala', canton: 'Machala',
    direccion: 'Av. 25 de Junio y Guayas, Edif. Torre Azul, piso 3', telefono: '072930450',
    email: 'machala@inmogestion360.ec', responsable: 'Ing. Patricia Valarezo',
  },
  {
    codigo: 'OF-PSJ', nombre: 'InmoGestión Pasaje', ciudad: 'Pasaje', canton: 'Pasaje',
    direccion: 'Calle Bolívar 412 y Ochoa León', telefono: '072915320',
    email: 'pasaje@inmogestion360.ec', responsable: 'Lcdo. Fernando Encalada',
  },
  {
    codigo: 'OF-GYE', nombre: 'InmoGestión Guayaquil', ciudad: 'Guayaquil', canton: 'Guayaquil',
    direccion: 'Av. Francisco de Orellana, Edif. World Trade Center, Torre B, of. 1204', telefono: '042630980',
    email: 'guayaquil@inmogestion360.ec', responsable: 'Arq. Mónica Icaza',
  },
  {
    codigo: 'OF-CUE', nombre: 'InmoGestión Cuenca', ciudad: 'Cuenca', canton: 'Cuenca',
    direccion: 'Av. Remigio Crespo Toral 3-45 y Av. Solano', telefono: '072885610',
    email: 'cuenca@inmogestion360.ec', responsable: 'Ing. Juan Pablo Cordero',
  },
] as const;

// ───────────── Propietarios (6) ─────────────
export const propietarios = [
  { clave: 'P1', cedula: '0702345671', nombres: 'María Fernanda', apellidos: 'Aguilar Romero', telefono: '0987654321', email: 'mf.aguilar@correo.ec', direccion: 'Cdla. Las Brisas, Mz. 4 V. 12, Machala' },
  { clave: 'P2', cedula: '0703456782', nombres: 'Carlos Andrés', apellidos: 'Espinoza Loayza', telefono: '0991122334', email: 'carlos.espinoza@correo.ec', direccion: 'Calle Rocafuerte 1820 y Junín, Machala' },
  { clave: 'P3', cedula: '0704567893', nombres: 'Rosa Elena', apellidos: 'Cabrera Ordóñez', telefono: '0982233445', email: 'rosa.cabrera@correo.ec', direccion: 'Av. Quito 315 y 9 de Octubre, Pasaje' },
  { clave: 'P4', cedula: '0912345674', nombres: 'Jorge Luis', apellidos: 'Villacís Mendoza', telefono: '0993344556', email: 'jvillacis@correo.ec', direccion: 'Urdesa Central, Av. Víctor Emilio Estrada 812, Guayaquil' },
  { clave: 'P5', cedula: '0923456785', nombres: 'Ana Lucía', apellidos: 'Moreira Baquerizo', telefono: '0984455667', email: 'ana.moreira@correo.ec', direccion: 'Urb. Puerto Azul, Mz. C-12, Vía a la Costa, Guayaquil' },
  { clave: 'P6', cedula: '0102345676', nombres: 'Diego Sebastián', apellidos: 'Vintimilla Crespo', telefono: '0995566778', email: 'dvintimilla@correo.ec', direccion: 'Av. Ordóñez Lasso 4-120, Cuenca' },
] as const;

// ───────────── Clientes (8) ─────────────
export const clientes = [
  { clave: 'C1', cedula: '0705678904', nombres: 'Luis Alberto', apellidos: 'Romero Pineda', telefono: '0981234567', email: 'luis.romero@correo.ec', preferencias: { tipos: ['casa'], ciudades: ['Machala'], modalidad: 'venta', presupuestoMax: 150000, notas: 'Busca casa con patio para sus hijos' } },
  { clave: 'C2', cedula: '0706789015', nombres: 'Gabriela Sofía', apellidos: 'Jaramillo Ruiz', telefono: '0972345678', email: 'gabriela.jaramillo@correo.ec', preferencias: { tipos: ['departamento'], ciudades: ['Cuenca'], modalidad: 'alquiler', presupuestoMax: 700, notas: '' } },
  { clave: 'C3', cedula: '0934567896', nombres: 'Andrés Felipe', apellidos: 'Cedeño Vera', telefono: '0963456789', email: 'andres.cedeno@correo.ec', preferencias: { tipos: ['villa'], ciudades: ['Guayaquil'], modalidad: 'venta', presupuestoMax: 320000, notas: 'Imprescindible piscina' } },
  { clave: 'C4', cedula: '0945678907', nombres: 'Valeria Monserrate', apellidos: 'Zambrano Álava', telefono: '0954567890', email: 'valeria.zambrano@correo.ec', preferencias: { tipos: ['local'], ciudades: ['Guayaquil', 'Machala'], modalidad: 'alquiler', presupuestoMax: 2000, notas: 'Para cafetería' } },
  { clave: 'C5', cedula: '0113456787', nombres: 'Paúl Esteban', apellidos: 'Ochoa Malo', telefono: '0945678901', email: 'paul.ochoa@correo.ec', preferencias: { tipos: ['oficina'], ciudades: ['Cuenca'], modalidad: null, presupuestoMax: null, notas: 'Estudio contable, 8 puestos' } },
  { clave: 'C6', cedula: '0707890126', nombres: 'Daniela Patricia', apellidos: 'Sánchez Feijóo', telefono: '0936789012', email: 'daniela.sanchez@correo.ec', preferencias: null },
  { clave: 'C7', cedula: '0956789018', nombres: 'Ricardo José', apellidos: 'Plaza Arosemena', telefono: '0927890123', email: 'ricardo.plaza@correo.ec', preferencias: { tipos: ['oficina', 'local'], ciudades: ['Guayaquil'], modalidad: 'alquiler', presupuestoMax: 1500, notas: '' } },
  { clave: 'C8', cedula: '0124567898', nombres: 'Karla Estefanía', apellidos: 'Peña Vázquez', telefono: '0918901234', email: 'karla.pena@correo.ec', preferencias: { tipos: ['departamento', 'casa'], ciudades: ['Cuenca', 'Machala'], modalidad: 'ambas', presupuestoMax: 110000, notas: '' } },
] as const;

// ───────────── Inmuebles (18) ─────────────
// prop = clave de propietario; resp / llaves = código de oficina.
export const inmuebles = [
  // Casas (5) — 3+ en Machala disponibles en venta entre 60.000 y 180.000
  {
    prop: 'P1', resp: 'OF-MCH', llaves: null,
    data: {
      referencia: 'INM-MCH-001', tipo: 'casa', superficie: 140, direccion: 'Cdla. Las Brisas, Mz. 7 V. 3', ciudad: 'Machala', canton: 'Machala', zona: 'Las Brisas',
      descripcion: 'Casa de una planta en ciudadela cerrada, con patio posterior y cerramiento.', estado: 'disponible', modalidad: 'venta', precio: { venta: 78000 },
      imagenPrincipal: img('1568605114967-8130f3a36994'),
      galeria: galeria([img('1484154218962-a197022b5858'), 'Cocina'], [img('1505691938895-1758d7feb511'), 'Dormitorio principal'], [img('1552321554-5fefe8c9ef14'), 'Baño']),
      habitaciones: 3, banos: 2, plantas: 1, garaje: true, patio: true,
    },
  },
  {
    prop: 'P2', resp: 'OF-MCH', llaves: null,
    data: {
      referencia: 'INM-MCH-002', tipo: 'casa', superficie: 210, direccion: 'Av. Las Palmeras y 5ta Oeste', ciudad: 'Machala', canton: 'Machala', zona: 'La Primavera',
      descripcion: 'Casa de dos plantas, amplia sala-comedor, estudio y terraza.', estado: 'disponible', modalidad: 'venta', precio: { venta: 125000 },
      imagenPrincipal: img('1570129477492-45c003edd2be'),
      galeria: galeria([img('1600607687939-ce8a6c25118c'), 'Sala'], [URL_ROTA, 'Fachada (imagen no disponible)'], [img('1556909114-f6e7ad7d3136'), 'Cocina abierta'], [img('1540518614846-7eded433c457'), 'Dormitorio']),
      habitaciones: 4, banos: 3, plantas: 2, garaje: true, patio: true,
    },
  },
  {
    prop: 'P1', resp: 'OF-MCH', llaves: 'OF-PSJ',
    data: {
      referencia: 'INM-MCH-003', tipo: 'casa', superficie: 260, direccion: 'Malecón de Puerto Bolívar, calle Gonzalo Córdova', ciudad: 'Machala', canton: 'Machala', zona: 'Puerto Bolívar',
      descripcion: 'Casa esquinera con vista al estero, ideal para familia grande o casa de huéspedes.', estado: 'disponible', modalidad: 'ambas', precio: { venta: 168000, alquilerMensual: 950 },
      imagenPrincipal: img('1564013799919-ab600027ffc6'),
      galeria: galeria([img('1493809842364-78817add7ffb'), 'Sala'], [img('1586023492125-27b2c045efd7'), 'Comedor'], [img('1600210492486-724fe5c67fb0'), 'Área social']),
      habitaciones: 5, banos: 4, plantas: 2, garaje: true, patio: false,
    },
  },
  {
    prop: 'P3', resp: 'OF-PSJ', llaves: 'OF-MCH',
    data: {
      referencia: 'INM-PSJ-001', tipo: 'casa', superficie: 120, direccion: 'Calle Rocafuerte 210 y Bolívar', ciudad: 'Pasaje', canton: 'Pasaje', zona: 'Centro',
      descripcion: 'Casa céntrica, a dos cuadras del parque central.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 380 },
      imagenPrincipal: img('1580587771525-78b9dba3b914'),
      galeria: galeria([img('1560185007-cde436f6a4d0'), 'Sala'], [img('1505691938895-1758d7feb511'), 'Dormitorio']),
      habitaciones: 3, banos: 1, plantas: 1, garaje: false, patio: true,
    },
  },
  {
    prop: 'P2', resp: 'OF-MCH', llaves: null,
    data: {
      referencia: 'INM-MCH-004', tipo: 'casa', superficie: 175, direccion: 'Urb. Unioro, Mz. 12 V. 8', ciudad: 'Machala', canton: 'Machala', zona: 'Unioro',
      descripcion: 'Casa vendida en el último trimestre (se conserva como histórico).', estado: 'vendido', modalidad: 'venta', precio: { venta: 92000 },
      imagenPrincipal: img('1576941089067-2de3c901e126'),
      galeria: galeria([img('1484154218962-a197022b5858'), 'Cocina'], [img('1540518614846-7eded433c457'), 'Dormitorio']),
      habitaciones: 3, banos: 2, plantas: 2, garaje: true, patio: true,
    },
  },

  // Villas (3) — todas en Guayaquil, superficies y equipamientos distintos
  {
    prop: 'P5', resp: 'OF-GYE', llaves: null,
    data: {
      referencia: 'INM-GYE-001', tipo: 'villa', superficie: 320, direccion: 'Urb. Puerto Azul, Mz. F-4, km 10,5 Vía a la Costa', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Vía a la Costa',
      descripcion: 'Villa con piscina, BBQ y jardín en urbanización con seguridad 24 h.', estado: 'disponible', modalidad: 'venta', precio: { venta: 285000 },
      imagenPrincipal: img('1512917774080-9991f1c4c750'),
      galeria: galeria([img('1613977257363-707ba9348227'), 'Piscina'], [img('1600566753190-17f0baa2a6c3'), 'Sala'], [img('1556909114-f6e7ad7d3136'), 'Cocina'], [img('1505691938895-1758d7feb511'), 'Suite principal']),
      superficieParcela: 600, urbanizacion: 'Puerto Azul', habitaciones: 4, banos: 4, cocinas: 2, equipamiento: ['piscina', 'jardin', 'seguridad_24h', 'bbq'],
    },
  },
  {
    prop: 'P4', resp: 'OF-GYE', llaves: null,
    data: {
      referencia: 'INM-GYE-002', tipo: 'villa', superficie: 240, direccion: 'Urb. Los Ceibos Norte, calle 5ta y Av. del Bombero', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Los Ceibos',
      descripcion: 'Villa familiar con jardín amplio y área social cubierta.', estado: 'disponible', modalidad: 'ambas', precio: { venta: 210000, alquilerMensual: 1600 },
      imagenPrincipal: img('1613490493576-7fde63acd811'),
      galeria: galeria([img('1600596542815-ffad4c1539a9'), 'Fachada'], [img('1493809842364-78817add7ffb'), 'Sala'], [img('1552321554-5fefe8c9ef14'), 'Baño']),
      superficieParcela: 420, urbanizacion: 'Los Ceibos Norte', habitaciones: 4, banos: 3, cocinas: 1, equipamiento: ['jardin', 'seguridad_24h', 'area_social'],
    },
  },
  {
    prop: 'P5', resp: 'OF-GYE', llaves: 'OF-MCH',
    data: {
      referencia: 'INM-GYE-003', tipo: 'villa', superficie: 180, direccion: 'Urb. Belo Horizonte, Mz. 22, km 12 Vía a la Costa', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Vía a la Costa',
      descripcion: 'Villa compacta con piscina y terraza, ideal para pareja joven.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 1200 },
      imagenPrincipal: img('1605276374104-dee2a0ed3cd6'),
      galeria: galeria([img('1599809275671-b5942cabc7a2'), 'Exterior'], [img('1600210492486-724fe5c67fb0'), 'Área social']),
      superficieParcela: 300, urbanizacion: 'Belo Horizonte', habitaciones: 3, banos: 2, cocinas: 1, equipamiento: ['piscina', 'terraza', 'seguridad_24h'],
    },
  },

  // Departamentos (4)
  {
    prop: 'P6', resp: 'OF-CUE', llaves: null,
    data: {
      referencia: 'INM-CUE-001', tipo: 'departamento', superficie: 85, direccion: 'Av. Solano 2-45 y Av. 12 de Abril', ciudad: 'Cuenca', canton: 'Cuenca', zona: 'El Ejido',
      descripcion: 'Departamento amoblado a pasos del río Tomebamba.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 450 },
      imagenPrincipal: img('1502672260266-1c1ef2d93688'),
      galeria: galeria([img('1522708323590-d24dbb6b0267'), 'Sala'], [img('1540518614846-7eded433c457'), 'Dormitorio']),
      piso: 3, habitaciones: 2, banos: 1, ascensor: true, alicuota: 45,
    },
  },
  {
    prop: 'P6', resp: 'OF-CUE', llaves: 'OF-GYE',
    data: {
      referencia: 'INM-CUE-002', tipo: 'departamento', superficie: 110, direccion: 'Av. Ordóñez Lasso, Edif. Puertas del Sol, dpto. 6B', ciudad: 'Cuenca', canton: 'Cuenca', zona: 'Puertas del Sol',
      descripcion: 'Departamento con balcón y vista a las montañas, parqueadero cubierto.', estado: 'disponible', modalidad: 'ambas', precio: { venta: 98000, alquilerMensual: 620 },
      imagenPrincipal: img('1560448204-e02f11c3d0e2'),
      galeria: galeria([img('1600607687939-ce8a6c25118c'), 'Sala'], [img('1484154218962-a197022b5858'), 'Cocina'], [img('1552321554-5fefe8c9ef14'), 'Baño']),
      piso: 6, habitaciones: 3, banos: 2, ascensor: true, alicuota: 70,
    },
  },
  {
    prop: 'P4', resp: 'OF-GYE', llaves: null,
    data: {
      referencia: 'INM-GYE-004', tipo: 'departamento', superficie: 95, direccion: 'Puerto Santa Ana, Edif. The Point, piso 14', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Puerto Santa Ana',
      descripcion: 'Departamento frente al río Guayas, con gimnasio y piscina comunal.', estado: 'reservado', modalidad: 'venta', precio: { venta: 145000 },
      imagenPrincipal: img('1545324418-cc1a3fa10c00'),
      galeria: galeria([img('1522708323590-d24dbb6b0267'), 'Sala'], [img('1505691938895-1758d7feb511'), 'Dormitorio']),
      piso: 14, habitaciones: 2, banos: 2, ascensor: true, alicuota: 120,
    },
  },
  {
    prop: 'P2', resp: 'OF-MCH', llaves: null,
    data: {
      referencia: 'INM-MCH-005', tipo: 'departamento', superficie: 70, direccion: 'Calle Sucre 840 y Páez', ciudad: 'Machala', canton: 'Machala', zona: 'Centro',
      descripcion: 'Departamento céntrico, actualmente alquilado.', estado: 'alquilado', modalidad: 'alquiler', precio: { alquilerMensual: 350 },
      imagenPrincipal: img('1536376072261-38c75010e6c9'),
      galeria: galeria([img('1560185007-cde436f6a4d0'), 'Sala'], [img('1540518614846-7eded433c457'), 'Dormitorio']),
      piso: 2, habitaciones: 2, banos: 1, ascensor: false, alicuota: 0,
    },
  },

  // Locales comerciales (3)
  {
    prop: 'P1', resp: 'OF-MCH', llaves: null,
    data: {
      referencia: 'INM-MCH-006', tipo: 'local', superficie: 60, direccion: 'Av. 25 de Junio 1104 y Colón', ciudad: 'Machala', canton: 'Machala', zona: 'Centro',
      descripcion: 'Local esquinero en la avenida más comercial de Machala.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 900 },
      imagenPrincipal: img('1604014237800-1c9102c219da'),
      galeria: galeria([img('1441986300917-64674bd600d8'), 'Interior'], [img('1567401893414-76b7b1e5a7a5'), 'Vitrina']),
      numeroAccesos: 2, acondicionamiento: 'completo', vitrina: true, banos: 1,
    },
  },
  {
    prop: 'P4', resp: 'OF-GYE', llaves: null,
    data: {
      referencia: 'INM-GYE-005', tipo: 'local', superficie: 150, direccion: 'Av. San Jorge y calle 3ra, Kennedy', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Kennedy',
      descripcion: 'Local de doble altura con mezzanine, apto para restaurante.', estado: 'disponible', modalidad: 'ambas', precio: { venta: 180000, alquilerMensual: 1800 },
      imagenPrincipal: img('1555529669-e69e7aa0ba9a'),
      galeria: galeria([img('1604328698692-f76ea9498e76'), 'Fachada'], [img('1528698827591-e19ccd7bc23d'), 'Interior'], [img('1441986300917-64674bd600d8'), 'Salón']),
      numeroAccesos: 3, acondicionamiento: 'parcial', vitrina: true, banos: 2,
    },
  },
  {
    prop: 'P3', resp: 'OF-PSJ', llaves: null,
    data: {
      referencia: 'INM-PSJ-002', tipo: 'local', superficie: 45, direccion: 'Av. Quito y Juan Montalvo', ciudad: 'Pasaje', canton: 'Pasaje', zona: 'Centro',
      descripcion: 'Local pequeño retirado temporalmente de la oferta.', estado: 'mantenimiento', modalidad: 'venta', precio: { venta: 65000 },
      imagenPrincipal: img('1567401893414-76b7b1e5a7a5'),
      galeria: galeria([img('1604014237800-1c9102c219da'), 'Exterior'], [img('1528698827591-e19ccd7bc23d'), 'Interior']),
      numeroAccesos: 1, acondicionamiento: 'sin_acondicionar', vitrina: false, banos: 0,
    },
  },

  // Espacios de oficina (3)
  {
    prop: 'P4', resp: 'OF-GYE', llaves: null,
    data: {
      referencia: 'INM-GYE-006', tipo: 'oficina', superficie: 120, direccion: 'Av. Joaquín Orrantia, Edif. Executive Center, piso 8', ciudad: 'Guayaquil', canton: 'Guayaquil', zona: 'Kennedy Norte',
      descripcion: 'Oficina corporativa con recepción, dos salas y vista a la ciudad.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 1100 },
      imagenPrincipal: img('1497366216548-37526070297c'),
      galeria: galeria([img('1497366811353-6870744d04b2'), 'Área de trabajo'], [img('1556761175-5973dc0f32e7'), 'Sala de reuniones'], [img('1497215728101-856f4ea42174'), 'Recepción']),
      puestosTrabajo: 14, salasReunion: 2, parqueaderos: 3, amoblada: true,
    },
  },
  {
    prop: 'P6', resp: 'OF-CUE', llaves: null,
    data: {
      referencia: 'INM-CUE-003', tipo: 'oficina', superficie: 75, direccion: 'Av. Remigio Crespo y Agustín Cueva, Edif. Atlantis, of. 402', ciudad: 'Cuenca', canton: 'Cuenca', zona: 'Remigio Crespo',
      descripcion: 'Oficina luminosa para estudio profesional, con parqueadero.', estado: 'disponible', modalidad: 'ambas', precio: { venta: 120000, alquilerMensual: 850 },
      imagenPrincipal: img('1524758631624-e2822e304c36'),
      galeria: galeria([img('1497366754035-f200968a6e72'), 'Área abierta'], [img('1462826303086-329426d1aef5'), 'Sala de reuniones']),
      puestosTrabajo: 8, salasReunion: 1, parqueaderos: 1, amoblada: false,
    },
  },
  {
    prop: 'P2', resp: 'OF-MCH', llaves: 'OF-PSJ',
    data: {
      referencia: 'INM-MCH-007', tipo: 'oficina', superficie: 50, direccion: 'Calle Guayas 617 y Bolívar, Edif. Machala Plaza, of. 201', ciudad: 'Machala', canton: 'Machala', zona: 'Centro',
      descripcion: 'Oficina pequeña para consultorio o asesoría.', estado: 'disponible', modalidad: 'alquiler', precio: { alquilerMensual: 520 },
      imagenPrincipal: img('1527192491265-7e15c55b1ed2'),
      galeria: galeria([img('1497366811353-6870744d04b2'), 'Interior'], [img('1497215728101-856f4ea42174'), 'Recepción']),
      puestosTrabajo: 4, salasReunion: 0, parqueaderos: 1, amoblada: true,
    },
  },
] as const;

// ───────────── Visitas (15) ─────────────
// dia = desplazamiento en días respecto a HOY (hora de Ecuador) → las futuras siguen siendo futuras al re-sembrar.
interface VisitaSemilla {
  inm: string;
  cli: string;
  dia: number;
  hora: string;
  estado: EstadoVisita;
  comentario?: string;
  calificacion?: number;
  motivo?: string;
  /** Para reprogramadas: franja original. */
  desde?: { dia: number; hora: string };
}

export const visitas: VisitaSemilla[] = [
  { inm: 'INM-MCH-002', cli: 'C1', dia: 3, hora: '10:00', estado: 'programada', comentario: 'Segunda visita, viene con su esposa' },
  { inm: 'INM-MCH-002', cli: 'C6', dia: 3, hora: '11:00', estado: 'programada' },
  { inm: 'INM-MCH-002', cli: 'C1', dia: -10, hora: '09:30', estado: 'realizada', calificacion: 4, comentario: 'Le gustó la distribución y el estudio; pide revisar el precio.' },
  { inm: 'INM-MCH-001', cli: 'C1', dia: -6, hora: '15:00', estado: 'realizada', calificacion: 3, comentario: 'Zona tranquila, pero la cocina necesita remodelación.' },
  { inm: 'INM-MCH-003', cli: 'C1', dia: 5, hora: '16:00', estado: 'reprogramada', desde: { dia: 2, hora: '16:00' }, motivo: 'El propietario no podía entregar las llaves ese día' },
  { inm: 'INM-GYE-001', cli: 'C3', dia: -4, hora: '10:30', estado: 'realizada', calificacion: 5, comentario: 'Encantado con la piscina y el área BBQ; quiere volver con su familia.' },
  { inm: 'INM-GYE-001', cli: 'C3', dia: 7, hora: '10:30', estado: 'programada', comentario: 'Visita con la familia' },
  { inm: 'INM-GYE-002', cli: 'C3', dia: -2, hora: '14:00', estado: 'cancelada', motivo: 'El cliente viajó por trabajo' },
  // Pendiente de cierre: su día ya pasó y sigue activa → permite demostrar «Marcar como realizada».
  { inm: 'INM-CUE-001', cli: 'C2', dia: -1, hora: '09:00', estado: 'programada' },
  { inm: 'INM-CUE-002', cli: 'C2', dia: -8, hora: '17:00', estado: 'realizada', calificacion: 4, comentario: 'Buena luz natural; el ascensor es algo lento.' },
  { inm: 'INM-GYE-005', cli: 'C4', dia: 4, hora: '11:30', estado: 'reprogramada', desde: { dia: 1, hora: '11:30' }, motivo: 'Cliente solicitó cambio por reunión' },
  { inm: 'INM-MCH-006', cli: 'C4', dia: -15, hora: '12:00', estado: 'cancelada', motivo: 'La clienta encontró otro local' },
  { inm: 'INM-CUE-003', cli: 'C5', dia: 6, hora: '08:30', estado: 'programada' },
  { inm: 'INM-GYE-006', cli: 'C7', dia: 2, hora: '15:30', estado: 'reprogramada', desde: { dia: 1, hora: '09:00' }, motivo: 'Oficina ocupada por mantenimiento' },
  { inm: 'INM-MCH-004', cli: 'C6', dia: -30, hora: '10:00', estado: 'realizada', calificacion: 5, comentario: 'Decidió comprar; firmó promesa de compraventa.' },
];

// ───────────── Usuarios (Fase 2) ─────────────
// Correos ficticios. Las contraseñas NO están en el código: se leen de backend/.env
// (SEED_PASSWORD_ADMIN / SEED_PASSWORD_AGENTE / SEED_PASSWORD_ARRENDATARIO). Los arrendatarios
// se enlazan con su registro de arrendatario en la Fase C.
export const usuarios = [
  { email: 'admin@inmogestion360.ec', nombres: 'Carolina Maldonado Ríos', rol: 'admin' },
  { email: 'gerencia@inmogestion360.ec', nombres: 'Esteban Ordóñez Vega', rol: 'admin' },
  { email: 'agente.machala@inmogestion360.ec', nombres: 'Andrea Salazar Cun', rol: 'agente', oficina: 'OF-MCH' },
  { email: 'agente.guayaquil@inmogestion360.ec', nombres: 'Daniel Mera Quiñónez', rol: 'agente', oficina: 'OF-GYE' },
  { email: 'arrendatario1@inmogestion360.ec', nombres: 'Lucía Torres Aguirre', rol: 'arrendatario' },
  { email: 'arrendatario2@inmogestion360.ec', nombres: 'Mateo Rivas Calle', rol: 'arrendatario' },
] as const;
