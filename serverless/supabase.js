import { createClient } from '@supabase/supabase-js';

let adminClient;

export function getSupabaseAdmin() {
  if (adminClient) return adminClient;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  adminClient = createClient(url, key, {
    global: {
      // New sb_secret_* keys belong in `apikey`; they are not JWTs and must
      // not be sent as `Authorization: Bearer ...`.
      fetch: (input, init = {}) => {
        const headers = new Headers(init.headers);
        if (key.startsWith('sb_secret_') && headers.get('Authorization') === `Bearer ${key}`) {
          headers.delete('Authorization');
        }
        return fetch(input, { ...init, headers });
      },
    },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  return adminClient;
}

export function sendJson(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '));
  return sendJson(res, 405, { error: 'method_not_allowed' });
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

export async function roomCommand(res, params) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    sendJson(res, 503, { error: 'server_not_configured' });
    return;
  }

  let data;
  try {
    const result = await supabase.rpc('room_command', {
      p_action: params.action,
      p_room_code: params.roomCode || null,
      p_member_id: params.memberId || null,
      p_token: params.token || null,
      p_payload: params.payload || {},
    });
    data = result.data;
    if (result.error) {
      console.error('Supabase room RPC failed', {
        code: result.error.code,
        status: result.error.status,
        message: result.error.message,
      });
      sendJson(res, 500, { error: 'room_service_unavailable' });
      return;
    }
  } catch (error) {
    console.error('Supabase room RPC request failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : String(error),
    });
    sendJson(res, 503, { error: 'room_service_unavailable' });
    return;
  }

  if (!data || !Number.isInteger(data.status)) {
    sendJson(res, 500, { error: 'room_service_unavailable' });
    return;
  }
  sendJson(res, data.status, data.error ? { error: data.error } : data.data);
}
