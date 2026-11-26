import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { uriEnmascarada, type VariablesEntorno } from './config/entorno.js';
import { configurarApp, PREFIJO_API, RUTA_SWAGGER } from './configurar-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configurarApp(app);

  const config = app.get<ConfigService<VariablesEntorno, true>>(ConfigService);
  const puerto = config.get('PORT', { infer: true });
  await app.listen(puerto);

  const log = new Logger('Arranque');
  log.log(`MongoDB: ${uriEnmascarada(config.get('MONGODB_URI', { infer: true }))}`);
  log.log(`API:     http://localhost:${puerto}/${PREFIJO_API}`);
  log.log(`Swagger: http://localhost:${puerto}/${RUTA_SWAGGER}`);
}
await bootstrap();
