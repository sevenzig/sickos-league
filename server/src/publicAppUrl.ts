/** Canonical public app origin for links in email and GroupMe. */
export function getAppBaseUrl(): string {
  return (process.env.APP_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
}

const UUID_RE =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

/** League segment in public URLs: 8-char prefix for UUIDs (matches client `getLeagueUrl`). */
export function publicLeagueIdSegment(leagueId: string): string {
  const id = leagueId.trim();
  if (UUID_RE.test(id)) return id.slice(0, 8);
  return id;
}

/** Absolute URL under `/leagues/{shortId}/…` (path without leading slash, e.g. `lineups`). */
export function buildPublicLeagueUrl(leagueId: string, path = ''): string {
  const segment = publicLeagueIdSegment(leagueId);
  const suffix = path ? `/${path.replace(/^\//, '')}` : '';
  return `${getAppBaseUrl()}/leagues/${segment}${suffix}`;
}