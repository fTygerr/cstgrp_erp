import { All, Controller, Header, Req } from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { IClockService } from './iclock.service';

// Receptor ADMS/PUSH de los relojes checadores ZKTeco (MB360 Plus).
// Público a propósito (el reloj no puede iniciar sesión): sólo atiende a
// relojes dados de alta en iclock_devices con enabled = true. Un reloj
// desconocido queda registrado con enabled = false (así sale su serial) y
// no recibe ni guarda nada hasta que se habilite.
// El reloj NO soporta HTTPS: la ruta HTTP sin redirect vive en Traefik.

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
  constructor(private readonly iclock: IClockService) {}

  @All('*')
  @Header('Content-Type', 'text/plain')
  async handle(@Req() req: FastifyRequest & { rawBody?: Buffer }) {
    const url = new URL(req.url, 'http://x');
    const sn = url.searchParams.get('SN') || '';
    const table = url.searchParams.get('table') || '';
    const p = url.pathname;
    const body = req.rawBody
      ? req.rawBody.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : '';

    // log corto (las plantillas de huella/rostro son largas)
    if (p !== '/iclock/getrequest' || url.searchParams.has('INFO'))
      console.log(
        'ICLOCK ' +
          JSON.stringify({
            method: req.method,
            url: req.url,
            ip: req.ip,
            size: body.length,
            body: body.slice(0, 300),
          }),
      );

    const dev = await this.iclock.touch(sn, req.ip);
    if (!dev || !dev.enabled) return 'unknown device';

    if (p === '/iclock/cdata' && req.method === 'GET') return options(sn);
    if (p === '/iclock/push') return options(sn);
    if (p === '/iclock/registry') return 'RegistryCode=cstgrp' + sn;

    if (p === '/iclock/cdata' && req.method === 'POST') {
      if (table === 'ATTLOG') await this.iclock.savePunches(sn, body);
      else if (table === 'OPERLOG') await this.iclock.saveOperLog(sn, body);
      else if (table === 'options') await this.iclock.saveOptions(sn, body);
      return 'OK';
    }
    if (p === '/iclock/getrequest') {
      const info = url.searchParams.get('INFO');
      if (info) await this.iclock.saveInfo(sn, info);
      return this.iclock.nextCommands(dev);
    }
    if (p === '/iclock/devicecmd') {
      await this.iclock.ackCommands(sn, body);
      return 'OK';
    }
    return 'OK';
  }
}
