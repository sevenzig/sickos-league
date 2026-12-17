/** Redact sensitive fragments from GroupMe API error text before persisting or logging. */
export function sanitizeGroupMeError(status: number, body: string): string {
  const snippet = body.replace(/access_token=[^&\s]+/gi, 'access_token=[redacted]').slice(0, 200);
  return `HTTP ${status}${snippet ? `: ${snippet}` : ''}`;
}

export async function validateGroupMeBotInGroup(
  groupId: string,
  botId: string,
  accessToken: string
): Promise<{ ok: boolean; error?: string }> {
  const url = new URL('https://api.groupme.com/v3/bots');
  url.searchParams.set('token', accessToken);

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    return { ok: false, error: sanitizeGroupMeError(res.status, body) };
  }

  const json = (await res.json()) as { response?: Array<{ bot_id?: string; group_id?: string }> };
  const bots = json.response ?? [];
  const found = bots.some((b) => b.bot_id === botId && b.group_id === groupId);
  if (!found) {
    return { ok: false, error: 'Bot id is not registered on that GroupMe group' };
  }
  return { ok: true };
}