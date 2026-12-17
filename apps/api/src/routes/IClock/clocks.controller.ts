import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from 'src/interceptors/auth/authorization.guard';
import { ZodPiPe } from 'src/interceptors/validation/validation.pipe';
import { ClocksService } from './clocks.service';
import {
  clockWeekSchema,
  enableDeviceSchema,
  manualPunchSchema,
} from './clocks.schema';

// Pantallas del ERP para los relojes (con sesión). El receptor de los relojes
// es /iclock (público) en iclock.controller.ts.
@Controller('clocks')
@UseGuards(new AuthGuard('assistance'))
export class ClocksController {
  constructor(private readonly clocks: ClocksService) {}

  @Get('devices')
  devices() {
    return this.clocks.devices();
  }

  @Get('week/:date')
  week(@Param(new ZodPiPe(clockWeekSchema)) params) {
    return this.clocks.week(params);
  }

  @Get('enrollment')
  enrollment() {
    return this.clocks.enrollment();
  }

  @Post('manual')
  addManual(@Body(new ZodPiPe(manualPunchSchema)) body) {
    return this.clocks.addManual(body);
  }

  @Post('devices/enable')
  enableDevice(@Body(new ZodPiPe(enableDeviceSchema)) body) {
    return this.clocks.enableDevice(body);
  }
}
