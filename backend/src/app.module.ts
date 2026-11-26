import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ArrendatariosModule } from './arrendatarios/arrendatarios.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ContratosModule } from './contratos/contratos.module.js';
import { GarantiasModule } from './garantias/garantias.module.js';
import { PagosModule } from './pagos/pagos.module.js';
import { ClientesModule } from './clientes/clientes.module.js';
import { CommonModule } from './common/common.module.js';
import { validarEntorno, type VariablesEntorno } from './config/entorno.js';
import { ModelosModule } from './database/modelos.module.js';
import { EstadisticasModule } from './estadisticas/estadisticas.module.js';
import { ImagenesModule } from './imagenes/imagenes.module.js';
import { ConsultasModule } from './consultas/consultas.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ReportesModule } from './reportes/reportes.module.js';
import { InmueblesModule } from './inmuebles/inmuebles.module.js';
import { OficinasModule } from './oficinas/oficinas.module.js';
import { PropietariosModule } from './propietarios/propietarios.module.js';
import { SaludModule } from './salud/salud.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';
import { VisitasModule } from './visitas/visitas.module.js';

/** Configuración validada + conexión a MongoDB Atlas (base `inmogestion360_fs`). Lo reutiliza la semilla. */
export const InfraestructuraModules = [
  ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validarEntorno }),
  MongooseModule.forRootAsync({
    inject: [ConfigService],
    useFactory: (config: ConfigService<VariablesEntorno, true>) => ({
      uri: config.get('MONGODB_URI', { infer: true }),
      serverSelectionTimeoutMS: 15_000,
    }),
  }),
  ModelosModule,
];

@Module({
  imports: [
    ...InfraestructuraModules,
    CommonModule,
    AuthModule,
    UsuariosModule,
    SaludModule,
    OficinasModule,
    PropietariosModule,
    ClientesModule,
    InmueblesModule,
    VisitasModule,
    EstadisticasModule,
    ArrendatariosModule,
    ContratosModule,
    PagosModule,
    GarantiasModule,
    ImagenesModule,
    DashboardModule,
    ConsultasModule,
    ReportesModule,
  ],
})
export class AppModule {}
