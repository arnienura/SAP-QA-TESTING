export function getUserIdLookupCandidates(userId: string): string[] {
  const trimmed = userId.trim();
  if (!trimmed) {
    return [];
  }

  const candidates = [trimmed];
  if (/^[sS][iI]\d+$/.test(trimmed)) {
    candidates.push(`si${trimmed.slice(2)}`);
  }

  return [...new Set(candidates)];
}

export function escapeODataString(value: string): string {
  return value.replaceAll("'", "''");
}
