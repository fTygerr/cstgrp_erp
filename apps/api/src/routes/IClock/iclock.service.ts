import { Injectable } from '@nestjs/common';
import sql from 'src/utils/db';

// Lógica del protocolo ADMS/PUSH de ZKTeco (firmware ZMM501, MB360 Plus).
// - Checadas (ATTLOG) -> iclock_punches, sin duplicados.
// - Usuarios / huellas / rostros (OPERLOG: USER, FP, FACE) -> iclock_users /
//   iclock_templates, y si CAMBIARON se encolan para los demás relojes.
//   Si no cambiaron no se encola nada: así no hay ping-pong cuando el reloj 2
//   reporta de vuelta lo que le acabamos de mandar.
// - Un reloj con needs_full_sync recibe todos los usuarios al conectarse.

const SN_RE = /^[A-Za-z0-9]{6,32}$/;
const MAX_UNKNOWN_DEVICES = 20; // tope de relojes no autorizados registrados solos
const CMDS_PER_POLL = 10;
const RESEND_AFTER_MIN = 10; // 'sent' sin confirmar -> se reintenta

type Device = { sn: string; enabled: boolean; needs_full_sync: boolean };

const kv = (s: string) => {
  const o: Record<string, string> = {};
  for (const part of s.split('\t')) {
    const i = part.indexOf('=');
    if (i > 0) o[part.slice(0, i).trim()] = part.slice(i + 1);
  }
  return o;
};

const userCmd = (u: any) =>
  `DATA UPDATE USERINFO PIN=${u.pin}\tName=${u.name ?? ''}\tPri=${u.pri ?? 0}` +
  `\tPasswd=${u.passwd ?? ''}\tCard=${u.card ?? ''}\tGrp=${u.grp ?? 1}` +
  `\tTZ=${u.tz ?? ''}\tVerify=${u.verify ?? 0}`;

// "Maria Socorro" + "Castañeda" -> "Maria Castaneda" (ASCII, máx 24 para la pantalla)
export const clockName = (name: string, paternal: string) =>
  `${(name || '').trim().split(/\s+/)[0] ?? ''} ${(paternal || '').trim()}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);

const tmplCmd = (t: any) =>
  `DATA UPDATE ${t.kind === 'FP' ? 'FINGERTMP' : 'FACE'} PIN=${t.pin}\tFID=${t.fid}` +
  `\tSize=${t.size ?? t.tmp.length}\tValid=${t.valid ?? 1}\tTMP=${t.tmp}`;

@Injectable()
export class IClockService {
  // Registra la visita del reloj. Devuelve null si el SN es inválido.
  async touch(sn: string, ip: string): Promise<Device | null> {
    if (!SN_RE.test(sn)) return null;
    const [dev] = await sql`
      UPDATE iclock_devices SET last_seen = now(), last_ip = ${ip}
      WHERE sn = ${sn}
      RETURNING sn, enabled, needs_full_sync`;
    if (dev) return dev as any;
    const [{ n }] =
      await sql`SELECT count(*)::int AS n FROM iclock_devices WHERE NOT enabled`;
    if (n >= MAX_UNKNOWN_DEVICES) return null;
    const [created] = await sql`
      INSERT INTO iclock_devices (sn, enabled, last_seen, last_ip)
      VALUES (${sn}, false, now(), ${ip})
      ON CONFLICT (sn) DO UPDATE SET last_seen = now()
      RETURNING sn, enabled, needs_full_sync`;
    return created as any;
  }

  async saveOptions(sn: string, body: string) {
    const fw = /FWVersion=([^,]+)/.exec(body)?.[1] ?? null;
    await sql`UPDATE iclock_devices SET options = ${body}, fw = COALESCE(${fw}, fw) WHERE sn = ${sn}`;
  }

  // getrequest?INFO=fw,usuarios,huellas,checadas,ip,fpver,facever,facetmp,rostros,...
  async saveInfo(sn: string, info: string) {
    await sql`UPDATE iclock_devices SET info = ${info.slice(0, 500)} WHERE sn = ${sn}`;
  }

  // ATTLOG: PIN \t YYYY-MM-DD HH:MM:SS \t status \t verify \t ...
  async savePunches(sn: string, body: string) {
    let inserted = 0;
    for (const line of body.split('\n')) {
      const f = line.replace(/\r$/, '').split('\t');
      if (
        f.length < 2 ||
        !f[0] ||
        !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(f[1])
      )
        continue;
      const r = await sql`
        INSERT INTO iclock_punches (sn, pin, punched_at, status, verify, raw)
        VALUES (${sn}, ${f[0].trim()}, ${f[1]}::timestamp,
                ${Number(f[2]) || 0}, ${Number(f[3]) || 0}, ${line})
        ON CONFLICT (sn, pin, punched_at) DO NOTHING`;
      inserted += r.count;
    }
    return inserted;
  }

  // OPERLOG trae renglones mezclados: USER ..., FP ..., FACE ..., OPLOG ...
  async saveOperLog(sn: string, body: string) {
    for (const raw of body.split('\n')) {
      const line = raw.replace(/\r$/, '');
      if (line.startsWith('USER '))
        await this.upsertUser(sn, kv(line.slice(5)));
      else if (line.startsWith('FP '))
        await this.upsertTemplate(sn, 'FP', kv(line.slice(3)));
      else if (line.startsWith('FACE '))
        await this.upsertTemplate(sn, 'FACE', kv(line.slice(5)));
      // OPLOG (bitácora del reloj) no se guarda por ahora
    }
  }

  private async upsertUser(sn: string, d: Record<string, string>) {
    const u = {
      pin: (d.PIN ?? '').trim(),
      name: d.Name ?? '',
      pri: Number(d.Pri) || 0,
      passwd: d.Passwd ?? '',
      card: d.Card ?? '',
      grp: d.Grp ?? '1',
      tz: d.TZ ?? '',
      verify: d.Verify ?? '0',
    };
    if (!u.pin) return;
    const [old] = await sql`SELECT * FROM iclock_users WHERE pin = ${u.pin}`;
    const same =
      old &&
      old.name === u.name &&
      old.pri === u.pri &&
      old.passwd === u.passwd &&
      old.card === u.card &&
      old.grp === u.grp &&
      old.tz === u.tz &&
      old.verify === u.verify;
    if (same) return;
    await sql`
      INSERT INTO iclock_users (pin, name, pri, passwd, card, grp, tz, verify, from_sn, updated_at)
      VALUES (${u.pin}, ${u.name}, ${u.pri}, ${u.passwd}, ${u.card}, ${u.grp}, ${u.tz}, ${u.verify}, ${sn}, now())
      ON CONFLICT (pin) DO UPDATE SET name = EXCLUDED.name, pri = EXCLUDED.pri,
        passwd = EXCLUDED.passwd, card = EXCLUDED.card, grp = EXCLUDED.grp, tz = EXCLUDED.tz,
        verify = EXCLUDED.verify, from_sn = EXCLUDED.from_sn, updated_at = now()`;
    await this.enqueueOthers(sn, [userCmd(u)]);
  }

  private async upsertTemplate(
    sn: string,
    kind: 'FP' | 'FACE',
    d: Record<string, string>,
  ) {
    const t = {
      pin: (d.PIN ?? '').trim(),
      kind,
      fid: Number(d.FID) || 0,
      size: Number(d.Size) || null,
      valid: d.Valid === undefined ? 1 : Number(d.Valid),
      tmp: d.TMP ?? '',
    };
    if (!t.pin || !t.tmp) return;
    const [old] = await sql`
      SELECT tmp, valid FROM iclock_templates WHERE pin = ${t.pin} AND kind = ${kind} AND fid = ${t.fid}`;
    if (old && old.tmp === t.tmp && old.valid === t.valid) return;
    await sql`
      INSERT INTO iclock_templates (pin, kind, fid, size, valid, tmp, from_sn, updated_at)
      VALUES (${t.pin}, ${kind}, ${t.fid}, ${t.size}, ${t.valid}, ${t.tmp}, ${sn}, now())
      ON CONFLICT (pin, kind, fid) DO UPDATE SET size = EXCLUDED.size, valid = EXCLUDED.valid,
        tmp = EXCLUDED.tmp, from_sn = EXCLUDED.from_sn, updated_at = now()`;
    // el reloj destino debe tener el usuario antes que su huella/rostro
    const [u] = await sql`SELECT * FROM iclock_users WHERE pin = ${t.pin}`;
    await this.enqueueOthers(sn, [...(u ? [userCmd(u)] : []), tmplCmd(t)]);
  }

  // Alta / edición / reactivación en el ERP -> el empleado aparece en todos
  // los relojes (número + nombre, sin huella) para registrarse en cualquiera.
  // Nunca borra de los relojes (las bajas se quedan, por decisión de Hector).
  async syncEmployee(employeeId: number) {
    const [e] = await sql`
      SELECT "noEmpleado", name, "paternalLastName", active FROM employees WHERE id = ${employeeId}`;
    if (!e || !e.active || !e.noEmpleado) return;
    const pin = String(e.noEmpleado);
    const name = clockName(e.name, e.paternalLastName);
    const [old] = await sql`SELECT * FROM iclock_users WHERE pin = ${pin}`;
    if (old && old.name === name) return;
    // si ya existía (p.ej. creado en el reloj) se conservan privilegio, clave, etc.
    const u = old
      ? { ...old, name }
      : {
          pin,
          name,
          pri: 0,
          passwd: '',
          card: '',
          grp: '1',
          tz: '0000000100000000',
          verify: '0',
        };
    await sql`
      INSERT INTO iclock_users (pin, name, pri, passwd, card, grp, tz, verify, from_sn, updated_at)
      VALUES (${u.pin}, ${u.name}, ${u.pri}, ${u.passwd}, ${u.card}, ${u.grp}, ${u.tz}, ${u.verify}, 'ERP', now())
      ON CONFLICT (pin) DO UPDATE SET name = EXCLUDED.name, from_sn = 'ERP', updated_at = now()`;
    await this.enqueueOthers('ERP', [userCmd(u)]);
  }

  private async enqueueOthers(fromSn: string, cmds: string[]) {
    // los que esperan sync completo ya lo recibirán todo de una vez
    const others = await sql`
      SELECT sn FROM iclock_devices WHERE enabled AND NOT needs_full_sync AND sn <> ${fromSn}`;
    for (const o of others)
      for (const cmd of cmds)
        await sql`INSERT INTO iclock_commands (sn, cmd) VALUES (${o.sn}, ${cmd})`;
  }

  // Todos los usuarios + plantillas para un reloj nuevo.
  private async enqueueFullSync(sn: string) {
    await sql.begin(async (tx: any) => {
      const users = await tx`SELECT * FROM iclock_users ORDER BY pin`;
      for (const u of users) {
        await tx`INSERT INTO iclock_commands (sn, cmd) VALUES (${sn}, ${userCmd(u)})`;
        const tmpls =
          await tx`SELECT * FROM iclock_templates WHERE pin = ${u.pin} ORDER BY kind, fid`;
        for (const t of tmpls)
          await tx`INSERT INTO iclock_commands (sn, cmd) VALUES (${sn}, ${tmplCmd(t)})`;
      }
      await tx`UPDATE iclock_devices SET needs_full_sync = false WHERE sn = ${sn}`;
    });
  }

  // /iclock/getrequest: entrega los comandos pendientes de este reloj.
  async nextCommands(dev: Device): Promise<string> {
    if (dev.needs_full_sync) await this.enqueueFullSync(dev.sn);
    await sql`
      UPDATE iclock_commands SET status = 'pending'
      WHERE sn = ${dev.sn} AND status = 'sent'
        AND sent_at < now() - make_interval(mins => ${RESEND_AFTER_MIN})`;
    const cmds = await sql`
      UPDATE iclock_commands SET status = 'sent', sent_at = now()
      WHERE id IN (SELECT id FROM iclock_commands WHERE sn = ${dev.sn} AND status = 'pending'
                   ORDER BY id LIMIT ${CMDS_PER_POLL})
      RETURNING id, cmd`;
    if (!cmds.length) return 'OK';
    return (
      [...cmds]
        .sort((a, b) => Number(a.id) - Number(b.id))
        .map((c) => `C:${c.id}:${c.cmd}`)
        .join('\n') + '\n'
    );
  }

  // /iclock/devicecmd: ID=<id>&Return=<code>&CMD=<...>, uno por renglón.
  async ackCommands(sn: string, body: string) {
    for (const line of body.split('\n')) {
      const p = new URLSearchParams(line.trim());
      const id = Number(p.get('ID'));
      if (!id || !p.has('Return')) continue;
      const code = Number(p.get('Return'));
      await sql`
        UPDATE iclock_commands SET status = ${code === 0 ? 'ok' : 'error'},
          return_code = ${code}, acked_at = now()
        WHERE id = ${id} AND sn = ${sn}`;
    }
  }
}
