/**
 * Pruebas e2e de la Fase A (Vitest + supertest) contra la app NestJS completa y la base de `backend/.env`.
 * Sólo lectura: no modifican datos (requieren la semilla cargada: `npm run seed`).
 * Las rutas protegidas se llaman con el token del administrador de la semilla (contraseña tomada de .env).
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/configurar-app.js';

const CAMPOS_ERROR = ['statusCode', 'error', 'code', 'message', 'path', 'timestamp'];

describe('API InmoGestión 360 (e2e · Fase A)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());
  let token = '';
  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configurarApp(modulo.createNestApplication()) as INestApplication<App>;
    await app.init();
    const r = await api().post('/api/v1/auth/login').send({ email: 'admin@inmogestion360.ec', password: process.env.SEED_PASSWORD_ADMIN });
    token = r.body.data.accessToken;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/health → 200 con la base conectada', async () => {
    const r = await api().get('/api/v1/health').expect(200);
    expect(r.body.data).toMatchObject({ status: 'ok', db: 'conectado', base: 'inmogestion360_fs' });
  });

  it('Swagger publica el documento OpenAPI con Bearer JWT', async () => {
    const r = await api().get('/api/docs/json').expect(200);
    expect(r.body.info.title).toContain('InmoGestión 360');
    expect(Object.keys(r.body.paths)).toContain('/api/v1/inmuebles');
    expect(r.body.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' });
  });

  it('listados paginados en el servidor: { data, meta }', async () => {
    const r = await api().get('/api/v1/inmuebles?page=2&limit=5&sort=referencia:asc').expect(200);
    expect(r.body.data).toHaveLength(5);
    expect(r.body.meta).toMatchObject({ page: 2, limit: 5 });
    expect(r.body.meta.totalPages).toBe(Math.ceil(r.body.meta.total / 5));
    const refs = r.body.data.map((i: { referencia: string }) => i.referencia);
    expect(refs).toEqual([...refs].sort((a: string, b: string) => a.localeCompare(b)));
  });

  it('filtros y búsqueda libre (q) en el servidor', async () => {
    const r = await api().get('/api/v1/inmuebles?tipo=casa&ciudad=machala&limit=100').expect(200);
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(r.body.data.every((i: { tipo: string; ciudad: string }) => i.tipo === 'casa' && i.ciudad === 'Machala')).toBe(true);
  });

  it('ValidationPipe: parámetro no permitido → 400 con el formato común', async () => {
    const r = await api().get('/api/v1/inmuebles?foo=1').expect(400);
    expect(Object.keys(r.body)).toEqual(expect.arrayContaining(CAMPOS_ERROR));
    expect(r.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
    expect(r.body.details[0]).toMatchObject({ campo: 'foo' });
  });

  it('limit fuera de rango y orden por un campo no permitido → 400', async () => {
    await api().get('/api/v1/oficinas?limit=500').expect(400);
    const r = await api().get('/api/v1/inmuebles?sort=foo:asc').expect(400);
    expect(r.body.details[0].campo).toBe('sort');
  });

  it('id mal formado → 400 INVALID_ID; inexistente → 404', async () => {
    const r = await api().get('/api/v1/oficinas/no-es-un-id').expect(400);
    expect(r.body.code).toBe('INVALID_ID');
    await api().get('/api/v1/oficinas/000000000000000000000000').expect(404);
  });

  it('cuerpo inválido al crear → 400 con errores por campo en español', async () => {
    const r = await api()
      .post('/api/v1/propietarios')
      .set(auth())
      .send({ cedula: '123', nombres: '', apellidos: 'X', telefono: 'abc', email: 'no-mail', direccion: 'x' })
      .expect(400);
    const campos = r.body.details.map((d: { campo: string }) => d.campo);
    expect(campos).toEqual(expect.arrayContaining(['cedula', 'nombres', 'telefono', 'email']));
  });

  it('regla 6: no se elimina una oficina con inmuebles → 409 INTEGRITY', async () => {
    const oficinas = await api().get('/api/v1/oficinas?q=OF-MCH').expect(200);
    const r = await api().delete(`/api/v1/oficinas/${oficinas.body.data[0]._id}`).set(auth()).expect(409);
    expect(r.body.code).toBe('INTEGRITY');
  });

  it('ruta inexistente → 404 ROUTE_NOT_FOUND', async () => {
    const r = await api().get('/api/v1/no-existe').expect(404);
    expect(r.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('estadísticas calculadas con agregaciones', async () => {
    const r = await api().get('/api/v1/estadisticas').set(auth()).expect(200);
    expect(r.body.data.inmuebles.total).toBeGreaterThan(0);
    expect(Array.isArray(r.body.data.porOficina)).toBe(true);
  });
});
