import { Module } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { EmployeesController } from './employees.controller';
import { ContextProvider } from 'src/interceptors/context.provider';
import { IClockService } from '../../IClock/iclock.service';

@Module({
  controllers: [EmployeesController],
  providers: [
    EmployeesService,
    IClockService,
    ContextProvider,
    {
      provide: 'MODULE',
      useValue: 'hr',
    },
  ],
})
export class EmployeesModule {}
