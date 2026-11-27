-- Persistent storage for StudySpace rooms.
-- API access is intended to go through trusted server functions; no client RLS
-- policies are granted here because member tokens must never expose table rows.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.rooms (
  room_code text PRIMARY KEY
    CHECK (room_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'),
  host_member_id uuid NOT NULL,
  notes_host_only boolean NOT NULL DEFAULT false,
  timer_input_minutes smallint NOT NULL DEFAULT 25
    CHECK (timer_input_minutes BETWEEN 0 AND 720),
  timer_total_seconds integer NOT NULL DEFAULT 1500
    CHECK (timer_total_seconds BETWEEN 0 AND 43200),
  timer_remaining_seconds integer NOT NULL DEFAULT 1500
    CHECK (timer_remaining_seconds BETWEEN 0 AND 43200),
  timer_is_running boolean NOT NULL DEFAULT false,
  timer_has_started boolean NOT NULL DEFAULT false,
  timer_is_finished boolean NOT NULL DEFAULT false,
  timer_ends_at timestamptz,
  last_code_refresh_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((timer_is_running AND timer_ends_at IS NOT NULL) OR
         (NOT timer_is_running AND timer_ends_at IS NULL))
);

CREATE TABLE IF NOT EXISTS public.room_members (
  member_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL
    REFERENCES public.rooms(room_code) ON UPDATE CASCADE ON DELETE CASCADE,
  username text NOT NULL CHECK (char_length(username) BETWEEN 1 AND 24),
  token_hash bytea NOT NULL CHECK (octet_length(token_hash) = 32),
  muted boolean NOT NULL DEFAULT false,
  last_chat_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_code, member_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS room_members_unique_username
  ON public.room_members (room_code, lower(username));

CREATE INDEX IF NOT EXISTS room_members_room_joined
  ON public.room_members (room_code, joined_at);

CREATE TABLE IF NOT EXISTS public.room_notes (
  note_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL
    REFERENCES public.rooms(room_code) ON UPDATE CASCADE ON DELETE CASCADE,
  note_order smallint NOT NULL CHECK (note_order BETWEEN 0 AND 4),
  text text NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 120),
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_code, note_order)
);

-- Room state and member credentials must only be read or changed by trusted
-- server-side code. Room-scoped Realtime access is configured by the next migration.
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_notes ENABLE ROW LEVEL SECURITY;

COMMENT ON COLUMN public.room_members.token_hash IS
  'SHA-256 hash of the one-time room member token; never store the raw token.';
COMMENT ON COLUMN public.rooms.timer_ends_at IS
  'Absolute finish time while running, allowing timers to recover after server restarts.';
COMMENT ON COLUMN public.rooms.expires_at IS
  'Set when the room becomes empty; cleanup may remove the room after the grace period.';
