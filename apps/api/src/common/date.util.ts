const SAP_DATE_PATTERN = /\/Date\(([-\d]+)(?:([+-]\d{4}))?\)\//;

export function parseSapDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }

  const match = value.match(SAP_DATE_PATTERN);
  if (!match) {
    return null;
  }

  const milliseconds = Number(match[1]);
  if (Number.isNaN(milliseconds)) {
    return null;
  }

  return new Date(milliseconds);
}

export function formatDateTime(
  value: Date | null,
  timezone: string,
  options?: Intl.DateTimeFormatOptions,
): string | null {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat('en-AU', {
    timeZone: timezone,
    ...(options ?? {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  }).format(value);
}

export function formatTimeValue(value: string | null | undefined, timezone: string): string | null {
  const parsed = parseSapDate(value);
  if (parsed) {
    return formatDateTime(parsed, timezone, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  return value ?? null;
}

export function toSapDateTimeLiteral(value: string): string {
  return `datetime'${new Date(value).toISOString().replace('.000Z', '')}'`;
}
