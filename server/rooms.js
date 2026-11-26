import { randomBytes, randomUUID } from 'node:crypto';

export const MAX_MEMBERS = 8;
const MAX_ROOMS = 200;
const MAX_NOTES = 5;
const MAX_NOTE_LEN = 120;
const MAX_USERNAME_LEN = 24;
const MAX_CHAT_LEN = 300;
const CHAT_COOLDOWN_MS = 600;
const REFRESH_COOLDOWN_MS = 2000;
const RECONNECT_GRACE_MS = 6000;
const EMPTY_ROOM_TTL_MS = 60000;
const ROOM_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const rooms = new Map();

function generateRoomId() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const bytes = randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[bytes[i] % ROOM_CHARS.length];
    }
    if (!rooms.has(code)) return code;
  }
  return randomBytes(4).toString('hex').toUpperCase();
}

function normalizeUsername(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_USERNAME_LEN);
}

function syncTimerClock(timer) {
  if (!timer.isRunning || !timer.endsAt) return;
  const left = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
  timer.remainingSeconds = left;
  if (left <= 0) {
    timer.isRunning = false;
    timer.isFinished = true;
    timer.endsAt = null;
  }
}

function sanitizeTimer(timer) {
  syncTimerClock(timer);
  return {
    inputMinutes: timer.inputMinutes,
    totalSeconds: timer.totalSeconds,
    remainingSeconds: timer.remainingSeconds,
    isRunning: timer.isRunning,
    hasStarted: timer.hasStarted,
    isFinished: timer.isFinished,
    endsAt: timer.endsAt,
    serverTime: Date.now(),
  };
}

function serializeRoom(room) {
  return {
    id: room.id,
    hostId: room.hostId,
    maxMembers: MAX_MEMBERS,
    notesHostOnly: Boolean(room.notesHostOnly),
    notes: room.notes,
    members: room.members.map((m) => ({
      id: m.id,
      username: m.username,
      isHost: m.id === room.hostId,
      connected: m.connected,
      muted: Boolean(m.muted),
    })),
    timer: sanitizeTimer(room.timer),
  };
}

function broadcast(room, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of room.streams.values()) {
    try {
      res.write(payload);
    } catch {
      // Ignore broken stream; close handler will clean up.
    }
  }
}

function pushMessage(room, msg) {
  // Zero chat history in RAM: pure live broadcast to connected streams.
  broadcast(room, 'chat_message', msg);
}

function scheduleEmptyCleanup(room) {
  clearTimeout(room.cleanupTimer);
  if (room.members.length > 0) return;
  room.cleanupTimer = setTimeout(() => {
    const current = rooms.get(room.id);
    if (current && current.members.length === 0) {
      rooms.delete(room.id);
    }
  }, EMPTY_ROOM_TTL_MS);
}

function removeMember(room, memberId) {
  const idx = room.members.findIndex((m) => m.id === memberId);
  if (idx === -1) return;

  const [removed] = room.members.splice(idx, 1);
  clearTimeout(removed.disconnectTimer);

  const stream = room.streams.get(memberId);
  if (stream) {
    room.streams.delete(memberId);
    try {
      stream.end();
    } catch {
      // ignore
    }
  }

  if (room.members.length === 0) {
    scheduleEmptyCleanup(room);
    return;
  }

  if (room.hostId === memberId) {
    // Transfer host to the first participant who joined after the host.
    room.hostId = room.members[0].id;
    pushMessage(room, {
      id: randomUUID(),
      system: true,
      type: 'host_transferred',
      username: room.members[0].username,
      leftUsername: removed.username,
      createdAt: Date.now(),
    });
  } else {
    pushMessage(room, {
      id: randomUUID(),
      system: true,
      type: 'member_left',
      username: removed.username,
      createdAt: Date.now(),
    });
  }

  broadcast(room, 'room_state', serializeRoom(room));
}

export function getRoomInfo(roomId) {
  const room = rooms.get(String(roomId || '').toUpperCase());
  if (!room) return null;
  return {
    id: room.id,
    memberCount: room.members.length,
    maxMembers: MAX_MEMBERS,
  };
}

export function createRoom({ username, timer }) {
  if (rooms.size >= MAX_ROOMS) {
    return { status: 503, error: 'server_busy' };
  }

  const cleanName = normalizeUsername(username);
  if (!cleanName) {
    return { status: 400, error: 'invalid_username' };
  }

  const roomId = generateRoomId();
  const memberId = randomUUID();
  const token = randomBytes(16).toString('hex');

  const initialMinutes = Math.max(0, Math.min(720, Math.round(Number(timer?.inputMinutes ?? 25) || 0)));
  const totalSeconds = initialMinutes * 60;

  const room = {
    id: roomId,
    hostId: memberId,
    members: [
      {
        id: memberId,
        token,
        username: cleanName,
        joinedAt: Date.now(),
        connected: false,
        muted: false,
        disconnectTimer: null,
      },
    ],
    timer: {
      inputMinutes: initialMinutes,
      totalSeconds,
      remainingSeconds: totalSeconds,
      isRunning: false,
      hasStarted: false,
      isFinished: false,
      endsAt: null,
    },
    notesHostOnly: false,
    notes: [],
    lastRefreshAt: 0,
    streams: new Map(),
    cleanupTimer: null,
  };

  rooms.set(roomId, room);
  return {
    status: 201,
    data: {
      roomId,
      memberId,
      token,
      room: serializeRoom(room),
    },
  };
}

export function joinRoom(roomId, { username }) {
  const room = rooms.get(String(roomId || '').toUpperCase());
  if (!room) return { status: 404, error: 'room_not_found' };

  if (room.members.length >= MAX_MEMBERS) {
    return { status: 409, error: 'room_full' };
  }

  const cleanName = normalizeUsername(username);
  if (!cleanName) {
    return { status: 400, error: 'invalid_username' };
  }

  const lower = cleanName.toLowerCase();
  const taken = room.members.some((m) => m.username.toLowerCase() === lower);
  if (taken) {
    return { status: 409, error: 'username_taken' };
  }

  clearTimeout(room.cleanupTimer);
  const memberId = randomUUID();
  const token = randomBytes(16).toString('hex');

  room.members.push({
    id: memberId,
    token,
    username: cleanName,
    joinedAt: Date.now(),
    connected: false,
    muted: false,
    disconnectTimer: null,
  });

  pushMessage(room, {
    id: randomUUID(),
    system: true,
    type: 'member_joined',
    username: cleanName,
    createdAt: Date.now(),
  });
  broadcast(room, 'room_state', serializeRoom(room));

  return {
    status: 200,
    data: {
      roomId: room.id,
      memberId,
      token,
      room: serializeRoom(room),
    },
  };
}

function authenticateMember(roomId, memberId, token) {
  const room = rooms.get(String(roomId || '').toUpperCase());
  if (!room) return { status: 404, error: 'room_not_found' };
  const member = room.members.find((m) => m.id === memberId && m.token === token);
  if (!member) return { status: 401, error: 'unauthorized' };
  return { room, member };
}

export function attachStream(roomId, memberId, token, req, res) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room, member } = auth;
  clearTimeout(member.disconnectTimer);
  clearTimeout(room.cleanupTimer);

  const prevStream = room.streams.get(memberId);
  if (prevStream) {
    try {
      prevStream.end();
    } catch {
      // ignore
    }
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  room.streams.set(memberId, res);
  member.connected = true;

  res.write(`event: snapshot\ndata: ${JSON.stringify(serializeRoom(room))}\n\n`);
  broadcast(room, 'room_state', serializeRoom(room));

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    if (room.streams.get(memberId) !== res) return;
    room.streams.delete(memberId);
    member.connected = false;
    broadcast(room, 'room_state', serializeRoom(room));

    // Grace period allows page refresh without losing seat/host status.
    member.disconnectTimer = setTimeout(() => {
      const activeRoom = rooms.get(room.id);
      if (!activeRoom) return;
      const stillDisconnected = activeRoom.members.find((m) => m.id === memberId && !m.connected);
      if (stillDisconnected) {
        removeMember(activeRoom, memberId);
      }
    }, RECONNECT_GRACE_MS);
  });

  return { ok: true };
}

export function handleTimerAction(roomId, { memberId, token, action, inputMinutes }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room } = auth;
  if (room.hostId !== memberId) {
    return { status: 403, error: 'host_only' };
  }

  const timer = room.timer;
  syncTimerClock(timer);

  if (action === 'set') {
    const mins = Math.max(0, Math.min(720, Math.round(Number(inputMinutes) || 0)));
    timer.isRunning = false;
    timer.hasStarted = false;
    timer.isFinished = false;
    timer.endsAt = null;
    timer.inputMinutes = mins;
    timer.totalSeconds = mins * 60;
    timer.remainingSeconds = timer.totalSeconds;
  } else if (action === 'start') {
    if (!timer.isRunning && timer.remainingSeconds > 0) {
      timer.isFinished = false;
      timer.hasStarted = true;
      timer.isRunning = true;
      timer.endsAt = Date.now() + timer.remainingSeconds * 1000;
    }
  } else if (action === 'pause') {
    if (timer.isRunning) {
      timer.isRunning = false;
      timer.endsAt = null;
    }
  } else if (action === 'reset') {
    timer.isRunning = false;
    timer.hasStarted = false;
    timer.isFinished = false;
    timer.endsAt = null;
    timer.inputMinutes = 0;
    timer.totalSeconds = 0;
    timer.remainingSeconds = 0;
  } else {
    return { status: 400, error: 'invalid_action' };
  }

  const snapshot = sanitizeTimer(timer);
  broadcast(room, 'timer_sync', snapshot);
  return { status: 200, data: { timer: snapshot } };
}

export function handleChatMessage(roomId, { memberId, token, text }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room, member } = auth;
  if (member.muted) {
    return { status: 403, error: 'muted' };
  }

  const now = Date.now();
  if (member.lastChatAt && now - member.lastChatAt < CHAT_COOLDOWN_MS) {
    return { status: 429, error: 'rate_limited' };
  }

  const cleanText = typeof text === 'string' ? text.trim().slice(0, MAX_CHAT_LEN) : '';
  if (!cleanText) {
    return { status: 400, error: 'empty_message' };
  }

  member.lastChatAt = now;
  const msg = {
    id: randomUUID(),
    memberId: member.id,
    username: member.username,
    text: cleanText,
    createdAt: now,
  };

  pushMessage(room, msg);
  return { status: 200, data: { message: msg } };
}

export function kickMember(roomId, { memberId, token, targetId }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room } = auth;
  if (room.hostId !== memberId) {
    return { status: 403, error: 'host_only' };
  }
  if (!targetId || targetId === memberId) {
    return { status: 400, error: 'invalid_target' };
  }

  const idx = room.members.findIndex((m) => m.id === targetId);
  if (idx === -1) {
    return { status: 404, error: 'member_not_found' };
  }

  const [target] = room.members.splice(idx, 1);
  clearTimeout(target.disconnectTimer);

  const stream = room.streams.get(targetId);
  if (stream) {
    room.streams.delete(targetId);
    try {
      stream.write(`event: kicked\ndata: ${JSON.stringify({ reason: 'kicked_by_host' })}\n\n`);
      stream.end();
    } catch {
      // ignore
    }
  }

  pushMessage(room, {
    id: randomUUID(),
    system: true,
    type: 'member_kicked',
    username: target.username,
    createdAt: Date.now(),
  });
  broadcast(room, 'room_state', serializeRoom(room));
  return { status: 200, data: { ok: true } };
}

export function toggleMuteMember(roomId, { memberId, token, targetId }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room } = auth;
  if (room.hostId !== memberId) {
    return { status: 403, error: 'host_only' };
  }
  if (!targetId || targetId === memberId) {
    return { status: 400, error: 'invalid_target' };
  }

  const target = room.members.find((m) => m.id === targetId);
  if (!target) {
    return { status: 404, error: 'member_not_found' };
  }

  target.muted = !target.muted;
  pushMessage(room, {
    id: randomUUID(),
    system: true,
    type: target.muted ? 'member_muted' : 'member_unmuted',
    username: target.username,
    createdAt: Date.now(),
  });
  broadcast(room, 'room_state', serializeRoom(room));
  return { status: 200, data: { muted: target.muted } };
}

export function refreshRoomCode(roomId, { memberId, token }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room } = auth;
  if (room.hostId !== memberId) {
    return { status: 403, error: 'host_only' };
  }

  const now = Date.now();
  if (room.lastRefreshAt && now - room.lastRefreshAt < REFRESH_COOLDOWN_MS) {
    return { status: 429, error: 'rate_limited' };
  }
  room.lastRefreshAt = now;

  const newId = generateRoomId();
  rooms.delete(room.id);
  room.id = newId;
  rooms.set(newId, room);

  pushMessage(room, {
    id: randomUUID(),
    system: true,
    type: 'code_refreshed',
    code: newId,
    createdAt: now,
  });
  broadcast(room, 'room_state', serializeRoom(room));
  return { status: 200, data: { roomId: newId } };
}

export function handleNotesAction(roomId, { memberId, token, action, text, noteId, hostOnly }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  const { room } = auth;

  if (action === 'set-policy') {
    if (room.hostId !== memberId) return { status: 403, error: 'host_only' };
    room.notesHostOnly = Boolean(hostOnly);
    broadcast(room, 'room_state', serializeRoom(room));
    return { status: 200, data: { notesHostOnly: room.notesHostOnly } };
  }

  if (room.notesHostOnly && room.hostId !== memberId) {
    return { status: 403, error: 'host_only' };
  }

  if (action === 'add') {
    if (room.notes.length >= MAX_NOTES) return { status: 409, error: 'notes_full' };
    const cleanText = typeof text === 'string' ? text.trim().slice(0, MAX_NOTE_LEN) : '';
    if (!cleanText) return { status: 400, error: 'empty_note' };
    room.notes.push({ id: randomUUID(), text: cleanText, done: false });
  } else if (action === 'toggle') {
    const target = room.notes.find((n) => n.id === noteId);
    if (!target) return { status: 404, error: 'note_not_found' };
    target.done = !target.done;
  } else if (action === 'remove') {
    room.notes = room.notes.filter((n) => n.id !== noteId);
  } else {
    return { status: 400, error: 'invalid_action' };
  }

  broadcast(room, 'notes_sync', { notes: room.notes });
  return { status: 200, data: { notes: room.notes } };
}

export function leaveRoom(roomId, { memberId, token }) {
  const auth = authenticateMember(roomId, memberId, token);
  if (auth.error) return auth;

  removeMember(auth.room, memberId);
  return { status: 200, data: { ok: true } };
}
