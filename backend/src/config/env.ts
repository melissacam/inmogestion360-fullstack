import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name} (revisa backend/.env)`);
  }
  return value;
}

export const env = {
  mongodbUri: required('MONGODB_URI'),
  port: Number(process.env.PORT ?? 3000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:4200',
  nodeEnv: process.env.NODE_ENV ?? 'development',
} as const;

/** Devuelve la URI sin credenciales, apta para logs. */
export function maskedUri(uri: string = env.mongodbUri): string {
  return uri.replace(/\/\/([^:@/]+)(:[^@/]*)?@/, '//***:***@');
}
