-- Supabase commonly installs pgcrypto into the `extensions` schema. The
-- SECURITY DEFINER room RPC must include it in its fixed search_path so its
-- crypto helpers (gen_random_bytes and digest) can be resolved safely.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER FUNCTION public.room_command(text, text, uuid, text, jsonb)
SET search_path = public, extensions, pg_temp;
