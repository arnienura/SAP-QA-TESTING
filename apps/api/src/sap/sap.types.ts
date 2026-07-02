export type QueryApi = 'EmployeeTime';

export interface EmployeeTimeQueryInput {
  api: QueryApi;
  userId?: string;
  rangeStart: string;
  rangeEnd: string;
}

export interface EmployeeTimeRow {
  recordId: string;
  userId: string;
  approvalStatus: string | null;
  leaveTypeCode: string | null;
  leaveTypeName: string | null;
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  quantityInHours: string | null;
  quantityInDays: string | null;
  absenceDurationCategory: string | null;
  comment: string | null;
  lastModified: string | null;
}

export interface UserProfile {
  userId: string;
  email: string | null;
  displayName: string | null;
  defaultFullName: string | null;
  department: string | null;
}

export interface EmployeeTimeSummary {
  totalRecords: number;
  uniqueUsers: number;
  approvalStatusCounts: Record<string, number>;
  leaveTypeCounts: Record<string, number>;
}

export interface EmployeeTimeQueryResult {
  queryStatus: 'success';
  api: QueryApi;
  message: string;
  rangeStart: string;
  rangeEnd: string;
  userProfile: UserProfile | null;
  rows: EmployeeTimeRow[];
  summary: EmployeeTimeSummary;
}

export interface SafetyRoleQueryInput {
  userId: string;
}

export interface PicklistOption {
  picklistId: string;
  code: string;
  label: string | null;
  status: string | null;
}

export interface SafetyRoleAssignment {
  recordId: string;
  source: 'Background_SafetyRoles' | 'cust_SafetyRolesDetails';
  safetyRoleCode: string | null;
  safetyRoleLabel: string | null;
  certificationTypeCode: string | null;
  certificationTypeLabel: string | null;
  startDate: string | null;
  endDate: string | null;
  lastModified: string | null;
  isCurrent: boolean;
}

export interface SafetyRoleQueryResult {
  queryStatus: 'success';
  message: string;
  userProfile: UserProfile | null;
  assignments: SafetyRoleAssignment[];
  sourceSummary: {
    backgroundCount: number;
    customCount: number;
  };
  availableSafetyRoles: PicklistOption[];
  availableCertificationTypes: PicklistOption[];
}

export interface ApiPlaygroundRequest {
  path: string;
  queryParams?: Record<string, string>;
  accept?: string;
}

export interface ApiPlaygroundPreset {
  id: string;
  title: string;
  description: string;
  path: string;
  accept: string;
  queryParams: Record<string, string>;
}

export interface ApiPlaygroundOptionsResponse {
  queryStatus: 'success';
  baseUrl: string;
  presets: ApiPlaygroundPreset[];
  notes: string[];
}

export interface ApiPlaygroundResponse {
  queryStatus: 'success';
  method: 'GET';
  requestUrl: string;
  status: number;
  headers: Record<string, string>;
  body: unknown;
}
