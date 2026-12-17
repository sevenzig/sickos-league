import cors from 'cors';

function parseOrigin(url: string): string | null {
  try {
    const u = new URL(url);
    return u.origin;
  } catch {
    return null;
  }
}

export function buildCorsMiddleware() {
  const allowed = new Set<string>();
  const base = process.env.APP_BASE_URL?.trim();
  if (base) {
    const origin = parseOrigin(base.replace(/\/$/, ''));
    if (origin) allowed.add(origin);
  }
  const extra = process.env.CORS_ORIGINS?.trim();
  if (extra) {
    for (const part of extra.split(',')) {
      const o = parseOrigin(part.trim());
      if (o) allowed.add(o);
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
  }

  return cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowed.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('CORS not allowed'));
    },
    credentials: true,
  });
}