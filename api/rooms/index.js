import { methodNotAllowed, readBody, roomCommand, sendJson } from '../../serverless/supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const body = readBody(req);
  const minutes = body.timer?.inputMinutes;
  if (minutes != null && !Number.isFinite(Number(minutes))) {
    return sendJson(res, 400, { error: 'invalid_timer' });
  }
  return roomCommand(res, {
    action: 'create',
    payload: { username: body.username, inputMinutes: minutes },
  });
}
