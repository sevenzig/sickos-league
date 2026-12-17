export interface GroupMeAttachment {
  type?: string;
  user_ids?: string[];
  nicknames?: string[];
}

/** True if the message text @mentions the configured bot name (case-insensitive). */
export function messageMentionsBot(text: string, botName: string): boolean {
  const name = botName.trim();
  if (!name) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`@${escaped}(?:\\b|\\s|$)`, 'i');
  return re.test(text);
}

/** Command tokens after removing a leading @BotName mention. */
export function parseCommandLine(text: string, botName: string): string {
  let rest = text.trim();
  const name = botName.trim();
  if (name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^@${escaped}\\s*`, 'i');
    rest = rest.replace(re, '').trim();
  }
  return rest;
}

export function commandVerb(commandLine: string): string {
  const first = commandLine.split(/\s+/)[0] ?? '';
  return first.toLowerCase();
}

export function commandArgs(commandLine: string): string[] {
  const parts = commandLine.trim().split(/\s+/);
  return parts.slice(1);
}