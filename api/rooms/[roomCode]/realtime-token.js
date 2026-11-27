import { createHmac } from 'node:crypto';
import { getSupabaseAdmin, methodNotAllowed, readBody, sendJson } from '../../../serverless/supabase.js';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function signMemberToken(memberId) {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) return null;
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    aud: 'authenticated',
    role: 'authenticated',
    sub: memberId,
    iat: now,
    exp: now + 3600,
  });
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const supabase = getSupabaseAdmin();
  if (!supabase || !process.env.SUPABASE_JWT_SECRET) {
    return sendJson(res, 503, { error: 'realtime_not_configured' });
  }

  const body = readBody(req);
  let data;
  try {
    const result = await supabase.rpc('room_command', {
      p_action: 'verify',
      p_room_code: req.query.roomCode,
      p_member_id: body.memberId || null,
      p_token: body.token || null,
      p_payload: {},
    });
    if (result.error) return sendJson(res, 500, { error: 'room_service_unavailable' });
    data = result.data;
  } catch {
    return sendJson(res, 503, { error: 'room_service_unavailable' });
  }
  if (!data) return sendJson(res, 500, { error: 'room_service_unavailable' });
  if (data.error) return sendJson(res, data.status, { error: data.error });

  return sendJson(res, 200, { accessToken: signMemberToken(data.data.memberId) });
}
