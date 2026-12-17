import { dateSchema } from 'src/utils/schemas';
import { z } from 'zod/v4';

export const clockWeekSchema = z.object({ date: dateSchema });

export const manualPunchSchema = z.object({
  noEmpleado: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida'),
  reason: z.string().trim().min(3, 'Escribe el motivo').max(200),
});

export const enableDeviceSchema = z.object({
  sn: z.string().regex(/^[A-Za-z0-9]{6,32}$/, 'Serial inválido'),
  alias: z.string().trim().min(1).max(40),
});
