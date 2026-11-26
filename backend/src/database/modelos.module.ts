import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Arrendatario, ArrendatarioSchema } from '../arrendatarios/arrendatario.schema.js';
import { Contrato, ContratoSchema } from '../contratos/contrato.schema.js';
import { Garantia, GarantiaSchema } from '../garantias/garantia.schema.js';
import { Imagen, ImagenSchema } from '../imagenes/imagen.schema.js';
import { Pago, PagoSchema } from '../pagos/pago.schema.js';
import { Cliente, ClienteSchema } from '../clientes/cliente.schema.js';
import { Inmueble, InmuebleSchema } from '../inmuebles/schemas/inmueble.schema.js';
import { SUBTIPOS } from '../inmuebles/schemas/subtipos.schema.js';
import { Oficina, OficinaSchema } from '../oficinas/oficina.schema.js';
import { Propietario, PropietarioSchema } from '../propietarios/propietario.schema.js';
import { Usuario, UsuarioSchema } from '../usuarios/usuario.schema.js';
import { Visita, VisitaSchema } from '../visitas/visita.schema.js';

/**
 * Registro único de los modelos Mongoose. Es global porque las reglas de negocio cruzan dominios
 * (la regla 6 consulta inmuebles desde oficinas y propietarios, la 7 visitas desde inmuebles…):
 * así cada modelo se compila una sola vez y cualquier servicio puede inyectarlo con `@InjectModel`.
 *
 * Inmueble se registra con sus 5 subclases como discriminators sobre la colección `inmuebles`.
 */
const modelos = MongooseModule.forFeature([
  { name: Oficina.name, schema: OficinaSchema },
  { name: Propietario.name, schema: PropietarioSchema },
  { name: Cliente.name, schema: ClienteSchema },
  { name: Inmueble.name, schema: InmuebleSchema, discriminators: SUBTIPOS.map(({ name, value, schema }) => ({ name, value, schema })) },
  { name: Visita.name, schema: VisitaSchema },
  { name: Usuario.name, schema: UsuarioSchema },
  { name: Arrendatario.name, schema: ArrendatarioSchema },
  { name: Contrato.name, schema: ContratoSchema },
  { name: Pago.name, schema: PagoSchema },
  { name: Garantia.name, schema: GarantiaSchema },
  { name: Imagen.name, schema: ImagenSchema },
]);

@Global()
@Module({
  imports: [modelos],
  exports: [modelos],
})
export class ModelosModule {}
