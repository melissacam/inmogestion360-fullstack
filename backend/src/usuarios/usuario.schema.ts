import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Types, type HydratedDocument } from 'mongoose';
import { ROLES, type Rol } from '../auth/roles.js';
import { Documento, opcionesEsquema } from '../common/mongo.js';

/** `passwordHash` nunca sale de la API: `select: false` en las consultas y se borra también al serializar. */
const sinHash = {
  ...opcionesEsquema.toJSON,
  transform: (doc: unknown, ret: Record<string, unknown>) => {
    opcionesEsquema.toJSON.transform(doc, ret);
    delete ret.passwordHash;
    return ret;
  },
};

@Schema({ ...opcionesEsquema, toJSON: sinHash, toObject: sinHash, collection: 'usuarios' })
export class Usuario extends Documento {
  @ApiProperty({ example: 'admin@inmogestion360.ec' })
  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  email: string;

  /** bcrypt (coste 12). */
  @Prop({ type: String, required: true, select: false })
  passwordHash: string;

  @ApiProperty({ example: 'Patricia Valarezo' })
  @Prop({ type: String, required: true, trim: true })
  nombres: string;

  @ApiProperty({ enum: ROLES, example: 'agente' })
  @Prop({ type: String, required: true, enum: ROLES, index: true })
  rol: Rol;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Oficina del agente' })
  @Prop({ type: Types.ObjectId, ref: 'Oficina', default: null })
  oficinaId: Types.ObjectId | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Arrendatario vinculado (rol arrendatario)' })
  @Prop({ type: Types.ObjectId, ref: 'Arrendatario', default: null, index: { unique: true, partialFilterExpression: { arrendatarioId: { $type: 'objectId' } } } })
  arrendatarioId: Types.ObjectId | null;

  @ApiProperty({ example: true })
  @Prop({ type: Boolean, default: true })
  activo: boolean;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @Prop({ type: Date, default: null })
  ultimoAcceso: Date | null;
}

export type UsuarioDoc = HydratedDocument<Usuario>;
export const UsuarioSchema = SchemaFactory.createForClass(Usuario);
UsuarioSchema.virtual('oficina', { ref: 'Oficina', localField: 'oficinaId', foreignField: '_id', justOne: true });
