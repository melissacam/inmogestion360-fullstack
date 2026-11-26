import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import helmet from 'helmet';
import { resolve } from 'node:path';
import type { VariablesEntorno } from './config/entorno.js';

export const PREFIJO_API = 'api/v1';
export const RUTA_SWAGGER = 'api/docs';

/**
 * Configuración HTTP común a `main.ts` y a las pruebas e2e (pipe, filtro e interceptor
 * globales los registra `CommonModule` como proveedores, así que no hace falta repetirlos aquí).
 */
export function configurarApp(app: INestApplication): INestApplication {
  const config = app.get<ConfigService<VariablesEntorno, true>>(ConfigService);

  app.setGlobalPrefix(PREFIJO_API);
  // Swagger UI usa scripts y estilos en línea: la CSP de helmet se relaja sólo lo necesario.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'script-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:', 'https:'] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition'],
  });
  // Imágenes subidas (Fase E): estáticos en /uploads, fuera del prefijo de la API.
  app.use('/uploads', express.static(resolve(config.get('UPLOADS_DIR', { infer: true })), { index: false, maxAge: '1d' }));
  app.enableShutdownHooks();

  const documento = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('InmoGestión 360 · API REST')
      .setDescription(
        'API de la Fase 2 Full Stack (NestJS + MongoDB Atlas). Todas las rutas cuelgan de `/api/v1`. ' +
          'Éxito: `{ data }` o `{ data, meta: { page, limit, total, totalPages } }`. ' +
          'Error: `{ statusCode, error, code, message, details?, path, timestamp }`.',
      )
      .setVersion('2.0.0')
      .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
      .build(),
  );
  SwaggerModule.setup(RUTA_SWAGGER, app, documento, {
    jsonDocumentUrl: `${RUTA_SWAGGER}/json`,
    customSiteTitle: 'InmoGestión 360 · Swagger',
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: 'alpha' },
  });
  return app;
}
