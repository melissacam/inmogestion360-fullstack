/**
 * Pruebas e2e de la Fase B (Vitest + supertest): autenticación JWT, roles, throttler y usuarios.
 * Usan los usuarios de la semilla (`npm run seed`); las contraseñas se leen de backend/.env, nunca del código.
 * Los datos que crean o modifican se restauran al final.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configurarApp } from '../src/configurar-app.js';

const ADMIN = 'admin@inmogestion360.ec';
const ADMIN_2 = 'gerencia@inmogestion360.ec';
const AGENTE = 'agente.machala@inmogestion360.ec';
const ARRENDATARIO = 'arrendatario1@inmogestion360.ec';

const decodificar = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>;

describe('API InmoGestión 360 (e2e · Fase B: auth y roles)', () => {
  let app: INestApplication<App>;
  const api = () => request(app.getHttpServer());
  const tokens: Record<string, string> = {};
  const bearer = (email: string) => ({ Authorization: `Bearer ${tokens[email]}` });
  const login = (email: string, password: string | undefined) => api().post('/api/v1/auth/login').send({ email, password });

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configurarApp(modulo.createNestApplication()) as INestApplication<App>;
    await app.init();
    // Variables cargadas por ConfigModule desde backend/.env
    const claves: Record<string, string | undefined> = {
      [ADMIN]: process.env.SEED_PASSWORD_ADMIN,
      [AGENTE]: process.env.SEED_PASSWORD_AGENTE,
      [ARRENDATARIO]: process.env.SEED_PASSWORD_ARRENDATARIO,
    };
    for (const [email, password] of Object.entries(claves)) {
      const r = await login(email, password).expect(200);
      tokens[email] = r.body.data.accessToken;
    }
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  describe('POST /auth/login', () => {
    it('credenciales correctas → 200 con JWT (sub, rol, oficinaId) y perfil sin passwordHash', async () => {
      const r = await login(AGENTE, process.env.SEED_PASSWORD_AGENTE).expect(200);
      const { accessToken, tokenType, expiraEn, usuario } = r.body.data;
      expect(tokenType).toBe('Bearer');
      expect(new Date(expiraEn).getTime()).toBeGreaterThan(Date.now());
      const payload = decodificar(accessToken);
      expect(payload).toMatchObject({ sub: usuario._id, rol: 'agente' });
      expect(payload.oficinaId).toBe(usuario.oficinaId);
      expect(payload).not.toHaveProperty('email');
      expect(usuario).toMatchObject({ email: AGENTE, rol: 'agente', oficina: { codigo: 'OF-MCH' } });
      expect(JSON.stringify(r.body)).not.toContain('passwordHash');
    });

    it('contraseña incorrecta y correo inexistente → el MISMO 401 genérico', async () => {
      const mala = await login(ADMIN, 'Incorrecta#2026x').expect(401);
      const inexistente = await login('nadie@inmogestion360.ec', 'Incorrecta#2026x').expect(401);
      for (const r of [mala, inexistente]) expect(r.body).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Credenciales inválidas' });
      expect(mala.body.details).toBeUndefined();
    });

    it('cuerpo inválido → 400 con errores por campo', async () => {
      const r = await api().post('/api/v1/auth/login').send({ email: 'no-es-correo' }).expect(400);
      expect(r.body.details.map((d: { campo: string }) => d.campo)).toEqual(expect.arrayContaining(['email']));
    });

    it('throttler: el 6.º intento en un minuto → 429 TOO_MANY_REQUESTS', async () => {
      const email = 'fuerza.bruta@inmogestion360.ec';
      for (let i = 0; i < 5; i++) await login(email, 'Intento#Fallido1').expect(401);
      const r = await login(email, 'Intento#Fallido1').expect(429);
      expect(r.body).toMatchObject({ statusCode: 429, code: 'TOO_MANY_REQUESTS' });
      expect(r.body.details.limite).toBe(5);
    });
  });

  describe('JwtAuthGuard global y @Public()', () => {
    it('ruta protegida sin token → 401; token inválido → 401', async () => {
      const r = await api().get('/api/v1/clientes').expect(401);
      expect(r.body).toMatchObject({ code: 'UNAUTHORIZED', message: 'No autenticado: inicie sesión para continuar' });
      const inv = await api().get('/api/v1/clientes').set('Authorization', 'Bearer no.es.un-jwt').expect(401);
      expect(inv.body.message).toMatch(/inválido/);
    });

    it('rutas públicas sin token: salud, catálogo y oficinas; el catálogo anónimo no expone el propietario', async () => {
      await api().get('/api/v1/health').expect(200);
      await api().get('/api/v1/oficinas').expect(200);
      const anon = await api().get('/api/v1/inmuebles?limit=3').expect(200);
      expect(anon.body.data[0]).not.toHaveProperty('propietarioId');
      const det = await api().get(`/api/v1/inmuebles/${anon.body.data[0]._id}`).expect(200);
      expect(det.body.data).not.toHaveProperty('propietario');
      expect(det.body.data.oficinaResponsable).toBeTruthy();
      const personal = await api().get(`/api/v1/inmuebles/${anon.body.data[0]._id}`).set(bearer(AGENTE)).expect(200);
      expect(personal.body.data.propietario).toHaveProperty('cedula');
    });

    it('GET /auth/me devuelve el perfil del token', async () => {
      const r = await api().get('/api/v1/auth/me').set(bearer(ARRENDATARIO)).expect(200);
      expect(r.body.data).toMatchObject({ email: ARRENDATARIO, rol: 'arrendatario', oficinaId: null });
      expect(r.body.data).not.toHaveProperty('passwordHash');
      await api().get('/api/v1/auth/me').expect(401);
    });
  });

  describe('RolesGuard y @Roles()', () => {
    it('agente → usuarios 403; agente no elimina oficinas (403) pero sí lista clientes', async () => {
      const r = await api().get('/api/v1/usuarios').set(bearer(AGENTE)).expect(403);
      expect(r.body).toMatchObject({ code: 'FORBIDDEN', details: { rol: 'agente', permitidos: ['admin'] } });
      await api().delete('/api/v1/oficinas/000000000000000000000000').set(bearer(AGENTE)).expect(403);
      await api().get('/api/v1/clientes').set(bearer(AGENTE)).expect(200);
    });

    it('arrendatario → 403 en clientes, visitas, propietarios y estadísticas', async () => {
      for (const ruta of ['clientes', 'visitas', 'propietarios', 'estadisticas']) {
        await api().get(`/api/v1/${ruta}`).set(bearer(ARRENDATARIO)).expect(403);
      }
    });
  });

  describe('Usuarios (sólo admin)', () => {
    const email = `prueba.e2e.${Date.now()}@inmogestion360.ec`;
    const clave = `Prueba#${Date.now()}Ab`;
    let id = '';

    it('crear: contraseña débil → 400; válida → 201 sin passwordHash; correo repetido → 409', async () => {
      const oficinas = await api().get('/api/v1/oficinas?q=OF-PSJ').expect(200);
      const base = { email, nombres: 'Usuario de prueba', rol: 'agente', oficinaId: oficinas.body.data[0]._id };
      const debil = await api().post('/api/v1/usuarios').set(bearer(ADMIN)).send({ ...base, password: 'corta' }).expect(400);
      expect(debil.body.details[0].campo).toBe('password');
      const sinOficina = await api().post('/api/v1/usuarios').set(bearer(ADMIN)).send({ ...base, oficinaId: undefined, password: clave }).expect(400);
      expect(sinOficina.body.details[0].campo).toBe('oficinaId');
      const r = await api().post('/api/v1/usuarios').set(bearer(ADMIN)).send({ ...base, password: clave }).expect(201);
      id = r.body.data._id;
      expect(r.body.data).not.toHaveProperty('passwordHash');
      expect(r.body.data).not.toHaveProperty('password');
      await api().post('/api/v1/usuarios').set(bearer(ADMIN)).send({ ...base, password: clave }).expect(409);
      const lista = await api().get('/api/v1/usuarios?limit=100').set(bearer(ADMIN)).expect(200);
      expect(JSON.stringify(lista.body)).not.toContain('passwordHash');
    });

    it('cambio de contraseña: la actual incorrecta → 400; correcta → 200 y el login usa la nueva', async () => {
      const t = (await login(email, clave).expect(200)).body.data.accessToken as string;
      const nueva = `${clave}Z!`;
      const mal = await api().patch('/api/v1/auth/password').set('Authorization', `Bearer ${t}`).send({ actual: 'Otra#Clave2026', nueva }).expect(400);
      expect(mal.body.details[0].campo).toBe('actual');
      await api().patch('/api/v1/auth/password').set('Authorization', `Bearer ${t}`).send({ actual: clave, nueva }).expect(200);
      await login(email, clave).expect(401);
      await login(email, nueva).expect(200);
    });

    it('usuario desactivado: su token deja de valer (401) y no puede iniciar sesión', async () => {
      const t = (await login(email, `${clave}Z!`).expect(200)).body.data.accessToken as string;
      await api().patch(`/api/v1/usuarios/${id}`).set(bearer(ADMIN)).send({ activo: false }).expect(200);
      await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${t}`).expect(401);
      const r = await login(email, `${clave}Z!`).expect(401);
      expect(r.body.message).toBe('Credenciales inválidas');
    });

    it('no se puede eliminar ni desactivar el propio usuario, ni quitarse el rol admin (409)', async () => {
      const yo = (await api().get('/api/v1/auth/me').set(bearer(ADMIN)).expect(200)).body.data._id;
      await api().delete(`/api/v1/usuarios/${yo}`).set(bearer(ADMIN)).expect(409);
      const r = await api().patch(`/api/v1/usuarios/${yo}`).set(bearer(ADMIN)).send({ activo: false }).expect(409);
      expect(r.body.code).toBe('INVALID_STATE');
      await api().patch(`/api/v1/usuarios/${yo}`).set(bearer(ADMIN)).send({ rol: 'agente' }).expect(409);
    });

    it('otro admin puede desactivarse mientras quede un admin activo; se restaura', async () => {
      const lista = await api().get(`/api/v1/usuarios?q=${encodeURIComponent(ADMIN_2)}`).set(bearer(ADMIN)).expect(200);
      const otro = lista.body.data[0]._id;
      await api().patch(`/api/v1/usuarios/${otro}`).set(bearer(ADMIN)).send({ activo: false }).expect(200);
      await api().patch(`/api/v1/usuarios/${otro}`).set(bearer(ADMIN)).send({ activo: true }).expect(200);
    });

    it('eliminar el usuario de prueba → 200; ya no existe → 404', async () => {
      await api().delete(`/api/v1/usuarios/${id}`).set(bearer(ADMIN)).expect(200);
      await api().get(`/api/v1/usuarios/${id}`).set(bearer(ADMIN)).expect(404);
    });
  });

  it('Swagger: candado Bearer en rutas protegidas y sin candado en las públicas', async () => {
    const { paths } = (await api().get('/api/docs/json').expect(200)).body;
    expect(paths['/api/v1/auth/me'].get.security).toEqual([{ bearer: [] }]);
    expect(paths['/api/v1/usuarios'].get.security).toEqual([{ bearer: [] }]);
    expect(paths['/api/v1/clientes'].get.security).toEqual([{ bearer: [] }]);
    expect(paths['/api/v1/inmuebles'].get.security).toBeUndefined();
    expect(paths['/api/v1/auth/login'].post.security).toBeUndefined();
    expect(paths['/api/v1/inmuebles/{id}'].delete.security).toEqual([{ bearer: [] }]);
    // Cada operación declara el candado una sola vez
    const operaciones = Object.values(paths).flatMap((p) => Object.values(p as Record<string, { security?: unknown[] }>));
    expect(operaciones.every((op) => (op.security?.length ?? 0) <= 1)).toBe(true);
  });
});
