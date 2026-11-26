import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, type JwtModuleOptions, type JwtSignOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import type { VariablesEntorno } from '../config/entorno.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard, LoginThrottlerGuard, RolesGuard } from './guards.js';
import { JwtStrategy } from './jwt.strategy.js';

/** Ventana del límite de intentos de login. */
export const LOGIN_LIMITE = { ttl: 60_000, limit: 5 };

/**
 * Autenticación (JWT HS256 + passport-jwt) y autorización por rol.
 * Registra como guards GLOBALES, en este orden: `JwtAuthGuard` (401) y `RolesGuard` (403).
 * El throttler sólo se aplica a `POST /auth/login` (`LoginThrottlerGuard`).
 */
@Module({
  imports: [
    UsuariosModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<VariablesEntorno, true>): JwtModuleOptions => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256', expiresIn: config.get('JWT_EXPIRES_IN', { infer: true }) as NonNullable<JwtSignOptions['expiresIn']> },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
    ThrottlerModule.forRoot({ throttlers: [{ name: 'login', ...LOGIN_LIMITE }] }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    LoginThrottlerGuard,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
