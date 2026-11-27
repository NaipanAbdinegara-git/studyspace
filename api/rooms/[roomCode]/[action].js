import { methodNotAllowed, readBody, roomCommand, sendJson } from '../../../serverless/supabase.js';

const actions = new Set(['join', 'snapshot', 'heartbeat', 'timer', 'chat', 'leave', 'kick', 'mute', 'refresh-code', 'notes']);

export default async function handler(req, res) {
  const { roomCode, action } = req.query;
  if (!actions.has(action)) return sendJson(res, 404, { error: 'not_found' });
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const body = readBody(req);

  if (action === 'join') {
    return roomCommand(res, { action, roomCode, payload: { username: body.username } });
  }

  if (action === 'snapshot') {
    return roomCommand(res, { action, roomCode, memberId: body.memberId, token: body.token });
  }

  const payload = action === 'timer'
    ? { action: body.action, inputMinutes: body.inputMinutes }
    : action === 'chat'
      ? { text: body.text }
      : action === 'kick' || action === 'mute'
        ? { targetId: body.targetId }
        : action === 'notes'
          ? { action: body.action, text: body.text, noteId: body.noteId, hostOnly: body.hostOnly }
          : {};

  return roomCommand(res, {
    action,
    roomCode,
    memberId: body.memberId,
    token: body.token,
    payload,
  });
}
