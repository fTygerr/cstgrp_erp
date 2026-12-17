import { All, Controller, Header, Req } from '@nestjs/common';
import { FastifyRequest } from 'fastify';

// Receptor ADMS/PUSH de los relojes checadores ZKTeco (MB360 Plus).
// FASE DE PRUEBA: sólo registra en el log del contenedor lo que manda el reloj
// y contesta el handshake mínimo. No escribe en la base.
// Es público a propósito (el reloj no puede iniciar sesión): sólo responde a
// los números de serie de ICLOCK_ALLOWED_SN.
// El reloj NO soporta HTTPS: la ruta HTTP sin redirect vive en Traefik.
const ALLOWED = (process.env.ICLOCK_ALLOWED_SN || 'BQC2263000158')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const options = (sn: string) =>
  [
    `GET OPTION FROM: ${sn}`,
    'ATTLOGStamp=None',
    'OPERLOGStamp=None',
    'ATTPHOTOStamp=None',
    'ErrorDelay=30',
    'Delay=10',
    'TransTimes=00:00;14:05',
    'TransInterval=1',
    'TransFlag=TransData AttLog OpLog EnrollUser ChgUser EnrollFP ChgFP FACE',
    'Realtime=1',
    'Encrypt=None',
    'ServerVer=2.4.1',
    'PushProtVer=2.4.1',
  ].join('\r\n') + '\r\n';

@Controller('iclock')
export class IClockController {
  @All('*')
  @Header('Content-Type', 'text/plain')
  handle(@Req() req: FastifyRequest & { rawBody?: Buffer }) {
    const url = new URL(req.url, 'http://x');
    const sn = url.searchParams.get('SN') || '';
    const allowed = ALLOWED.includes(sn);
    const body = req.rawBody
      ? req.rawBody.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : req.body
          ? JSON.stringify(req.body)
          : '';
    console.log(
      'ICLOCK ' +
        JSON.stringify({
          at: new Date().toISOString(),
          ip: req.ip,
          method: req.method,
          url: req.url,
          sn,
          allowed,
          ua: req.headers['user-agent'] || null,
          ctype: req.headers['content-type'] || null,
          size: body.length,
          body: body.slice(0, 20000),
        }),
    );

    if (!allowed) return 'unknown device';
    const p = url.pathname;
    if (p === '/iclock/cdata' && req.method === 'GET') return options(sn);
    if (p === '/iclock/push') return options(sn);
    if (p === '/iclock/registry') return 'RegistryCode=cstgrp' + sn;
    // POST cdata (ATTLOG/OPERLOG), getrequest, devicecmd, ping...
    return 'OK';
  }
}
