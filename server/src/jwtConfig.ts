/** Dev-only default; must be injected via env (compose / .env). Never used in production. */
export const DEV_JWT_SECRET_PLACEHOLDER = 'local-dev-secret-change-me';

export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET is required — set it in server/.env or docker compose');
  }
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && secret === DEV_JWT_SECRET_PLACEHOLDER) {
    throw new Error('JWT_SECRET must not be the dev placeholder when NODE_ENV=production');
  }
  return secret;
}