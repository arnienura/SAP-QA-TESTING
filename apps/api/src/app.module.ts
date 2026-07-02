import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { EmployeeTimeController } from './employee-time/employee-time.controller';
import { EmployeeTimeService } from './employee-time/employee-time.service';
import { SapAuthService } from './sap/sap-auth.service';
import { SapClientService } from './sap/sap-client.service';
import { SapDirectoryService } from './sap/sap-directory.service';
import { SafetyRoleService } from './sap/safety-role.service';
import { SapToolsController } from './sap/sap-tools.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    HttpModule,
  ],
  controllers: [EmployeeTimeController, SapToolsController],
  providers: [
    EmployeeTimeService,
    SapAuthService,
    SapClientService,
    SapDirectoryService,
    SafetyRoleService,
  ],
})
export class AppModule {}
