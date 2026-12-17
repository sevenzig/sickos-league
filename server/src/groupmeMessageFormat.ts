import { dbTeamNameToDisplayAbbr } from './nflEspn.js';

/** "Philadelphia×2, Kansas City×1" → "PHI×2, KC×1" */
export function nflStartCountSegment(segment: string): string {
  return segment
    .split(', ')
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const timesIdx = trimmed.lastIndexOf('×');
      if (timesIdx <= 0) return trimmed;
      const name = trimmed.slice(0, timesIdx);
      const mult = trimmed.slice(timesIdx);
      return `${dbTeamNameToDisplayAbbr(name)}${mult}`;
    })
    .filter(Boolean)
    .join(', ');
}

/** Multiline block from _build_league_start_counts_text (manager: Team×n, …). */
export function formatGroupMeStartCountsBlock(raw: string): string {
  const lines = raw.trim().split('\n').filter(Boolean);
  if (lines.length === 0) return '';
  return lines
    .map((line) => {
      const colon = line.indexOf(': ');
      if (colon === -1) return line;
      const label = line.slice(0, colon);
      const counts = nflStartCountSegment(line.slice(colon + 2));
      return `${label}: ${counts}`;
    })
    .join('\n');
}

/** Comma-separated manager names → bulleted lines for chat readability. */
export function formatGroupMeManagerList(csv: string, emptyLabel: string): string {
  const trimmed = csv.trim();
  if (!trimmed) return `  ${emptyLabel}`;
  return trimmed
    .split(', ')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => `  • ${name}`)
    .join('\n');
}

/** Fantasy team name → 3-letter tag for scoreboard lines (fallback when not in NFL map). */
export function fantasyTeamShortCode(teamName: string): string {
  const compact = teamName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (compact.length >= 3) return compact.slice(0, 3);
  return teamName.slice(0, 3).toUpperCase().padEnd(3, ' ');
}

export interface MissingManagerDetail {
  display_name: string;
  mention_user_id?: string | null;
}

export interface GroupMeMentionsAttachment {
  type: 'mentions';
  user_ids: string[];
  loci: [number, number][];
}

/** Still-need list; @mention text for managers linked via the bot. */
export function formatGroupMeMissingManagerList(
  items: MissingManagerDetail[],
  emptyLabel: string
): { block: string; mentionTexts: Array<{ userId: string; mentionText: string }> } {
  if (!items.length) {
    return { block: `  ${emptyLabel}`, mentionTexts: [] };
  }
  const mentionTexts: Array<{ userId: string; mentionText: string }> = [];
  const lines = items.map((item) => {
    const name = String(item.display_name ?? '').trim();
    const userId = item.mention_user_id ? String(item.mention_user_id).trim() : '';
    if (userId && name) {
      const mentionText = `@${name}`;
      mentionTexts.push({ userId, mentionText });
      return `  • ${mentionText}`;
    }
    return `  • ${name}`;
  });
  return { block: lines.join('\n'), mentionTexts };
}

export function buildGroupMeMentionsAttachment(
  messageText: string,
  mentionTexts: Array<{ userId: string; mentionText: string }>
): GroupMeMentionsAttachment | undefined {
  const user_ids: string[] = [];
  const loci: [number, number][] = [];
  for (const m of mentionTexts) {
    const idx = messageText.indexOf(m.mentionText);
    if (idx < 0) continue;
    user_ids.push(m.userId);
    loci.push([idx, m.mentionText.length]);
  }
  if (user_ids.length === 0) return undefined;
  return { type: 'mentions', user_ids, loci };
}