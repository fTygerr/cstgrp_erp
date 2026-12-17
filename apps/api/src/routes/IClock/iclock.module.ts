import { Module } from '@nestjs/common';
import { IClockController } from './iclock.controller';
import { IClockService } from './iclock.service';
import { ClocksController } from './clocks.controller';
import { ClocksService } from './clocks.service';
import { ContextProvider } from 'src/interceptors/context.provider';

@Module({
  controllers: [IClockController, ClocksController],
  providers: [
    IClockService,
    ClocksService,
    ContextProvider,
    { provide: 'MODULE', useValue: 'hr' },
  ],
})
export class IClockModule {}
