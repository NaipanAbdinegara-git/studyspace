import { methodNotAllowed, roomCommand } from '../../serverless/supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  return roomCommand(res, { action: 'info', roomCode: req.query.roomCode });
}
