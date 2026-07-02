import { Injectable } from '@nestjs/common';
import { escapeODataString, getUserIdLookupCandidates } from '../common/user-id.util';
import { SapClientService } from './sap-client.service';
import { PicklistOption, UserProfile } from './sap.types';

interface SapUserRecord {
  userId: string;
  email: string | null;
  displayName: string | null;
  defaultFullName: string | null;
  department: string | null;
}

interface SapPicklistValueRecord {
  PickListV2_id: string;
  externalCode: string;
  label_defaultValue: string | null;
  label_en_US: string | null;
  label_en_GB: string | null;
  status: string | null;
}

@Injectable()
export class SapDirectoryService {
  constructor(private readonly sapClientService: SapClientService) {}

  async getUserProfile(userId: string): Promise<UserProfile | null> {
    for (const candidate of getUserIdLookupCandidates(userId)) {
      const users = await this.sapClientService.getODataCollection<SapUserRecord>('/odata/v2/User', {
        $format: 'json',
        $filter: `userId eq '${escapeODataString(candidate)}'`,
        $top: '1',
      });

      const user = users[0];
      if (user) {
        return {
          userId: user.userId,
          email: user.email,
          displayName: user.displayName,
          defaultFullName: user.defaultFullName,
          department: user.department,
        };
      }
    }

    return null;
  }

  async getPicklistValues(picklistId: string, onlyActive = true): Promise<PicklistOption[]> {
    const filters = [`PickListV2_id eq '${escapeODataString(picklistId)}'`];
    if (onlyActive) {
      filters.push(`status eq 'A'`);
    }

    const results = await this.sapClientService.getODataCollection<SapPicklistValueRecord>(
      '/odata/v2/PickListValueV2',
      {
        $format: 'json',
        $filter: filters.join(' and '),
      },
    );

    const uniqueItems = new Map<string, PicklistOption>();

    for (const item of results) {
      const option: PicklistOption = {
        picklistId: item.PickListV2_id,
        code: item.externalCode,
        label: item.label_defaultValue ?? item.label_en_GB ?? item.label_en_US ?? null,
        status: item.status,
      };

      const dedupeKey = `${option.picklistId}:${option.code}:${option.label ?? ''}`;
      if (!uniqueItems.has(dedupeKey)) {
        uniqueItems.set(dedupeKey, option);
      }
    }

    return [...uniqueItems.values()]
      .map((item) => ({
        picklistId: item.picklistId,
        code: item.code,
        label: item.label,
        status: item.status,
      }))
      .sort((left, right) => (left.label ?? left.code).localeCompare(right.label ?? right.code));
  }
}
