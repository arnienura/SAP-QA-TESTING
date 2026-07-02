import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { formatDateTime, parseSapDate } from '../common/date.util';
import { escapeODataString, getUserIdLookupCandidates } from '../common/user-id.util';
import { SafetyRoleAssignment, SafetyRoleQueryResult } from './sap.types';
import { SapClientService } from './sap-client.service';
import { SapDirectoryService } from './sap-directory.service';

interface BackgroundSafetyRoleRecord {
  backgroundElementId: string;
  userId: string;
  safetyRole: string | null;
  certificationType: string | null;
  startDate: string | null;
  endDate: string | null;
  lastModifiedDate: string | null;
}

interface CustomSafetyRoleParent {
  externalCode: string;
  effectiveStartDate: string | null;
  cust_toSafetyRolesDetails?: {
    results: CustomSafetyRoleDetail[];
  };
}

interface CustomSafetyRoleDetail {
  externalCode: string;
  cust_SafetyRole: string | null;
  cust_CertificationType: string | null;
  cust_StartDate: string | null;
  cust_EndDate: string | null;
  lastModifiedDateTime: string | null;
}

@Injectable()
export class SafetyRoleService {
  constructor(
    private readonly configService: ConfigService,
    private readonly sapClientService: SapClientService,
    private readonly sapDirectoryService: SapDirectoryService,
  ) {}

  async query(userId: string): Promise<SafetyRoleQueryResult> {
    const timezone = this.configService.get<string>('APP_TIMEZONE') ?? 'Australia/Melbourne';
    const userIdCandidates = getUserIdLookupCandidates(userId);
    const userIdFilter = this.buildCandidateFilter('userId', userIdCandidates);
    const externalCodeFilter = this.buildCandidateFilter('externalCode', userIdCandidates);

    const [userProfile, backgroundRecords, customParents, availableSafetyRoles, availableCertificationTypes] =
      await Promise.all([
        this.sapDirectoryService.getUserProfile(userId),
        this.sapClientService.getODataCollection<BackgroundSafetyRoleRecord>('/odata/v2/Background_SafetyRoles', {
          $format: 'json',
          $filter: userIdFilter,
        }),
        this.sapClientService.getODataCollection<CustomSafetyRoleParent>('/odata/v2/cust_SafetyRoles', {
          $format: 'json',
          $filter: externalCodeFilter,
          $expand: 'cust_toSafetyRolesDetails',
        }),
        this.sapDirectoryService.getPicklistValues('safetyRole'),
        this.sapDirectoryService.getPicklistValues('certificationType'),
      ]);

    const safetyRoleMap = new Map(availableSafetyRoles.map((item) => [item.code, item.label]));
    const certificationTypeMap = new Map(
      availableCertificationTypes.map((item) => [item.code, item.label]),
    );

    const backgroundAssignments = backgroundRecords.map<SafetyRoleAssignment>((record) =>
      this.toAssignment({
        recordId: record.backgroundElementId,
        source: 'Background_SafetyRoles',
        safetyRoleCode: record.safetyRole,
        safetyRoleLabel: record.safetyRole ? safetyRoleMap.get(record.safetyRole) ?? null : null,
        certificationTypeCode: record.certificationType,
        certificationTypeLabel: record.certificationType
          ? certificationTypeMap.get(record.certificationType) ?? null
          : null,
        startDate: record.startDate,
        endDate: record.endDate,
        lastModified: record.lastModifiedDate,
        timezone,
      }),
    );

    const customAssignments = customParents.flatMap((parent) =>
      (parent.cust_toSafetyRolesDetails?.results ?? []).map<SafetyRoleAssignment>((detail) =>
        this.toAssignment({
          recordId: `${parent.externalCode}:${detail.externalCode}`,
          source: 'cust_SafetyRolesDetails',
          safetyRoleCode: detail.cust_SafetyRole,
          safetyRoleLabel: detail.cust_SafetyRole
            ? safetyRoleMap.get(detail.cust_SafetyRole) ?? null
            : null,
          certificationTypeCode: detail.cust_CertificationType,
          certificationTypeLabel: detail.cust_CertificationType
            ? certificationTypeMap.get(detail.cust_CertificationType) ?? null
            : null,
          startDate: detail.cust_StartDate,
          endDate: detail.cust_EndDate,
          lastModified: detail.lastModifiedDateTime,
          timezone,
        }),
      ),
    );

    const assignments = [...backgroundAssignments, ...customAssignments].sort((left, right) => {
      const leftDate = left.startDate ? new Date(left.startDate).getTime() : Number.MAX_SAFE_INTEGER;
      const rightDate = right.startDate ? new Date(right.startDate).getTime() : Number.MAX_SAFE_INTEGER;
      return leftDate - rightDate;
    });

    return {
      queryStatus: 'success',
      message: `Found ${assignments.length} safety role assignment${assignments.length === 1 ? '' : 's'} for ${userId}.`,
      userProfile,
      assignments,
      sourceSummary: {
        backgroundCount: backgroundAssignments.length,
        customCount: customAssignments.length,
      },
      availableSafetyRoles,
      availableCertificationTypes,
    };
  }

  private buildCandidateFilter(fieldName: string, candidates: string[]): string {
    const filters = candidates.map((candidate) => `${fieldName} eq '${escapeODataString(candidate)}'`);
    return filters.length === 1 ? filters[0] : `(${filters.join(' or ')})`;
  }

  private toAssignment(input: {
    recordId: string;
    source: SafetyRoleAssignment['source'];
    safetyRoleCode: string | null;
    safetyRoleLabel: string | null;
    certificationTypeCode: string | null;
    certificationTypeLabel: string | null;
    startDate: string | null;
    endDate: string | null;
    lastModified: string | null;
    timezone: string;
  }): SafetyRoleAssignment {
    const startDate = parseSapDate(input.startDate);
    const endDate = parseSapDate(input.endDate);
    const lastModified = parseSapDate(input.lastModified);
    const today = new Date();
    const isCurrent =
      (!startDate || startDate.getTime() <= today.getTime()) &&
      (!endDate || endDate.getTime() >= today.getTime());

    return {
      recordId: input.recordId,
      source: input.source,
      safetyRoleCode: input.safetyRoleCode,
      safetyRoleLabel: input.safetyRoleLabel,
      certificationTypeCode: input.certificationTypeCode,
      certificationTypeLabel: input.certificationTypeLabel,
      startDate: formatDateTime(startDate, input.timezone, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      }),
      endDate: formatDateTime(endDate, input.timezone, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      }),
      lastModified: formatDateTime(lastModified, input.timezone),
      isCurrent,
    };
  }
}
