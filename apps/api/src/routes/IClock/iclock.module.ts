import { Module } from '@nestjs/common';
import { IClockController } from './iclock.controller';

@Module({
  controllers: [IClockController],
})
export class IClockModule {}
