import { Body, Controller, Get, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiPlaygroundOptionsResponse,
  ApiPlaygroundRequest,
  SafetyRoleQueryInput,
} from './sap.types';
import { SapClientService } from './sap-client.service';
import { SafetyRoleService } from './safety-role.service';

@Controller()
export class SapToolsController {
  constructor(
    private readonly configService: ConfigService,
    private readonly sapClientService: SapClientService,
    private readonly safetyRoleService: SafetyRoleService,
  ) {}

  @Post('/safety-role/query')
  async querySafetyRole(@Body() input: SafetyRoleQueryInput) {
    return this.safetyRoleService.query(input.userId);
  }

  @Get('/api-playground/options')
  getApiPlaygroundOptions(): ApiPlaygroundOptionsResponse {
    const presets: ApiPlaygroundOptionsResponse['presets'] = [
      {
        id: 'employee-time',
        title: 'EmployeeTime by user and date range',
        description: 'Read leave records for one user in a date range with the core leave fields.',
        path: '/odata/v2/EmployeeTime',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $filter:
            "userId eq 'S122356' and startDate le datetime'2026-12-31T00:00:00' and endDate ge datetime'2026-01-01T00:00:00'",
          $select:
            'externalCode,userId,approvalStatus,timeType,startDate,endDate,startTime,endTime,quantityInHours,quantityInDays,absenceDurationCategory,comment,lastModifiedDateTime',
          $orderby: 'startDate asc,endDate asc',
          $top: '25',
        },
      },
      {
        id: 'safety-role-custom',
        title: 'Custom safety roles by user',
        description: 'Read the custom MDF object that stores safety role assignments.',
        path: '/odata/v2/cust_SafetyRoles',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $filter: "externalCode eq 'S41447'",
          $expand: 'cust_toSafetyRolesDetails',
          $select:
            'externalCode,effectiveStartDate,cust_toSafetyRolesDetails/externalCode,cust_toSafetyRolesDetails/cust_SafetyRole,cust_toSafetyRolesDetails/cust_CertificationType,cust_toSafetyRolesDetails/cust_StartDate,cust_toSafetyRolesDetails/cust_EndDate,cust_toSafetyRolesDetails/lastModifiedDateTime',
        },
      },
      {
        id: 'picklist-safety-role',
        title: 'Available safety role types',
        description: 'Read all active values in the safetyRole picklist.',
        path: '/odata/v2/PickListValueV2',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $filter: "PickListV2_id eq 'safetyRole' and status eq 'A'",
          $select: 'PickListV2_id,externalCode,label_defaultValue,label_en_GB,label_en_US,status',
          $orderby: 'externalCode asc',
        },
      },
      {
        id: 'picklist-certification-type',
        title: 'Available certification types',
        description: 'Read all active values in the certificationType picklist.',
        path: '/odata/v2/PickListValueV2',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $filter: "PickListV2_id eq 'certificationType' and status eq 'A'",
          $select: 'PickListV2_id,externalCode,label_defaultValue,label_en_GB,label_en_US,status',
          $orderby: 'externalCode asc',
        },
      },
      {
        id: 'emp-job-current',
        title: 'Current EmpJob with org hierarchy',
        description: 'Read latest EmpJob rows with manager, business unit, division, and department.',
        path: '/odata/v2/EmpJob',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $filter: "effectiveLatestChange eq true and userId eq 'S41447'",
          $expand: 'managerUserNav,businessUnitNav,divisionNav,departmentNav',
        },
      },
      {
        id: 'fo-business-unit',
        title: 'Business units',
        description: 'Read business units ordered by external code.',
        path: '/odata/v2/FOBusinessUnit',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $orderby: 'externalCode asc',
          $select: 'externalCode,name,description,status',
        },
      },
      {
        id: 'fo-division',
        title: 'Divisions with business units',
        description: 'Read divisions and expand the linked business unit.',
        path: '/odata/v2/FODivision',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $orderby: 'externalCode asc',
          $expand: 'cust_toBusinessUnit',
          $select:
            'externalCode,name,description,status,cust_toBusinessUnit/externalCode,cust_toBusinessUnit/name,cust_toBusinessUnit/description',
        },
      },
      {
        id: 'fo-department',
        title: 'Departments with divisions',
        description: 'Read departments and expand the linked division.',
        path: '/odata/v2/FODepartment',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $orderby: 'externalCode asc',
          $expand: 'cust_toDivision',
          $select:
            'externalCode,name,description,status,cust_toDivision/externalCode,cust_toDivision/name,cust_toDivision/description',
        },
      },
      {
        id: 'user-profile',
        title: 'User profile and email',
        description: 'Read one user profile, including the key identity and contact fields.',
        path: '/odata/v2/User',
        accept: 'application/json',
        queryParams: {
          $format: 'json',
          $top: '1',
          $select: 'userId,email,empId,displayName,defaultFullName,department',
          $filter: "userId eq 'S41447'",
        },
      },
    ];

    return {
      queryStatus: 'success',
      baseUrl: this.configService.getOrThrow<string>('SAP_BASE_URL'),
      presets,
      notes: [
        'This playground sends GET requests to the configured SAP base URL using the same OAuth flow as the app.',
        'Use relative paths starting with /odata/v2/.',
        'Several presets include sample user IDs and dates. Replace those values before testing a different record.',
        'JSON is easiest to read, but you can switch the Accept header when needed.',
      ],
    };
  }

  @Post('/api-playground/request')
  async runApiPlayground(@Body() input: ApiPlaygroundRequest) {
    const trimmedPath = input.path.trim();
    const path = trimmedPath.startsWith('/odata/v2/')
      ? trimmedPath
      : `/odata/v2/${trimmedPath.replace(/^\/+/, '')}`;

    const result = await this.sapClientService.requestRaw(
      path,
      input.queryParams,
      input.accept || 'application/json',
    );

    return {
      queryStatus: 'success',
      method: 'GET' as const,
      requestUrl: result.requestUrl,
      status: result.status,
      headers: result.headers,
      body: result.body,
    };
  }
}
