import { plainToInstance, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, Min, MinLength, validateSync } from 'class-validator';

/**
 * Variables de entorno validadas al arrancar (una variable obligatoria que falta detiene la app
 * en el arranque, no en la primera petición que la necesite).
 */
export class VariablesEntorno {
  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\//, { message: 'MONGODB_URI debe ser una URI mongodb:// o mongodb+srv://' })
  MONGODB_URI: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(65535)
  PORT: number = 3000;

  @IsOptional() @IsString()
  CORS_ORIGIN: string = 'http://localhost:4200';

  @IsOptional() @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'development';

  /** HS256: al menos 32 bytes (64 caracteres hex). */
  @IsString() @MinLength(64, { message: 'JWT_SECRET debe tener al menos 64 caracteres (32 bytes en hex)' })
  JWT_SECRET: string;

  @IsOptional() @IsString() @IsNotEmpty()
  JWT_EXPIRES_IN: string = '8h';

  @IsOptional() @IsString()
  SEED_PASSWORD_ADMIN?: string;

  @IsOptional() @IsString()
  SEED_PASSWORD_AGENTE?: string;

  @IsOptional() @IsString()
  SEED_PASSWORD_ARRENDATARIO?: string;

  @IsOptional() @IsString()
  UPLOADS_DIR: string = 'uploads';

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  MAX_UPLOAD_MB: number = 5;
}

export function validarEntorno(config: Record<string, unknown>): VariablesEntorno {
  const valores = plainToInstance(VariablesEntorno, config);
  const errores = validateSync(valores, { skipMissingProperties: false });
  if (errores.length) {
    const lista = errores.map((e) => `  - ${e.property}: ${Object.values(e.constraints ?? {}).join('; ')}`).join('\n');
    throw new Error(`Configuración inválida en backend/.env:\n${lista}`);
  }
  return valores;
}

/** URI sin credenciales, apta para logs. */
export const uriEnmascarada = (uri: string): string => uri.replace(/\/\/([^:@/]+)(:[^@/]*)?@/, '//***:***@');
