import { Router } from 'express';
import { requirePlatformAdmin } from './auth.js';
import { buildAdminNflWeekSchedule } from './nflScheduleLoad.js';

export const adminRouter = Router();

adminRouter.get('/nfl-week-schedule', requirePlatformAdmin, async (req, res) => {
  const week = parseInt(String(req.query.week ?? ''), 10);
  const season = parseInt(String(req.query.season ?? ''), 10);
  if (!Number.isFinite(week) || week < 1 || week > 18) {
    res.status(400).json({ error: { message: 'week must be 1–18' } });
    return;
  }
  if (!Number.isFinite(season) || season < 2020 || season > 2100) {
    res.status(400).json({ error: { message: 'season must be a valid year' } });
    return;
  }
  try {
    const payload = await buildAdminNflWeekSchedule(week, season);
    res.json(payload);
  } catch (err) {
    console.error('[admin] nfl-week-schedule:', err);
    res.status(500).json({ error: { message: 'Internal server error' } });
  }
});