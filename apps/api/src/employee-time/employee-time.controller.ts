import { Body, Controller, Get, Post } from '@nestjs/common';
import { EmployeeTimeService } from './employee-time.service';
import { EmployeeTimeQueryInput } from '../sap/sap.types';

@Controller()
export class EmployeeTimeController {
  constructor(private readonly employeeTimeService: EmployeeTimeService) {}

  @Get('/health')
  getHealth() {
    return { status: 'ok' };
  }

  @Get('/query-options')
  getQueryOptions() {
    return {
      apis: [
        {
          value: 'EmployeeTime',
          label: 'EmployeeTime',
        },
      ],
    };
  }

  @Post('/employee-time/query')
  async query(@Body() input: EmployeeTimeQueryInput) {
    return this.employeeTimeService.query(input);
  }
}
