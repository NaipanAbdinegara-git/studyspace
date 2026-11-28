-- Allow authenticated room members to publish and receive presence only on
-- their own room topic. Broadcast access remains controlled by its own policy.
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
