-- Server-only room operations. Vercel Functions call room_command through the
-- Supabase service key; browser clients receive only signed, room-scoped Realtime
-- access and cannot read or mutate these tables directly.

CREATE OR REPLACE FUNCTION public.room_snapshot(p_room_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', r.room_code,
    'hostId', r.host_member_id,
    'maxMembers', 8,
    'notesHostOnly', r.notes_host_only,
    'notes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', n.note_id,
        'text', n.text,
        'done', n.done
      ) ORDER BY n.note_order)
      FROM public.room_notes n WHERE n.room_code = r.room_code
    ), '[]'::jsonb),
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', m.member_id,
        'username', m.username,
        'isHost', m.member_id = r.host_member_id,
        'connected', m.last_seen_at > now() - interval '8 seconds',
        'muted', m.muted
      ) ORDER BY m.joined_at)
      FROM public.room_members m WHERE m.room_code = r.room_code
    ), '[]'::jsonb),
    'timer', jsonb_build_object(
      'inputMinutes', r.timer_input_minutes,
      'totalSeconds', r.timer_total_seconds,
      'remainingSeconds', CASE
        WHEN r.timer_is_running THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (r.timer_ends_at - now())))::integer)
        ELSE r.timer_remaining_seconds
      END,
      'isRunning', r.timer_is_running AND r.timer_ends_at > now(),
      'hasStarted', r.timer_has_started,
      'isFinished', r.timer_is_finished OR (r.timer_is_running AND r.timer_ends_at <= now()),
      'endsAt', CASE
        WHEN r.timer_is_running AND r.timer_ends_at > now()
          THEN (EXTRACT(EPOCH FROM r.timer_ends_at) * 1000)::bigint
        ELSE NULL
      END,
      'serverTime', (EXTRACT(EPOCH FROM now()) * 1000)::bigint
    )
  )
  FROM public.rooms r
  WHERE r.room_code = upper(trim(p_room_code));
$$;

CREATE OR REPLACE FUNCTION public.publish_room_event(
  p_room_code text,
  p_event text,
  p_payload jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM realtime.send(p_payload, p_event, 'room:' || upper(p_room_code), true);
END;
$$;

CREATE OR REPLACE FUNCTION public.can_receive_room_topic(p_topic text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.room_members m
    WHERE m.member_id = auth.uid()
      AND p_topic = 'room:' || m.room_code
  );
$$;

DROP POLICY IF EXISTS studyspace_room_broadcast_read ON realtime.messages;
CREATE POLICY studyspace_room_broadcast_read
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    extension = 'broadcast'
    AND public.can_receive_room_topic(realtime.topic())
  );

DROP POLICY IF EXISTS studyspace_room_presence_read ON realtime.messages;
CREATE POLICY studyspace_room_presence_read
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    extension = 'presence'
    AND public.can_receive_room_topic(realtime.topic())
  );

DROP POLICY IF EXISTS studyspace_room_presence_write ON realtime.messages;
CREATE POLICY studyspace_room_presence_write
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    extension = 'presence'
    AND public.can_receive_room_topic(realtime.topic())
  );

GRANT SELECT, INSERT ON realtime.messages TO authenticated;
REVOKE ALL ON FUNCTION public.room_snapshot(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_room_event(text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_receive_room_topic(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_receive_room_topic(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.prune_room_members(p_room_code text, p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stale public.room_members%ROWTYPE;
  v_next public.room_members%ROWTYPE;
  v_host_id uuid;
  v_changed boolean := false;
  v_message jsonb;
BEGIN
  PERFORM 1 FROM public.rooms WHERE room_code = upper(p_room_code) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT host_member_id INTO v_host_id
  FROM public.rooms WHERE room_code = upper(p_room_code);

  FOR v_stale IN
    SELECT * FROM public.room_members
    WHERE room_code = upper(p_room_code)
      AND last_seen_at < p_now - interval '8 seconds'
    ORDER BY joined_at
  LOOP
    DELETE FROM public.room_members WHERE member_id = v_stale.member_id;
    v_changed := true;

    IF v_stale.member_id = v_host_id THEN
      SELECT * INTO v_next FROM public.room_members
      WHERE room_code = upper(p_room_code)
      ORDER BY joined_at LIMIT 1;
      IF v_next.member_id IS NOT NULL THEN
        v_host_id := v_next.member_id;
        UPDATE public.rooms SET host_member_id = v_host_id
        WHERE room_code = upper(p_room_code);
        v_message := jsonb_build_object(
          'id', gen_random_uuid(), 'system', true, 'type', 'host_transferred',
          'username', v_next.username, 'leftUsername', v_stale.username,
          'createdAt', (EXTRACT(EPOCH FROM p_now) * 1000)::bigint
        );
      END IF;
    ELSE
      v_message := jsonb_build_object(
        'id', gen_random_uuid(), 'system', true, 'type', 'member_left',
        'username', v_stale.username, 'createdAt', (EXTRACT(EPOCH FROM p_now) * 1000)::bigint
      );
    END IF;

    IF v_message IS NOT NULL THEN
      PERFORM public.publish_room_event(upper(p_room_code), 'chat_message', v_message);
      v_message := NULL;
    END IF;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_code = upper(p_room_code)) THEN
    UPDATE public.rooms SET expires_at = COALESCE(expires_at, p_now + interval '60 seconds')
    WHERE room_code = upper(p_room_code);
  ELSE
    UPDATE public.rooms SET expires_at = NULL WHERE room_code = upper(p_room_code);
  END IF;

  IF v_changed THEN
    PERFORM public.publish_room_event(
      upper(p_room_code), 'room_state', public.room_snapshot(upper(p_room_code))
    );
  END IF;
  RETURN v_changed;
END;
$$;

CREATE OR REPLACE FUNCTION public.room_command(
  p_action text,
  p_room_code text DEFAULT NULL,
  p_member_id uuid DEFAULT NULL,
  p_token text DEFAULT NULL,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_room public.rooms%ROWTYPE;
  v_member public.room_members%ROWTYPE;
  v_target public.room_members%ROWTYPE;
  v_code text := upper(trim(COALESCE(p_room_code, '')));
  v_new_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_username text;
  v_token text;
  v_text text;
  v_note_id uuid;
  v_minutes integer;
  v_remaining integer;
  v_room_json jsonb;
  v_timer_json jsonb;
  v_notes_json jsonb;
  v_message jsonb;
  v_now timestamptz := clock_timestamp();
  v_i integer;
  v_member_count integer;
BEGIN
  IF p_action = 'create' THEN
    DELETE FROM public.rooms
    WHERE expires_at IS NOT NULL AND expires_at <= v_now;
    IF (SELECT count(*) FROM public.rooms) >= 200 THEN
      RETURN jsonb_build_object('status', 503, 'error', 'server_busy');
    END IF;
    v_username := left(regexp_replace(btrim(COALESCE(p_payload->>'username', '')), '\s+', ' ', 'g'), 24);
    IF v_username = '' THEN
      RETURN jsonb_build_object('status', 400, 'error', 'invalid_username');
    END IF;

    v_minutes := LEAST(720, GREATEST(0, COALESCE(NULLIF(p_payload->>'inputMinutes', '')::integer, 25)));
    v_token := encode(gen_random_bytes(16), 'hex');
    LOOP
      v_new_code := '';
      FOR v_i IN 1..6 LOOP
        v_new_code := v_new_code || substr(v_alphabet, (get_byte(gen_random_bytes(1), 0) % length(v_alphabet)) + 1, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE room_code = v_new_code);
    END LOOP;

    INSERT INTO public.rooms (
      room_code, host_member_id, timer_input_minutes, timer_total_seconds, timer_remaining_seconds
    ) VALUES (
      v_new_code, gen_random_uuid(), v_minutes, v_minutes * 60, v_minutes * 60
    ) RETURNING * INTO v_room;

    INSERT INTO public.room_members (member_id, room_code, username, token_hash)
    VALUES (v_room.host_member_id, v_new_code, v_username, digest(v_token, 'sha256'))
    RETURNING * INTO v_member;

    v_room_json := public.room_snapshot(v_new_code);
    PERFORM public.publish_room_event(v_new_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 201, 'data', jsonb_build_object(
      'roomId', v_new_code, 'memberId', v_member.member_id, 'token', v_token, 'room', v_room_json
    ));
  END IF;

  IF p_action = 'info' THEN
    PERFORM public.prune_room_members(v_code, v_now);
    DELETE FROM public.rooms r
    WHERE r.room_code = v_code AND r.expires_at IS NOT NULL AND r.expires_at <= v_now;
    SELECT jsonb_build_object(
      'id', r.room_code,
      'memberCount', (SELECT count(*) FROM public.room_members m WHERE m.room_code = r.room_code),
      'maxMembers', 8
    ) INTO v_room_json
    FROM public.rooms r WHERE r.room_code = v_code;
    IF v_room_json IS NULL THEN
      RETURN jsonb_build_object('status', 404, 'error', 'room_not_found');
    END IF;
    RETURN jsonb_build_object('status', 200, 'data', v_room_json);
  END IF;

  IF p_action = 'join' THEN
    SELECT * INTO v_room FROM public.rooms WHERE room_code = v_code FOR UPDATE;
    IF NOT FOUND OR (v_room.expires_at IS NOT NULL AND v_room.expires_at <= v_now) THEN
      IF FOUND THEN DELETE FROM public.rooms WHERE room_code = v_code; END IF;
      RETURN jsonb_build_object('status', 404, 'error', 'room_not_found');
    END IF;
    PERFORM public.prune_room_members(v_code, v_now);
    SELECT * INTO v_room FROM public.rooms WHERE room_code = v_code FOR UPDATE;

    v_username := left(regexp_replace(btrim(COALESCE(p_payload->>'username', '')), '\s+', ' ', 'g'), 24);
    IF v_username = '' THEN
      RETURN jsonb_build_object('status', 400, 'error', 'invalid_username');
    END IF;
    SELECT count(*) INTO v_member_count FROM public.room_members WHERE room_code = v_code;
    IF v_member_count >= 8 THEN
      RETURN jsonb_build_object('status', 409, 'error', 'room_full');
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.room_members
      WHERE room_code = v_code AND lower(username) = lower(v_username)
    ) THEN
      RETURN jsonb_build_object('status', 409, 'error', 'username_taken');
    END IF;

    v_token := encode(gen_random_bytes(16), 'hex');
    INSERT INTO public.room_members (room_code, username, token_hash)
    VALUES (v_code, v_username, digest(v_token, 'sha256'))
    RETURNING * INTO v_member;
    UPDATE public.rooms SET
      expires_at = NULL,
      host_member_id = CASE WHEN v_member_count = 0 THEN v_member.member_id ELSE host_member_id END
    WHERE room_code = v_code;

    v_message := jsonb_build_object(
      'id', gen_random_uuid(), 'system', true, 'type', 'member_joined',
      'username', v_username, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
    );
    PERFORM public.publish_room_event(v_code, 'chat_message', v_message);
    v_room_json := public.room_snapshot(v_code);
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object(
      'roomId', v_code, 'memberId', v_member.member_id, 'token', v_token, 'room', v_room_json
    ));
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE room_code = v_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 404, 'error', 'room_not_found');
  END IF;
  SELECT * INTO v_member FROM public.room_members
  WHERE room_code = v_code AND member_id = p_member_id
    AND token_hash = digest(COALESCE(p_token, ''), 'sha256');
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 401, 'error', 'unauthorized');
  END IF;

  UPDATE public.room_members SET last_seen_at = v_now WHERE member_id = p_member_id;
  PERFORM public.prune_room_members(v_code, v_now);

  IF p_action = 'heartbeat' THEN
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('ok', true));
  END IF;

  IF p_action = 'snapshot' THEN
    RETURN jsonb_build_object('status', 200, 'data', public.room_snapshot(v_code));
  ELSIF p_action = 'verify' THEN
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('memberId', v_member.member_id));

  ELSIF p_action = 'timer' THEN
    IF v_room.host_member_id <> p_member_id THEN
      RETURN jsonb_build_object('status', 403, 'error', 'host_only');
    END IF;
    IF v_room.timer_is_running AND v_room.timer_ends_at <= v_now THEN
      v_room.timer_remaining_seconds := 0;
      v_room.timer_is_running := false;
      v_room.timer_is_finished := true;
      v_room.timer_ends_at := NULL;
    ELSIF v_room.timer_is_running THEN
      v_room.timer_remaining_seconds := GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_room.timer_ends_at - v_now)))::integer);
    END IF;

    CASE p_payload->>'action'
      WHEN 'set' THEN
        v_minutes := LEAST(720, GREATEST(0, COALESCE(NULLIF(p_payload->>'inputMinutes', '')::integer, 0)));
        v_room.timer_input_minutes := v_minutes;
        v_room.timer_total_seconds := v_minutes * 60;
        v_room.timer_remaining_seconds := v_minutes * 60;
        v_room.timer_is_running := false;
        v_room.timer_has_started := false;
        v_room.timer_is_finished := false;
        v_room.timer_ends_at := NULL;
      WHEN 'start' THEN
        IF NOT v_room.timer_is_running AND v_room.timer_remaining_seconds > 0 THEN
          v_room.timer_is_running := true;
          v_room.timer_has_started := true;
          v_room.timer_is_finished := false;
          v_room.timer_ends_at := v_now + make_interval(secs => v_room.timer_remaining_seconds);
        END IF;
      WHEN 'pause' THEN
        IF v_room.timer_is_running THEN
          v_room.timer_remaining_seconds := GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_room.timer_ends_at - v_now)))::integer);
          v_room.timer_is_running := false;
          v_room.timer_ends_at := NULL;
        END IF;
      WHEN 'reset' THEN
        v_room.timer_input_minutes := 0;
        v_room.timer_total_seconds := 0;
        v_room.timer_remaining_seconds := 0;
        v_room.timer_is_running := false;
        v_room.timer_has_started := false;
        v_room.timer_is_finished := false;
        v_room.timer_ends_at := NULL;
      ELSE
        RETURN jsonb_build_object('status', 400, 'error', 'invalid_action');
    END CASE;

    UPDATE public.rooms SET
      timer_input_minutes = v_room.timer_input_minutes,
      timer_total_seconds = v_room.timer_total_seconds,
      timer_remaining_seconds = v_room.timer_remaining_seconds,
      timer_is_running = v_room.timer_is_running,
      timer_has_started = v_room.timer_has_started,
      timer_is_finished = v_room.timer_is_finished,
      timer_ends_at = v_room.timer_ends_at
    WHERE room_code = v_code;
    v_room_json := public.room_snapshot(v_code);
    v_timer_json := v_room_json->'timer';
    PERFORM public.publish_room_event(v_code, 'timer_sync', v_timer_json);
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('timer', v_timer_json));

  ELSIF p_action = 'chat' THEN
    IF v_member.muted THEN RETURN jsonb_build_object('status', 403, 'error', 'muted'); END IF;
    IF v_member.last_chat_at IS NOT NULL AND v_now - v_member.last_chat_at < interval '600 milliseconds' THEN
      RETURN jsonb_build_object('status', 429, 'error', 'rate_limited');
    END IF;
    v_text := left(btrim(COALESCE(p_payload->>'text', '')), 300);
    IF v_text = '' THEN RETURN jsonb_build_object('status', 400, 'error', 'empty_message'); END IF;
    UPDATE public.room_members SET last_chat_at = v_now WHERE member_id = p_member_id;
    v_message := jsonb_build_object(
      'id', gen_random_uuid(), 'memberId', p_member_id, 'username', v_member.username,
      'text', v_text, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
    );
    PERFORM public.publish_room_event(v_code, 'chat_message', v_message);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('message', v_message));

  ELSIF p_action = 'notes' THEN
    IF p_payload->>'action' = 'set-policy' THEN
      IF v_room.host_member_id <> p_member_id THEN
        RETURN jsonb_build_object('status', 403, 'error', 'host_only');
      END IF;
      UPDATE public.rooms SET notes_host_only = COALESCE((p_payload->>'hostOnly')::boolean, false)
      WHERE room_code = v_code;
    ELSE
      IF v_room.notes_host_only AND v_room.host_member_id <> p_member_id THEN
        RETURN jsonb_build_object('status', 403, 'error', 'host_only');
      END IF;
      IF p_payload->>'action' = 'add' THEN
        IF (SELECT count(*) FROM public.room_notes WHERE room_code = v_code) >= 5 THEN
          RETURN jsonb_build_object('status', 409, 'error', 'notes_full');
        END IF;
        v_text := left(btrim(COALESCE(p_payload->>'text', '')), 120);
        IF v_text = '' THEN RETURN jsonb_build_object('status', 400, 'error', 'empty_note'); END IF;
        SELECT slot INTO v_i FROM generate_series(0, 4) slot
        WHERE NOT EXISTS (SELECT 1 FROM public.room_notes n WHERE n.room_code = v_code AND n.note_order = slot)
        ORDER BY slot LIMIT 1;
        INSERT INTO public.room_notes (room_code, note_order, text) VALUES (v_code, v_i, v_text);
      ELSIF p_payload->>'action' = 'toggle' THEN
        UPDATE public.room_notes SET done = NOT done
        WHERE room_code = v_code AND note_id = (p_payload->>'noteId')::uuid;
        IF NOT FOUND THEN RETURN jsonb_build_object('status', 404, 'error', 'note_not_found'); END IF;
      ELSIF p_payload->>'action' = 'remove' THEN
        DELETE FROM public.room_notes
        WHERE room_code = v_code AND note_id = (p_payload->>'noteId')::uuid;
      ELSE
        RETURN jsonb_build_object('status', 400, 'error', 'invalid_action');
      END IF;
    END IF;
    v_room_json := public.room_snapshot(v_code);
    v_notes_json := v_room_json->'notes';
    PERFORM public.publish_room_event(v_code, 'notes_sync', jsonb_build_object('notes', v_notes_json));
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('notes', v_notes_json));

  ELSIF p_action IN ('kick', 'mute') THEN
    IF v_room.host_member_id <> p_member_id THEN
      RETURN jsonb_build_object('status', 403, 'error', 'host_only');
    END IF;
    IF p_payload->>'targetId' IS NULL OR p_payload->>'targetId' = p_member_id::text THEN
      RETURN jsonb_build_object('status', 400, 'error', 'invalid_target');
    END IF;
    SELECT * INTO v_target FROM public.room_members
    WHERE room_code = v_code AND member_id = (p_payload->>'targetId')::uuid;
    IF NOT FOUND THEN RETURN jsonb_build_object('status', 404, 'error', 'member_not_found'); END IF;
    IF p_action = 'kick' THEN
      DELETE FROM public.room_members WHERE member_id = v_target.member_id;
      v_message := jsonb_build_object(
        'id', gen_random_uuid(), 'system', true, 'type', 'member_kicked',
        'username', v_target.username, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
      );
      PERFORM public.publish_room_event(v_code, 'kicked', jsonb_build_object(
        'targetId', v_target.member_id, 'reason', 'kicked_by_host'
      ));
      PERFORM public.publish_room_event(v_code, 'chat_message', v_message);
    ELSE
      UPDATE public.room_members SET muted = NOT muted WHERE member_id = v_target.member_id RETURNING * INTO v_target;
      v_message := jsonb_build_object(
        'id', gen_random_uuid(), 'system', true,
        'type', CASE WHEN v_target.muted THEN 'member_muted' ELSE 'member_unmuted' END,
        'username', v_target.username, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
      );
      PERFORM public.publish_room_event(v_code, 'chat_message', v_message);
    END IF;
    v_room_json := public.room_snapshot(v_code);
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('ok', true, 'muted', v_target.muted));

  ELSIF p_action = 'refresh-code' THEN
    IF v_room.host_member_id <> p_member_id THEN
      RETURN jsonb_build_object('status', 403, 'error', 'host_only');
    END IF;
    IF v_room.last_code_refresh_at IS NOT NULL AND v_now - v_room.last_code_refresh_at < interval '2 seconds' THEN
      RETURN jsonb_build_object('status', 429, 'error', 'rate_limited');
    END IF;
    LOOP
      v_new_code := '';
      FOR v_i IN 1..6 LOOP
        v_new_code := v_new_code || substr(v_alphabet, (get_byte(gen_random_bytes(1), 0) % length(v_alphabet)) + 1, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE room_code = v_new_code);
    END LOOP;
    PERFORM public.publish_room_event(v_code, 'chat_message', jsonb_build_object(
      'id', gen_random_uuid(), 'system', true, 'type', 'code_refreshed',
      'code', v_new_code, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
    ));
    UPDATE public.rooms SET room_code = v_new_code, last_code_refresh_at = v_now
    WHERE room_code = v_code;
    v_room_json := public.room_snapshot(v_new_code);
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('roomId', v_new_code));

  ELSIF p_action = 'leave' THEN
    DELETE FROM public.room_members WHERE member_id = p_member_id;
    IF v_room.host_member_id = p_member_id THEN
      SELECT member_id, username INTO v_target.member_id, v_target.username
      FROM public.room_members WHERE room_code = v_code ORDER BY joined_at LIMIT 1;
      IF v_target.member_id IS NOT NULL THEN
        UPDATE public.rooms SET host_member_id = v_target.member_id WHERE room_code = v_code;
        v_message := jsonb_build_object(
          'id', gen_random_uuid(), 'system', true, 'type', 'host_transferred',
          'username', v_target.username, 'leftUsername', v_member.username,
          'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
        );
      END IF;
    ELSE
      v_message := jsonb_build_object(
        'id', gen_random_uuid(), 'system', true, 'type', 'member_left',
        'username', v_member.username, 'createdAt', (EXTRACT(EPOCH FROM v_now) * 1000)::bigint
      );
    END IF;
    IF v_message IS NOT NULL THEN
      PERFORM public.publish_room_event(v_code, 'chat_message', v_message);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_code = v_code) THEN
      UPDATE public.rooms SET expires_at = v_now + interval '60 seconds' WHERE room_code = v_code;
    END IF;
    v_room_json := public.room_snapshot(v_code);
    PERFORM public.publish_room_event(v_code, 'room_state', v_room_json);
    RETURN jsonb_build_object('status', 200, 'data', jsonb_build_object('ok', true));
  END IF;

  RETURN jsonb_build_object('status', 400, 'error', 'invalid_action');
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('status', 409, 'error', 'username_taken');
  WHEN invalid_text_representation THEN
    RETURN jsonb_build_object('status', 400, 'error', 'invalid_payload');
END;
$$;

REVOKE ALL ON FUNCTION public.room_command(text, text, uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.room_command(text, text, uuid, text, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.prune_room_members(text, timestamptz) FROM PUBLIC, anon, authenticated;
