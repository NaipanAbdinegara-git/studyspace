<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import './assets/styles/timer.css';
import { useTimer } from './composables/useTimer';
import { useThemePrefs } from './composables/useThemePrefs';
import { useRainCanvas } from './composables/useRainCanvas';
import AtmosphereDock from './components/AtmosphereDock.vue';
import MusicPlayer from './components/MusicPlayer.vue';
import TimerCard from './components/TimerCard.vue';
import SummaryOverlay from './components/SummaryOverlay.vue';
import RoomControl from './components/RoomControl.vue';
import NotesControl from './components/NotesControl.vue';
import { useRoom } from './composables/useRoom';

const canvasRef = ref(null);
const timer = useTimer(25);
const completedSession = ref(null);
const isSummaryOpen = ref(false);
const prefs = useThemePrefs();
useRainCanvas(canvasRef, prefs.isRainEnabled, prefs.rainIntensity);

const room = useRoom({
  onTimerSync: (timerState) => {
    timer.syncFromServer(timerState);
  },
});

const handleSetTime = () => {
  if (room.isInRoom.value) {
    if (room.isHost.value) room.sendTimerAction('set', timer.inputMinutes.value);
    return;
  }
  timer.setTime();
};

const handleDialMinutes = (minutes) => {
  if (room.isInRoom.value) {
    if (room.isHost.value) {
      timer.applyMinutes(minutes);
      room.sendTimerAction('set', minutes);
    }
    return;
  }
  timer.applyMinutes(minutes);
};

const handleStart = () => {
  if (room.isInRoom.value) {
    if (room.isHost.value) room.sendTimerAction('start');
    return;
  }
  timer.startTimer();
};

const handlePause = () => {
  if (room.isInRoom.value) {
    if (room.isHost.value) room.sendTimerAction('pause');
    return;
  }
  timer.pauseTimer();
};

const handleReset = () => {
  if (room.isInRoom.value) {
    if (room.isHost.value) room.sendTimerAction('reset');
    return;
  }
  timer.resetTimer();
};

let recordedFinish = false;
watch(timer.isFinished, (finished) => {
  if (!finished || recordedFinish) return;
  recordedFinish = true;
  completedSession.value = {
    id: Date.now(),
    durationMinutes: Math.max(1, Math.round(timer.inputMinutes.value)),
  };
});
watch(timer.hasStarted, (started) => { if (!started) recordedFinish = false; });

// Efek lighting transisi atmosferik saat ganti tema
const isLighting = ref(false);
let lightingTimer = null;

watch(prefs.selectedThemeId, () => {
  isLighting.value = true;
  clearTimeout(lightingTimer);
  lightingTimer = setTimeout(() => {
    isLighting.value = false;
  }, 850);
});

const { tm } = useI18n();
const tipIndex = ref(0);
let tipInterval = null;
const activeTip = computed(() => {
  const list = tm('tips');
  if (!Array.isArray(list) || list.length === 0) return '';
  return list[tipIndex.value % list.length];
});

onMounted(() => {
  tipInterval = setInterval(() => {
    tipIndex.value += 1;
  }, 12000);
});

onUnmounted(() => {
  clearTimeout(lightingTimer);
  clearInterval(tipInterval);
});
</script>

<template>
  <div
    class="scene-container"
    :style="{ backgroundImage: prefs.currentTheme.value.fallbackGradient }"
  >
    <!-- Transisi Cahaya Putih dari Ujung Kanan ke Ujung Kiri saat Ganti Tema -->
    <div
      class="white-light-sweep"
      :class="{ 'is-sweeping': isLighting }"
      aria-hidden="true"
    ></div>

    <!-- Video Loop -->
    <video
      v-if="prefs.activeVideoUrl.value"
      :key="prefs.activeVideoUrl.value"
      :src="prefs.activeVideoUrl.value"
      class="bg-media"
      autoplay
      loop
      muted
      playsinline
    ></video>

    <!-- GIF / Gambar Latar dengan Crossfade Halus -->
    <Transition name="bg-crossfade">
      <img
        v-if="prefs.activeImageUrl.value"
        :key="prefs.activeImageUrl.value"
        :src="prefs.activeImageUrl.value"
        class="bg-media"
        alt=""
        @load="(e) => { e.target.style.display = ''; }"
        @error="(e) => { console.error('Gagal memuat latar:', prefs.activeImageUrl.value); e.target.style.display = 'none'; }"
      />
    </Transition>

    <div
      class="ambient-atmosphere"
      :class="{ 'is-rainy': prefs.isRainEnabled.value }"
      aria-hidden="true"
    ></div>

    <canvas v-show="prefs.isRainEnabled.value" ref="canvasRef" class="rain-canvas"></canvas>

    <!-- Pengaturan Pojok Kiri Atas -->
    <AtmosphereDock
      :locale="prefs.locale.value"
      :presets="prefs.themePresets"
      :selected-theme-id="prefs.selectedThemeId.value"
      :custom-media-url="prefs.customMediaUrl.value"
      v-model:is-rain-enabled="prefs.isRainEnabled.value"
      v-model:rain-intensity="prefs.rainIntensity.value"
      @select-language="prefs.setLanguage"
      @select-theme="prefs.selectTheme"
      @upload-file="prefs.setCustomFile"
      @apply-url="prefs.setCustomUrl"
    />

    <!-- Kontrol pojok kanan atas -->
    <div class="top-right-controls">
      <div class="collab-controls">
        <NotesControl
          :is-in-room="room.isInRoom.value"
          :is-host="room.isHost.value"
          :room-notes="room.room.value?.notes"
          :notes-host-only="room.room.value?.notesHostOnly"
          @note-action="(action, payload) => room.sendNoteAction(action, payload)"
        />
        <RoomControl
          :room="room.room.value"
          :messages="room.messages.value"
          :member-id="room.memberId.value"
          :is-in-room="room.isInRoom.value"
          :is-host="room.isHost.value"
          :is-muted="room.isMuted.value"
          :is-busy="room.isBusy.value"
          :error-key="room.errorKey.value"
          :pending-invite="room.pendingInvite.value"
          :is-panel-open="room.isPanelOpen.value"
          :unread-count="room.unreadCount.value"
          :kicked-notice="room.kickedNotice.value"
          :invite-url="room.inviteUrl.value"
          :current-minutes="timer.inputMinutes.value"
          @create-room="room.createRoom"
          @join-room="room.joinRoom"
          @leave-room="room.leaveRoom"
          @dismiss-invite="room.dismissInvite"
          @send-chat="room.sendChat"
          @toggle-panel="room.setPanelOpen"
          @kick-member="room.kickMember"
          @toggle-mute="room.toggleMute"
          @refresh-code="room.refreshCode"
          @dismiss-kicked="room.dismissKicked"
          @toggle-notes-policy="(hostOnly) => room.sendNoteAction('set-policy', { hostOnly })"
        />
      </div>
      <SummaryOverlay
        :completed-session="completedSession"
        @open-change="isSummaryOpen = $event"
      />
      <MusicPlayer />
    </div>

    <!-- Kartu Timer Utama -->
    <Transition name="card-swap">
      <div v-show="!isSummaryOpen" class="center-stage">
        <TimerCard
          v-model="timer.inputMinutes.value"
          :time-left="timer.timeLeft.value"
          :is-running="timer.isRunning.value"
          :has-started="timer.hasStarted.value"
          :is-finished="timer.isFinished.value"
          :is-filling="timer.isFilling.value"
          :center="timer.center"
          :radius="timer.radius"
          :circumference="timer.circumference"
          :stroke-dashoffset="timer.strokeDashoffset.value"
          :knob-position="timer.knobPosition.value"
          :extra-hours-count="timer.extraHoursCount.value"
          :formatted-time="timer.formattedTime.value"
          :is-ending="timer.isEnding.value"
          :status-key="timer.statusKey.value"
          :theme="prefs.currentTheme.value"
          :is-read-only="room.isInRoom.value && !room.isHost.value"
          @change-time="handleSetTime"
          @dial-minutes="handleDialMinutes"
          @start="handleStart"
          @pause="handlePause"
          @reset="handleReset"
        />
        <Transition name="label-fade" mode="out-in">
          <p v-if="activeTip" :key="tipIndex" class="focus-tip">{{ activeTip }}</p>
        </Transition>
      </div>
    </Transition>

  </div>
</template>
