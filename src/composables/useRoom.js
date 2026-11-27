import { ref, computed, onMounted, onUnmounted } from 'vue';
import { createRoomRealtimeClient, isRoomRealtimeConfigured } from '../lib/roomRealtime';

const SESSION_KEY = 'studyspace_room_session';
const ROOM_ERROR_KEYS = new Set([
  'invalid_username', 'username_taken', 'room_not_found', 'room_full', 'muted', 'server_busy', 'network', 'generic',
]);

function getRoomErrorKey(code) {
  return `room.errors.${ROOM_ERROR_KEYS.has(code) ? code : 'generic'}`;
}

function readRoomFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room');
  return code ? code.trim().toUpperCase() : '';
}

function setRoomInUrl(roomId) {
  const url = new URL(window.location.href);
  if (roomId) {
    url.searchParams.set('room', roomId);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
}

function loadSavedSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function useRoom({ onTimerSync }) {
  const room = ref(null);
  const messages = ref([]);
  const memberId = ref('');
  const token = ref('');
  const isBusy = ref(false);
  const errorKey = ref('');
  const pendingInvite = ref(null); // { id, memberCount, maxMembers }
  const isPanelOpen = ref(false);
  const unreadCount = ref(0);
  const kickedNotice = ref(false);

  let eventSource = null;
  let realtimeClient = null;
  let realtimeChannel = null;
  let connectionAttempt = 0;
  let heartbeatTimer = null;

  const isInRoom = computed(() => Boolean(room.value && memberId.value));
  const isHost = computed(() => Boolean(room.value && room.value.hostId === memberId.value));
  const isMuted = computed(() => {
    if (!room.value || !memberId.value) return false;
    return Boolean(room.value.members.find((m) => m.id === memberId.value)?.muted);
  });
  const inviteUrl = computed(() => {
    if (!room.value) return '';
    const url = new URL(window.location.href);
    url.searchParams.set('room', room.value.id);
    return url.toString();
  });

  const closeStream = () => {
    connectionAttempt += 1;
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (realtimeClient && realtimeChannel) {
      realtimeClient.removeChannel(realtimeChannel);
    }
    realtimeChannel = null;
    realtimeClient = null;
  };

  const resetLocalRoom = () => {
    closeStream();
    room.value = null;
    messages.value = [];
    memberId.value = '';
    token.value = '';
    unreadCount.value = 0;
    isPanelOpen.value = false;
    saveSession(null);
    setRoomInUrl('');
  };

  const connectEventSource = (roomId, id, authToken) => {
    closeStream();
    const qs = new URLSearchParams({ memberId: id, token: authToken });
    const es = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/events?${qs.toString()}`);
    eventSource = es;

    es.addEventListener('snapshot', (e) => {
      const data = JSON.parse(e.data);
      room.value = data;
      onTimerSync?.(data.timer);
    });

    es.addEventListener('room_state', (e) => {
      const data = JSON.parse(e.data);
      if (room.value && data.id !== room.value.id) {
        saveSession({ roomId: data.id, memberId: memberId.value, token: token.value });
        setRoomInUrl(data.id);
      }
      room.value = data;
    });

    es.addEventListener('notes_sync', (e) => {
      const data = JSON.parse(e.data);
      if (room.value) {
        room.value.notes = data.notes || [];
      }
    });

    es.addEventListener('kicked', () => {
      resetLocalRoom();
      kickedNotice.value = true;
    });

    es.addEventListener('timer_sync', (e) => {
      const timerData = JSON.parse(e.data);
      if (room.value) {
        room.value.timer = timerData;
      }
      onTimerSync?.(timerData);
    });

    es.addEventListener('chat_message', (e) => {
      const msg = JSON.parse(e.data);
      if (!room.value) return;
      const exists = messages.value.some((m) => m.id === msg.id);
      if (!exists) {
        messages.value.push(msg);
        if (messages.value.length > 50) {
          messages.value.shift();
        }
        if (!isPanelOpen.value && msg.memberId !== memberId.value) {
          unreadCount.value += 1;
        }
      }
    });

    es.onerror = async () => {
      if (es.readyState === EventSource.CLOSED) {
        resetLocalRoom();
      }
    };
  };

  const connectRealtime = (roomId, id, authToken) => {
    closeStream();
    const attempt = connectionAttempt;
    let accessToken = '';
    let accessTokenExpiresAt = 0;
    let tokenRequest = null;

    const getRealtimeAccessToken = async () => {
      if (accessToken && Date.now() < accessTokenExpiresAt - 5 * 60 * 1000) return accessToken;
      if (tokenRequest) return tokenRequest;
      tokenRequest = fetch(`/api/rooms/${encodeURIComponent(roomId)}/realtime-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: id, token: authToken }),
      }).then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.accessToken) throw new Error(data.error || 'realtime_auth_failed');
        accessToken = data.accessToken;
        accessTokenExpiresAt = Date.now() + 55 * 60 * 1000;
        return accessToken;
      }).finally(() => {
        tokenRequest = null;
      });
      return tokenRequest;
    };

    const client = createRoomRealtimeClient(getRealtimeAccessToken);
    if (!client) return connectEventSource(roomId, id, authToken);
    realtimeClient = client;

    const updateConnectedMembers = () => {
      if (attempt !== connectionAttempt || !room.value || !realtimeChannel) return;
      const onlineIds = new Set(Object.keys(realtimeChannel.presenceState()));
      room.value.members = room.value.members.map((member) => ({
        ...member,
        connected: onlineIds.has(member.id),
      }));
    };

    const applyRoomState = (data) => {
      if (attempt !== connectionAttempt || !data) return;
      const codeChanged = room.value && data.id !== room.value.id;
      room.value = data;
      updateConnectedMembers();
      onTimerSync?.(data.timer);
      if (codeChanged) {
        saveSession({ roomId: data.id, memberId: id, token: authToken });
        setRoomInUrl(data.id);
        connectRealtime(data.id, id, authToken);
      }
    };

    const channel = client.channel(`room:${roomId}`, {
      config: { private: true, presence: { key: id } },
    });
    realtimeChannel = channel;

    channel
      .on('broadcast', { event: 'room_state' }, ({ payload }) => applyRoomState(payload))
      .on('broadcast', { event: 'notes_sync' }, ({ payload }) => {
        if (attempt === connectionAttempt && room.value) room.value.notes = payload?.notes || [];
      })
      .on('broadcast', { event: 'timer_sync' }, ({ payload }) => {
        if (attempt !== connectionAttempt) return;
        if (room.value) room.value.timer = payload;
        onTimerSync?.(payload);
      })
      .on('broadcast', { event: 'chat_message' }, ({ payload }) => {
        if (attempt !== connectionAttempt || !room.value || !payload) return;
        if (messages.value.some((message) => message.id === payload.id)) return;
        messages.value.push(payload);
        if (messages.value.length > 50) messages.value.shift();
        if (!isPanelOpen.value && payload.memberId !== memberId.value) unreadCount.value += 1;
      })
      .on('broadcast', { event: 'kicked' }, ({ payload }) => {
        if (attempt !== connectionAttempt) return;
        if (payload?.targetId === id) {
          resetLocalRoom();
          kickedNotice.value = true;
        }
      })
      .on('presence', { event: 'sync' }, updateConnectedMembers)
      .on('presence', { event: 'join' }, updateConnectedMembers)
      .on('presence', { event: 'leave' }, updateConnectedMembers)
      .subscribe(async (status) => {
        if (attempt !== connectionAttempt) return;
        if (status === 'SUBSCRIBED') {
          try {
            await channel.track({ memberId: id });
            updateConnectedMembers();
            const sendHeartbeat = () => fetch(`/api/rooms/${encodeURIComponent(roomId)}/heartbeat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ memberId: id, token: authToken }),
            }).catch(() => {});
            await sendHeartbeat();
            if (!heartbeatTimer) heartbeatTimer = setInterval(sendHeartbeat, 4000);
            const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/snapshot`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ memberId: id, token: authToken }),
            });
            if (res.ok && attempt === connectionAttempt) applyRoomState(await res.json());
            else if (res.status === 401 && attempt === connectionAttempt) resetLocalRoom();
          } catch {
            // Realtime reconnects automatically; a fresh snapshot is loaded after it reconnects.
          }
        } else {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
      });
  };

  const connectStream = (roomId, id, authToken) => {
    if (isRoomRealtimeConfigured) connectRealtime(roomId, id, authToken);
    else connectEventSource(roomId, id, authToken);
  };

  const createRoom = async (username, currentMinutes) => {
    errorKey.value = '';
    isBusy.value = true;
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          timer: { inputMinutes: currentMinutes },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        errorKey.value = getRoomErrorKey(data.error);
        return false;
      }
      room.value = data.room;
      memberId.value = data.memberId;
      token.value = data.token;
      pendingInvite.value = null;
      saveSession({ roomId: data.roomId, memberId: data.memberId, token: data.token });
      setRoomInUrl(data.roomId);
      connectStream(data.roomId, data.memberId, data.token);
      isPanelOpen.value = true;
      return true;
    } catch {
      errorKey.value = 'room.errors.network';
      return false;
    } finally {
      isBusy.value = false;
    }
  };

  const joinRoom = async (roomId, username) => {
    errorKey.value = '';
    isBusy.value = true;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const data = await res.json();
      if (!res.ok) {
        errorKey.value = getRoomErrorKey(data.error);
        return false;
      }
      room.value = data.room;
      memberId.value = data.memberId;
      token.value = data.token;
      pendingInvite.value = null;
      saveSession({ roomId: data.roomId, memberId: data.memberId, token: data.token });
      setRoomInUrl(data.roomId);
      connectStream(data.roomId, data.memberId, data.token);
      onTimerSync?.(data.room.timer);
      isPanelOpen.value = true;
      return true;
    } catch {
      errorKey.value = 'room.errors.network';
      return false;
    } finally {
      isBusy.value = false;
    }
  };

  const leaveRoom = async () => {
    if (!room.value) return;
    const currentId = room.value.id;
    const id = memberId.value;
    const authToken = token.value;
    resetLocalRoom();
    try {
      await fetch(`/api/rooms/${encodeURIComponent(currentId)}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: id, token: authToken }),
      });
    } catch {
      // ignore network error on leave
    }
  };

  const dismissInvite = () => {
    pendingInvite.value = null;
    errorKey.value = '';
    setRoomInUrl('');
  };

  const sendTimerAction = async (action, inputMinutes) => {
    if (!room.value || !isHost.value) return;
    try {
      await fetch(`/api/rooms/${encodeURIComponent(room.value.id)}/timer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: memberId.value,
          token: token.value,
          action,
          inputMinutes,
        }),
      });
    } catch {
      // ignore
    }
  };

  const sendChat = async (text) => {
    if (!room.value || !text.trim()) return false;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.value.id)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: memberId.value,
          token: token.value,
          text,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const setPanelOpen = (open) => {
    isPanelOpen.value = open;
    if (open) unreadCount.value = 0;
  };

  const postHostAction = async (endpoint, payload = {}) => {
    if (!room.value || !isHost.value) return false;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.value.id)}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: memberId.value,
          token: token.value,
          ...payload,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const kickMember = (targetId) => postHostAction('kick', { targetId });
  const toggleMute = (targetId) => postHostAction('mute', { targetId });
  const refreshCode = () => postHostAction('refresh-code');
  const sendNoteAction = async (action, payload = {}) => {
    if (!room.value) return false;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.value.id)}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId: memberId.value,
          token: token.value,
          action,
          ...payload,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  };
  const dismissKicked = () => {
    kickedNotice.value = false;
  };

  onMounted(async () => {
    const urlRoomId = readRoomFromUrl();
    const saved = loadSavedSession();

    if (saved && (!urlRoomId || urlRoomId === saved.roomId)) {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(saved.roomId)}`);
        if (res.ok) {
          memberId.value = saved.memberId;
          token.value = saved.token;
          room.value = { id: saved.roomId, hostId: '', maxMembers: 8, notesHostOnly: false, notes: [], members: [], timer: null };
          setRoomInUrl(saved.roomId);
          connectStream(saved.roomId, saved.memberId, saved.token);
          return;
        }
      } catch {
        // fallback to normal flow
      }
      saveSession(null);
    }

    if (urlRoomId) {
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(urlRoomId)}`);
        if (res.ok) {
          pendingInvite.value = await res.json();
        } else {
          pendingInvite.value = { id: urlRoomId, notFound: true };
        }
      } catch {
        pendingInvite.value = { id: urlRoomId, notFound: true };
      }
    }
  });

  onUnmounted(() => {
    closeStream();
  });

  return {
    room,
    messages,
    memberId,
    isInRoom,
    isHost,
    isMuted,
    isBusy,
    errorKey,
    pendingInvite,
    isPanelOpen,
    unreadCount,
    kickedNotice,
    inviteUrl,
    createRoom,
    joinRoom,
    leaveRoom,
    dismissInvite,
    sendTimerAction,
    sendChat,
    setPanelOpen,
    kickMember,
    toggleMute,
    refreshCode,
    sendNoteAction,
    dismissKicked,
  };
}
