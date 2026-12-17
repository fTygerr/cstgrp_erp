import { HttpException, Injectable } from '@nestjs/common';
import { z } from 'zod/v4';
import sql from 'src/utils/db';
import { getWeekDays } from 'src/utils/functions';
import { ContextProvider } from 'src/interceptors/context.provider';
import {
  clockWeekSchema,
  enableDeviceSchema,
  manualPunchSchema,
} from './clocks.schema';

// Horario oficial (Hector, 2026-12-17): entrada 06:20 con 5 min de tolerancia;
// salida 16:35 de lunes a jueves y 14:15 el viernes. Índice = día (0 = lunes).
type Shift = { start: number; end: number; tolerance: number };
const MON_THU: Shift = { start: 6 * 60 + 20, end: 16 * 60 + 35, tolerance: 5 };
const FRIDAY: Shift = { start: 6 * 60 + 20, end: 14 * 60 + 15, tolerance: 5 };
export const SHIFTS: Shift[] = [MON_THU, MON_THU, MON_THU, MON_THU, FRIDAY];
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const shiftLabel = (s: Shift) =>
  `${hhmm(s.start)} – ${hhmm(s.end)} · tolerancia ${s.tolerance} min`;

const VERIFY: Record<number, string> = {
  0: 'contraseña',
  1: 'huella',
  4: 'tarjeta',
  15: 'rostro',
};
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const opt = (options: string | null, key: string) => {
  const m = new RegExp(`(?:^|,)~?${key}=([^,]*)`).exec(options || '');
  return m ? Number(m[1]) : null;
};

type Suggestion = { code: string; minutes?: number; review: boolean } | null;

export function suggest(
  times: string[],
  isPast: boolean,
  isToday: boolean,
  shift: Shift,
): Suggestion {
  if (!isPast && !isToday) return null;
  if (!times.length) return isPast ? { code: 'FALTA', review: true } : null;
  if (times.length === 1)
    return isPast
      ? { code: 'SIN_SALIDA', review: true }
      : { code: 'EN_TURNO', review: false };
  const first = toMin(times[0]);
  const last = toMin(times[times.length - 1]);
  const late = first - shift.start;
  const early = shift.end - last;
  if (late > shift.tolerance)
    return { code: 'RETARDO', minutes: late, review: false };
  if (early > shift.tolerance && !isToday)
    return { code: 'SALIDA_ANTICIPADA', minutes: early, review: true };
  if (isToday && early > shift.tolerance)
    return { code: 'EN_TURNO', review: false };
  return { code: 'OK', review: false };
}

@Injectable()
export class ClocksService {
  constructor(private readonly req: ContextProvider) {}

  async devices() {
    const rows = await sql`
      SELECT sn, alias, enabled, last_seen, last_ip, fw, options, info,
        EXTRACT(EPOCH FROM now() - last_seen)::int AS seconds_ago
      FROM iclock_devices WHERE sn <> 'MANUAL'
      ORDER BY enabled DESC, created_at`;
    return rows.map((r) => {
      const inf = (r.info || '').split(',');
      const num = (i: number) =>
        inf[i] !== undefined && inf[i] !== '' ? Number(inf[i]) : null;
      return {
        sn: r.sn,
        alias: r.alias,
        enabled: r.enabled,
        lastSeen: r.last_seen,
        secondsAgo: r.seconds_ago,
        online: r.seconds_ago !== null && r.seconds_ago < 120,
        fw: r.fw,
        users: num(1) ?? opt(r.options, 'UserCount'),
        fingerprints: num(2) ?? opt(r.options, 'FPCount'),
        faces: num(8) ?? opt(r.options, 'FaceCount'),
      };
    });
  }

  // { [noEmpleado]: [lun..vie] } con checadas y lo que propone el sistema
  async week(body: z.infer<typeof clockWeekSchema>) {
    const [monday] = getWeekDays(body.date);
    const [{ today }] = await sql`
      SELECT to_char((now() AT TIME ZONE 'America/Tijuana')::date, 'YYYY-MM-DD') AS today`;
    const punches = await sql`
      SELECT p.pin, (p.punched_at::date - ${monday}::date) AS d,
        to_char(p.punched_at, 'HH24:MI') AS t, p.sn, dv.alias, p.verify, p.manual, p.reason
      FROM iclock_punches p LEFT JOIN iclock_devices dv ON dv.sn = p.sn
      WHERE p.punched_at >= ${monday}::date AND p.punched_at < ${monday}::date + 5
      ORDER BY p.pin, p.punched_at`;
    const days = [0, 1, 2, 3, 4].map((i) => {
      const dt = new Date(monday + 'T00:00:00Z');
      dt.setUTCDate(dt.getUTCDate() + i);
      return dt.toISOString().slice(0, 10);
    });
    const byPin: Record<string, any[][]> = {};
    for (const p of punches) {
      const arr = (byPin[p.pin] ??= [[], [], [], [], []]);
      arr[p.d].push({
        time: p.t,
        clock: p.manual ? 'Manual' : p.alias || p.sn,
        method: p.manual ? 'manual' : VERIFY[p.verify] || 'otro',
        manual: p.manual,
        reason: p.reason,
      });
    }
    const employees =
      await sql`SELECT "noEmpleado"::text AS pin FROM employees WHERE active`;
    // sólo se propone desde el primer día que el empleado checó en un reloj
    // (antes de registrarse, RH sigue capturando a mano como siempre)
    const firsts = await sql`
      SELECT pin, to_char(min(punched_at)::date, 'YYYY-MM-DD') AS first
      FROM iclock_punches GROUP BY pin`;
    const firstDay: Record<string, string> = Object.fromEntries(
      firsts.map((f) => [f.pin, f.first]),
    );
    const pins = new Set([
      ...employees.map((e) => e.pin),
      ...Object.keys(byPin),
    ]);
    const result: Record<string, any[]> = {};
    for (const pin of pins) {
      const arr = byPin[pin] ?? [[], [], [], [], []];
      result[pin] = arr.map((list, i) => ({
        date: days[i],
        punches: list,
        shift: shiftLabel(SHIFTS[i]),
        suggestion:
          firstDay[pin] && days[i] >= firstDay[pin]
            ? suggest(
                list.map((x) => x.time),
                days[i] < today,
                days[i] === today,
                SHIFTS[i],
              )
            : null,
      }));
    }
    return {
      monday,
      today,
      shifts: SHIFTS.map(shiftLabel),
      days,
      employees: result,
    };
  }

  async addManual(body: z.infer<typeof manualPunchSchema>) {
    const [emp] =
      await sql`SELECT id FROM employees WHERE "noEmpleado" = ${body.noEmpleado}`;
    if (!emp) throw new HttpException('Empleado no encontrado', 400);
    const r = await sql`
      INSERT INTO iclock_punches (sn, pin, punched_at, status, verify, raw, manual, reason, created_by)
      VALUES ('MANUAL', ${String(body.noEmpleado)}, ${body.date + ' ' + body.time + ':00'}::timestamp,
              255, null, null, true, ${body.reason}, ${this.req.userId})
      ON CONFLICT (sn, pin, punched_at) DO NOTHING`;
    if (!r.count) throw new HttpException('Esa checada ya existe', 400);
    await this.req.record(
      `Agregó checada manual ${body.date} ${body.time} al empleado ${body.noEmpleado}: ${body.reason}`,
    );
  }

  async enrollment() {
    return sql`
      SELECT e."noEmpleado" AS "noEmpleado",
        CONCAT(e.name, ' ', e."paternalLastName", ' ', e."maternalLastName") AS name,
        a.name AS area, u.name AS "clockName",
        (u.pin IS NOT NULL) AS "inClocks",
        COALESCE(t.fp, 0)::int AS fingerprints, COALESCE(t.face, 0)::int AS faces
      FROM employees e
      LEFT JOIN areas a ON a.id = e."areaId"
      LEFT JOIN iclock_users u ON u.pin = e."noEmpleado"::text
      LEFT JOIN (SELECT pin, count(*) FILTER (WHERE kind = 'FP') AS fp,
                        count(*) FILTER (WHERE kind = 'FACE') AS face
                 FROM iclock_templates GROUP BY pin) t ON t.pin = e."noEmpleado"::text
      WHERE e.active
      ORDER BY (COALESCE(t.fp, 0) + COALESCE(t.face, 0)) > 0, e."noEmpleado"`;
  }

  async enableDevice(body: z.infer<typeof enableDeviceSchema>) {
    const [user] =
      await sql`SELECT permissions FROM users WHERE id = ${this.req.userId}`;
    if (user.permissions.assistance < 3)
      throw new HttpException('No tienes permisos para autorizar relojes', 400);
    const r = await sql`
      UPDATE iclock_devices SET enabled = true, needs_full_sync = true, alias = ${body.alias}
      WHERE sn = ${body.sn} AND sn <> 'MANUAL' AND NOT enabled`;
    if (!r.count)
      throw new HttpException('Reloj no encontrado o ya autorizado', 400);
    await this.req.record(
      `Autorizó el reloj checador ${body.sn} (${body.alias})`,
    );
  }
}
