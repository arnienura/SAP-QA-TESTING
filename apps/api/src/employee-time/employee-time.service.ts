import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  formatDateTime,
  formatTimeValue,
  parseSapDate,
  toSapDateTimeLiteral,
} from '../common/date.util';
import { escapeODataString, getUserIdLookupCandidates } from '../common/user-id.util';
import { SapClientService } from '../sap/sap-client.service';
import {
  EmployeeTimeQueryInput,
  EmployeeTimeQueryResult,
  EmployeeTimeRow,
} from '../sap/sap.types';
import { SapDirectoryService } from '../sap/sap-directory.service';

interface SapEmployeeTimeRecord {
  externalCode: string;
  userId: string;
  approvalStatus: string | null;
  timeType: string | null;
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  quantityInHours: string | null;
  quantityInDays: string | null;
  absenceDurationCategory: string | null;
  comment: string | null;
  lastModifiedDateTime: string | null;
}

@Injectable()
export class EmployeeTimeService {
  constructor(
    private readonly configService: ConfigService,
    private readonly sapClientService: SapClientService,
    private readonly sapDirectoryService: SapDirectoryService,
  ) {}

  async query(input: EmployeeTimeQueryInput): Promise<EmployeeTimeQueryResult> {
    const [rows, userProfile] = await Promise.all([
      this.sapClientService.getODataCollection<SapEmployeeTimeRecord>('/odata/v2/EmployeeTime', {
        $format: 'json',
        $filter: this.buildFilter(input),
      }),
      input.userId?.trim() ? this.sapDirectoryService.getUserProfile(input.userId.trim()) : Promise.resolve(null),
    ]);
    const sortedRows = [...rows].sort((left, right) => {
      const leftStart = parseSapDate(left.startDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const rightStart = parseSapDate(right.startDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;

      if (leftStart !== rightStart) {
        return leftStart - rightStart;
      }

      const leftEnd = parseSapDate(left.endDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const rightEnd = parseSapDate(right.endDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;

      return leftEnd - rightEnd;
    });

    const leaveTypeNames = await this.sapClientService.resolveLeaveTypeNames(
      sortedRows.map((row) => row.timeType),
    );
    const timezone = this.configService.get<string>('APP_TIMEZONE') ?? 'Australia/Melbourne';

    const formattedRows: EmployeeTimeRow[] = sortedRows.map((row) => {
      const startDate = parseSapDate(row.startDate);
      const endDate = parseSapDate(row.endDate);
      const lastModified = parseSapDate(row.lastModifiedDateTime);
      const leaveTypeName = row.timeType ? leaveTypeNames[row.timeType] ?? null : null;

      return {
        recordId: row.externalCode,
        userId: row.userId,
        approvalStatus: row.approvalStatus,
        leaveTypeCode: row.timeType,
        leaveTypeName,
        startDate: formatDateTime(startDate, timezone, {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        }),
        endDate: formatDateTime(endDate, timezone, {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        }),
        startTime: formatTimeValue(row.startTime, timezone),
        endTime: formatTimeValue(row.endTime, timezone),
        quantityInHours: row.quantityInHours,
        quantityInDays: row.quantityInDays,
        absenceDurationCategory: row.absenceDurationCategory,
        comment: row.comment?.trim() || null,
        lastModified: formatDateTime(lastModified, timezone),
      };
    });

    const summary = {
      totalRecords: formattedRows.length,
      uniqueUsers: new Set(formattedRows.map((row) => row.userId)).size,
      approvalStatusCounts: this.countBy(formattedRows, (row) => row.approvalStatus ?? 'UNKNOWN'),
      leaveTypeCounts: this.countBy(
        formattedRows,
        (row) => row.leaveTypeName ?? row.leaveTypeCode ?? 'UNKNOWN',
      ),
    };

    return {
      queryStatus: 'success',
      api: input.api,
      message: `Fetched ${formattedRows.length} record${formattedRows.length === 1 ? '' : 's'}.`,
      rangeStart: input.rangeStart,
      rangeEnd: input.rangeEnd,
      userProfile,
      rows: formattedRows,
      summary,
    };
  }

  private buildFilter(input: EmployeeTimeQueryInput): string {
    const filters = [
      `startDate le ${toSapDateTimeLiteral(input.rangeEnd)}`,
      `endDate ge ${toSapDateTimeLiteral(input.rangeStart)}`,
    ];

    if (input.userId?.trim()) {
      const userIdFilters = getUserIdLookupCandidates(input.userId)
        .map((candidate) => `userId eq '${escapeODataString(candidate)}'`);
      filters.push(
        userIdFilters.length === 1 ? userIdFilters[0] : `(${userIdFilters.join(' or ')})`,
      );
    }

    return filters.join(' and ');
  }

  private countBy<T>(items: T[], getKey: (item: T) => string) {
    return items.reduce<Record<string, number>>((acc, item) => {
      const key = getKey(item);
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
  }
}
