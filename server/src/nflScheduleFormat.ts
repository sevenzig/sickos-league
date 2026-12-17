import { dbTeamNameToDisplayAbbr } from './nflEspn.js';

export interface NflScheduleGame {
  awayDbName: string;
  homeDbName: string;
  gameTime: Date;
}

export function parseNflWeek(args: string[], openWeek: number): number | 'invalid' {
  if (args.length === 0) return openWeek;
  const a0 = args[0].toLowerCase();
  const a1 = args[1]?.toLowerCase();
  if (a0 === 'week' && a1 !== undefined) {
    const n = parseInt(a1, 10);
    return Number.isFinite(n) ? n : 'invalid';
  }
  const n = parseInt(a0, 10);
  if (Number.isFinite(n) && String(n) === a0) return n;
  return 'invalid';
}

export function formatKickoffSlot(gameTime: Date): string {
  const day = gameTime.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
  });
  const time = gameTime.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${day} ${time} ET`;
}

export function formatNflScheduleReply(week: number, games: NflScheduleGame[]): string {
  if (games.length === 0) return `No NFL schedule for week ${week} yet.`;

  const lines = [`NFL Week ${week}`, ''];
  let prevSlot: string | null = null;
  for (const g of games) {
    const slot = formatKickoffSlot(g.gameTime);
    if (slot !== prevSlot) {
      if (prevSlot !== null) lines.push('');
      lines.push(slot);
      prevSlot = slot;
    }
    const away = dbTeamNameToDisplayAbbr(g.awayDbName);
    const home = dbTeamNameToDisplayAbbr(g.homeDbName);
    lines.push(`${away} vs ${home}`);
  }
  return lines.join('\n');
}