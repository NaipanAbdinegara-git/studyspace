<script setup>
import { ref, watch, nextTick, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  room: Object,
  messages: Array,
  memberId: String,
  isInRoom: Boolean,
  isHost: Boolean,
  isMuted: Boolean,
  isBusy: Boolean,
  errorKey: String,
  pendingInvite: Object,
  isPanelOpen: Boolean,
  unreadCount: Number,
  kickedNotice: Boolean,
  inviteUrl: String,
  currentMinutes: Number,
});

const emit = defineEmits([
  'create-room',
  'join-room',
  'leave-room',
  'dismiss-invite',
  'send-chat',
  'toggle-panel',
  'kick-member',
  'toggle-mute',
  'refresh-code',
  'dismiss-kicked',
  'toggle-notes-policy',
]);

const { t } = useI18n();

const controlRef = ref(null);
const showCreateModal = ref(false);
const usernameInput = ref('');
const chatInput = ref('');
const copied = ref(false);
const chatListRef = ref(null);
const selectedMember = ref(null);

const openTrigger = () => {
  if (props.isInRoom) {
    selectedMember.value = null;
    emit('toggle-panel', !props.isPanelOpen);
  } else {
    usernameInput.value = '';
    showCreateModal.value = true;
  }
};

const handleCreateSubmit = async () => {
  if (!usernameInput.value.trim() || props.isBusy) return;
  const ok = await emit('create-room', usernameInput.value.trim(), props.currentMinutes);
  if (ok !== false) {
    showCreateModal.value = false;
  }
};

watch(
  () => props.isInRoom,
  (inRoom) => {
    if (inRoom) showCreateModal.value = false;
    else selectedMember.value = null;
  },
);

const handleOutsidePointer = (event) => {
  if (!props.isPanelOpen) return;
  if (controlRef.value && !controlRef.value.contains(event.target)) {
    selectedMember.value = null;
    emit('toggle-panel', false);
  }
};

watch(
  () => props.isPanelOpen,
  async (open) => {
    if (open) {
      document.addEventListener('pointerdown', handleOutsidePointer);
      await nextTick();
      if (chatListRef.value) {
        chatListRef.value.scrollTop = chatListRef.value.scrollHeight;
      }
    } else {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      selectedMember.value = null;
    }
  },
);

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointer);
});

const handleJoinSubmit = async () => {
  if (!props.pendingInvite || !usernameInput.value.trim() || props.isBusy) return;
  emit('join-room', props.pendingInvite.id, usernameInput.value.trim());
};

const handleCopyLink = async () => {
  if (!props.inviteUrl) return;
  try {
    await navigator.clipboard.writeText(props.inviteUrl);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    // Fallback ignored
  }
};

const handleSendChat = () => {
  const text = chatInput.value.trim();
  if (!text || props.isMuted) return;
  emit('send-chat', text);
  chatInput.value = '';
};

const openMemberActions = (member) => {
  if (!props.isHost || member.id === props.memberId) return;
  selectedMember.value = selectedMember.value?.id === member.id ? null : member;
};

const handleToggleMute = () => {
  if (!selectedMember.value) return;
  emit('toggle-mute', selectedMember.value.id);
  selectedMember.value = null;
};

const handleKick = () => {
  if (!selectedMember.value) return;
  emit('kick-member', selectedMember.value.id);
  selectedMember.value = null;
};

const formatSystemMessage = (msg) => {
  if (msg.type === 'member_joined') return t('room.sysJoined', { name: msg.username });
  if (msg.type === 'member_left') return t('room.sysLeft', { name: msg.username });
  if (msg.type === 'host_transferred') {
    return t('room.sysHostTransferred', { left: msg.leftUsername, name: msg.username });
  }
  if (msg.type === 'member_kicked') return t('room.sysKicked', { name: msg.username });
  if (msg.type === 'member_muted') return t('room.sysMuted', { name: msg.username });
  if (msg.type === 'member_unmuted') return t('room.sysUnmuted', { name: msg.username });
  if (msg.type === 'code_refreshed') return t('room.sysCodeRefreshed', { code: msg.code });
  return '';
};

watch(
  () => props.messages?.length,
  async () => {
    if (!props.isPanelOpen) return;
    await nextTick();
    if (chatListRef.value) {
      chatListRef.value.scrollTop = chatListRef.value.scrollHeight;
    }
  },
);
</script>

<template>
  <div ref="controlRef" class="room-control">
    <button
      type="button"
      class="room-fab"
      :class="{ 'is-active': isInRoom }"
      :aria-label="t('room.button')"
      @click="openTrigger"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
      <span v-if="!isInRoom" class="room-fab-label">{{ t('room.button') }}</span>
      <span v-else class="room-fab-code">{{ room.id }} ({{ room.members.length }}/{{ room.maxMembers }})</span>
      <span v-if="isInRoom && unreadCount > 0" class="room-unread-badge">{{ unreadCount }}</span>
    </button>

    <!-- Panel Room Aktif -->
    <Transition name="music-picker">
      <section v-if="isInRoom && isPanelOpen" class="room-panel" :aria-label="t('room.button')">
        <header class="room-panel-header">
          <div class="room-code-group">
            <div>
              <span class="room-code-label">{{ t('room.button') }}</span>
              <strong class="room-code-value">{{ room.id }}</strong>
            </div>
            <button
              v-if="isHost"
              type="button"
              class="room-btn-refresh"
              :aria-label="t('room.refreshCode')"
              :title="t('room.refreshCode')"
              @click="emit('refresh-code')"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
            </button>
          </div>
          <div class="room-header-actions">
            <button type="button" class="room-btn-copy" @click="handleCopyLink">
              {{ copied ? t('room.copied') : t('room.copyLink') }}
            </button>
            <button type="button" class="room-btn-leave" @click="emit('leave-room')">
              {{ t('room.leave') }}
            </button>
          </div>
        </header>

        <div class="room-section">
          <div class="room-section-title">
            <span>{{ t('room.participants') }}</span>
            <span>{{ room.members.length }}/{{ room.maxMembers }}</span>
          </div>
          <ul class="room-members-list">
            <li v-for="m in room.members" :key="m.id">
              <button
                type="button"
                class="room-member-item"
                :class="{
                  'is-offline': !m.connected,
                  'is-clickable': isHost && m.id !== memberId,
                  'is-selected': selectedMember?.id === m.id,
                }"
                :disabled="!isHost || m.id === memberId"
                @click="openMemberActions(m)"
              >
                <span class="room-member-name">
                  {{ m.username }}
                  <span v-if="m.id === memberId" class="room-tag-you">({{ t('room.youBadge') }})</span>
                </span>
                <span v-if="m.isHost" class="room-tag-host">{{ t('room.hostBadge') }}</span>
                <span v-if="m.muted" class="room-tag-muted">{{ t('room.mutedBadge') }}</span>
              </button>
            </li>
          </ul>

          <!-- Jendela Moderasi Host (Kick / Mute) -->
          <div v-if="selectedMember && isHost" class="room-moderation-card">
            <span class="room-mod-name">{{ selectedMember.username }}</span>
            <div class="room-mod-actions">
              <button type="button" class="room-mod-btn" @click="handleToggleMute">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line v-if="!selectedMember.muted" x1="2" y1="2" x2="22" y2="22" />
                </svg>
                <span>{{ selectedMember.muted ? t('room.unmute') : t('room.mute') }}</span>
              </button>
              <button type="button" class="room-mod-btn is-danger" @click="handleKick">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>{{ t('room.kick') }}</span>
              </button>
              <button
                type="button"
                class="room-mod-close"
                :aria-label="t('summary.close')"
                @click="selectedMember = null"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div v-if="isHost" class="room-policy-row">
          <span class="room-policy-label">{{ t('room.notesHostOnly') }}</span>
          <button
            type="button"
            class="room-policy-toggle"
            :class="{ 'is-on': room.notesHostOnly }"
            :aria-pressed="room.notesHostOnly"
            @click="emit('toggle-notes-policy', !room.notesHostOnly)"
          >
            <span class="room-policy-knob"></span>
          </button>
        </div>

        <div class="room-section room-chat-section">
          <div class="room-section-title">{{ t('room.chatTitle') }}</div>
          <div ref="chatListRef" class="room-chat-list">
            <p v-if="!messages || messages.length === 0" class="room-chat-empty">{{ t('room.chatEmpty') }}</p>
            <div
              v-for="msg in messages"
              :key="msg.id"
              class="room-chat-msg"
              :class="{ 'is-system': msg.system, 'is-self': msg.memberId === memberId }"
            >
              <template v-if="msg.system">
                <span class="room-chat-system-text">{{ formatSystemMessage(msg) }}</span>
              </template>
              <template v-else>
                <span class="room-chat-author">{{ msg.username }}</span>
                <span class="room-chat-text">{{ msg.text }}</span>
              </template>
            </div>
          </div>

          <form class="room-chat-form" @submit.prevent="handleSendChat">
            <input
              v-model="chatInput"
              type="text"
              maxlength="300"
              :disabled="isMuted"
              :placeholder="isMuted ? t('room.mutedPlaceholder') : t('room.chatPlaceholder')"
            />
            <button type="submit" :disabled="isMuted || !chatInput.trim()">{{ t('room.sendBtn') }}</button>
          </form>
        </div>
      </section>
    </Transition>

    <!-- Modal Buat Room -->
    <Teleport to="body">
      <Transition name="summary-overlay">
        <div v-if="showCreateModal && !isInRoom" class="room-modal-backdrop" @click.self="showCreateModal = false">
          <div class="room-modal" role="dialog" aria-modal="true">
            <div class="room-modal-head">
              <h2 class="room-modal-title">{{ t('room.createTitle') }}</h2>
              <p class="room-modal-desc">{{ t('room.createDesc') }}</p>
            </div>
            <ul class="room-feature-list">
              <li v-for="(item, idx) in $tm('room.createFeatures')" :key="idx">
                <svg class="room-feature-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{{ item }}</span>
              </li>
            </ul>
            <form class="room-modal-form" @submit.prevent="handleCreateSubmit">
              <label class="room-input-label" for="create-room-username">{{ t('room.usernameLabel') }}</label>
              <input
                id="create-room-username"
                v-model="usernameInput"
                type="text"
                maxlength="24"
                required
                autofocus
                :placeholder="t('room.usernamePlaceholder')"
              />
              <p v-if="errorKey" class="room-error-text">{{ t(errorKey) }}</p>
              <div class="room-modal-actions">
                <button type="button" class="room-btn-secondary" @click="showCreateModal = false">
                  {{ t('summary.close') }}
                </button>
                <button type="submit" class="room-btn-primary" :disabled="isBusy || !usernameInput.trim()">
                  {{ t('room.createBtn') }}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Modal Gabung Room via Invite Link -->
    <Teleport to="body">
      <Transition name="summary-overlay">
        <div v-if="pendingInvite && !isInRoom" class="room-modal-backdrop">
          <div class="room-modal" role="dialog" aria-modal="true">
            <h2 class="room-modal-title">{{ t('room.joinTitle', { code: pendingInvite.id }) }}</h2>
            <template v-if="pendingInvite.notFound">
              <p class="room-modal-desc">{{ t('room.notFoundDesc') }}</p>
              <div class="room-modal-actions">
                <button type="button" class="room-btn-primary" @click="emit('dismiss-invite')">
                  {{ t('room.cancelBtn') }}
                </button>
              </div>
            </template>
            <template v-else>
              <p class="room-modal-desc">
                {{ t('room.joinDesc', { count: pendingInvite.memberCount, max: pendingInvite.maxMembers }) }}
              </p>
              <form class="room-modal-form" @submit.prevent="handleJoinSubmit">
                <label class="room-input-label" for="join-room-username">{{ t('room.usernameLabel') }}</label>
                <input
                  id="join-room-username"
                  v-model="usernameInput"
                  type="text"
                  maxlength="24"
                  required
                  autofocus
                  :placeholder="t('room.usernamePlaceholder')"
                />
                <p v-if="errorKey" class="room-error-text">{{ t(errorKey) }}</p>
                <div class="room-modal-actions">
                  <button type="button" class="room-btn-secondary" @click="emit('dismiss-invite')">
                    {{ t('room.cancelBtn') }}
                  </button>
                  <button type="submit" class="room-btn-primary" :disabled="isBusy || !usernameInput.trim()">
                    {{ t('room.joinBtn') }}
                  </button>
                </div>
              </form>
            </template>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Modal Pemberitahuan Kicked -->
    <Teleport to="body">
      <Transition name="summary-overlay">
        <div v-if="kickedNotice" class="room-modal-backdrop" @click.self="emit('dismiss-kicked')">
          <div class="room-modal" role="dialog" aria-modal="true">
            <h2 class="room-modal-title">{{ t('room.kickedTitle') }}</h2>
            <p class="room-modal-desc">{{ t('room.kickedDesc') }}</p>
            <div class="room-modal-actions">
              <button type="button" class="room-btn-primary" @click="emit('dismiss-kicked')">
                {{ t('summary.close') }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
