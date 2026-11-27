import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isRoomRealtimeConfigured = Boolean(import.meta.env.PROD && supabaseUrl && publishableKey);

export function createRoomRealtimeClient(accessToken) {
  if (!isRoomRealtimeConfigured) return null;
  return createClient(supabaseUrl, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    accessToken,
  });
}
