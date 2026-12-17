import { Module } from '@nestjs/common';
import { IClockController } from './iclock.controller';
import { IClockService } from './iclock.service';

@Module({
  controllers: [IClockController],
  providers: [IClockService],
})
export class IClockModule {}
